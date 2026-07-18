import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import bcrypt from "bcrypt";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const BASE_URL = "http://localhost:8000/api/v1";

const toBool = (value) => {
  if (typeof value !== "string") return false;
  return ["1", "true", "yes", "on"].includes(value.toLowerCase());
};

const runWithSeed = process.argv.includes("--seed") || toBool(process.env.SMOKE_SEED);
const runWriteChecks = process.argv.includes("--write") || toBool(process.env.SMOKE_WRITE_CHECKS) || runWithSeed;

const toJsonSafe = async (res) => {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return { raw: text };
  }
};

const request = async ({ method, endpoint, token, body }) => {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const json = await toJsonSafe(res);
  return { status: res.status, ok: res.ok, json };
};

const extractData = (payload) => payload?.data ?? payload;

const printResult = (label, result, expectedStatuses = [200, 201]) => {
  const pass = expectedStatuses.includes(result.status);
  const marker = pass ? "PASS" : "FAIL";
  console.log(`${marker} | ${label} | status=${result.status}`);
  if (!pass) {
    const message = result?.json?.message || result?.json?.error || result?.json?.raw || "Unknown error";
    console.log(`      -> ${message}`);
  }
  return pass;
};

const printSkip = (label, reason) => {
  console.log(`SKIP | ${label} | ${reason}`);
};

const seedData = async () => {
  const mongoUri = `${process.env.MONGODB_URI}/vetwoplay`;
  await mongoose.connect(mongoUri);

  const users = mongoose.connection.collection("users");
  const videos = mongoose.connection.collection("videos");

  const passwordHash = await bcrypt.hash("Test@12345", 10);

  const primaryUser = await users.findOneAndUpdate(
    { username: "apitest_user" },
    {
      $set: {
        username: "apitest_user",
        email: "apitest_user@example.com",
        fullName: "API Test User",
        avatar: "https://example.com/avatar-user.jpg",
        coverImage: "https://example.com/cover-user.jpg",
        password: passwordHash,
        refreshToken: "",
        updatedAt: new Date(),
      },
      $setOnInsert: { createdAt: new Date(), watchHistory: [] },
    },
    { upsert: true, returnDocument: "after" }
  );

  const channelUser = await users.findOneAndUpdate(
    { username: "apitest_channel" },
    {
      $set: {
        username: "apitest_channel",
        email: "apitest_channel@example.com",
        fullName: "API Test Channel",
        avatar: "https://example.com/avatar-channel.jpg",
        coverImage: "https://example.com/cover-channel.jpg",
        password: passwordHash,
        refreshToken: "",
        updatedAt: new Date(),
      },
      $setOnInsert: { createdAt: new Date(), watchHistory: [] },
    },
    { upsert: true, returnDocument: "after" }
  );

  const ownerVideo = await videos.findOneAndUpdate(
    { title: "API Smoke Owner Video" },
    {
      $set: {
        title: "API Smoke Owner Video",
        description: "Seeded video for endpoint tests",
        thumbnail: "https://example.com/thumb-owner.jpg",
        videoFile: "https://example.com/video-owner.mp4",
        duration: 120,
        views: 7,
        isPublished: true,
        owner: primaryUser._id,
        videoPublicId: "api-smoke-owner-video",
        thumbnailPublicId: "api-smoke-owner-thumb",
        updatedAt: new Date(),
      },
      $setOnInsert: { createdAt: new Date() },
    },
    { upsert: true, returnDocument: "after" }
  );

  return {
    primaryUserId: String(primaryUser._id),
    channelUserId: String(channelUser._id),
    ownerVideoId: String(ownerVideo._id),
  };
};

const resolveExistingContext = async ({ token, loginUser }) => {
  const context = {
    primaryUserId: loginUser?._id ? String(loginUser._id) : null,
    channelUserId: null,
    ownerVideoId: process.env.SMOKE_VIDEO_ID || null,
  };

  if (!context.ownerVideoId && context.primaryUserId) {
    const channelVideosRes = await request({
      method: "GET",
      endpoint: `/dashboard/channelvideos/${context.primaryUserId}`,
      token,
    });
    const channelVideos = extractData(channelVideosRes.json);
    if (Array.isArray(channelVideos) && channelVideos.length > 0) {
      context.ownerVideoId = String(channelVideos[0]?._id || "");
    }
  }

  if (!context.ownerVideoId) {
    const allVideosRes = await request({ method: "GET", endpoint: "/videos/allvideos?page=1&limit=10" });
    const allVideosData = extractData(allVideosRes.json);
    const videos = allVideosData?.videos || allVideosData || [];
    if (Array.isArray(videos) && videos.length > 0) {
      context.ownerVideoId = String(videos[0]?._id || "");
    }
  }

  const configuredChannelUsername = process.env.SMOKE_CHANNEL_USERNAME || "apitest_channel";
  const channelRes = await request({ method: "GET", endpoint: `/users/c/${configuredChannelUsername}`, token });
  const channelData = extractData(channelRes.json);
  if (channelRes.ok && channelData?._id) {
    context.channelUserId = String(channelData._id);
  }

  return context;
};

const main = async () => {
  console.log(`Mode: seed=${runWithSeed ? "ON" : "OFF"}, writeChecks=${runWriteChecks ? "ON" : "OFF"}`);

  let seeded = null;
  if (runWithSeed) {
    seeded = await seedData();
  }

  const checks = [];

  const loginRes = await request({
    method: "POST",
    endpoint: "/users/login",
    body: { username: "apitest_user", password: "Test@12345" },
  });
  checks.push(printResult("POST /users/login", loginRes));
  if (!loginRes.ok) {
    await mongoose.disconnect();
    process.exit(1);
  }

  const loginData = extractData(loginRes.json);
  const token = loginData?.accessToken;
  const refreshToken = loginData?.refreshToken;
  const currentUser = loginData?.user;

  if (!token) {
    console.log("FAIL | No access token received from login");
    await mongoose.disconnect();
    process.exit(1);
  }

  if (!seeded) {
    seeded = await resolveExistingContext({ token, loginUser: currentUser });
  }

  if (!seeded?.primaryUserId && currentUser?._id) {
    seeded = { ...seeded, primaryUserId: String(currentUser._id) };
  }

  checks.push(
    printResult(
      "GET /videos/allvideos",
      await request({ method: "GET", endpoint: "/videos/allvideos?page=1&limit=10" })
    )
  );

  if (seeded?.ownerVideoId) {
    checks.push(
      printResult(
        "GET /videos/:videoId",
        await request({ method: "GET", endpoint: `/videos/${seeded.ownerVideoId}`, token })
      )
    );
  } else {
    printSkip("GET /videos/:videoId", "No video ID available (set SMOKE_VIDEO_ID or run with --seed)");
  }

  if (runWriteChecks && seeded?.ownerVideoId) {
    checks.push(
      printResult(
        "PATCH /videos/update-details/:videoId",
        await request({
          method: "PATCH",
          endpoint: `/videos/update-details/${seeded.ownerVideoId}`,
          token,
          body: { title: "API Smoke Owner Video Updated" },
        })
      )
    );
  } else {
    printSkip("PATCH /videos/update-details/:videoId", "Write checks are disabled or video ID is missing");
  }

  if (runWriteChecks && seeded?.ownerVideoId) {
    checks.push(
      printResult(
        "PATCH /videos/toggle-update/:videoId",
        await request({ method: "PATCH", endpoint: `/videos/toggle-update/${seeded.ownerVideoId}`, token })
      )
    );
  } else {
    printSkip("PATCH /videos/toggle-update/:videoId", "Write checks are disabled or video ID is missing");
  }

  const currentUserRes = await request({ method: "GET", endpoint: "/users/current-user", token });
  checks.push(printResult("GET /users/current-user", currentUserRes));

  checks.push(
    printResult(
      "PATCH /users/update-account-details",
      await request({
        method: "PATCH",
        endpoint: "/users/update-account-details",
        token,
        body: {
          fullName: currentUser?.fullName || "API Test User",
          email: currentUser?.email || "apitest_user@example.com",
        },
      })
    )
  );

  checks.push(
    printResult(
      "GET /users/c/:username",
      await request({ method: "GET", endpoint: `/users/c/${currentUser?.username || "apitest_user"}`, token })
    )
  );

  checks.push(
    printResult(
      "GET /users/history",
      await request({ method: "GET", endpoint: "/users/history", token })
    )
  );

  let tweetId = null;
  if (runWriteChecks) {
    const tweetCreateRes = await request({
      method: "POST",
      endpoint: "/tweet/create-tweet",
      token,
      body: { content: "API smoke tweet" },
    });
    checks.push(printResult("POST /tweet/create-tweet", tweetCreateRes));
    tweetId = extractData(tweetCreateRes.json)?._id;
  } else {
    printSkip("POST /tweet/create-tweet", "Write checks are disabled");
  }

  if (seeded?.primaryUserId) {
    checks.push(
      printResult(
        "GET /tweet/getusertweet/:userId",
        await request({ method: "GET", endpoint: `/tweet/getusertweet/${seeded.primaryUserId}`, token })
      )
    );
  } else {
    printSkip("GET /tweet/getusertweet/:userId", "No primary user ID available");
  }

  if (tweetId) {
    checks.push(
      printResult(
        "PATCH /tweet/update-tweet/:tweetId",
        await request({
          method: "PATCH",
          endpoint: `/tweet/update-tweet/${tweetId}`,
          token,
          body: { content: "API smoke tweet updated" },
        })
      )
    );

    checks.push(
      printResult(
        "PATCH /likes/tweetlike/:tweetId",
        await request({ method: "PATCH", endpoint: `/likes/tweetlike/${tweetId}`, token })
      )
    );
  }

  let playlistId = null;
  if (runWriteChecks) {
    const playlistCreateRes = await request({
      method: "POST",
      endpoint: "/playlists/createplaylist",
      token,
      body: { name: "API Smoke Playlist", description: "Playlist for endpoint smoke test" },
    });
    checks.push(printResult("POST /playlists/createplaylist", playlistCreateRes));
    playlistId = extractData(playlistCreateRes.json)?._id;
  } else {
    printSkip("POST /playlists/createplaylist", "Write checks are disabled");
  }

  if (seeded?.primaryUserId) {
    checks.push(
      printResult(
        "GET /playlists/showplaylist/:userId",
        await request({ method: "GET", endpoint: `/playlists/showplaylist/${seeded.primaryUserId}`, token })
      )
    );
  } else {
    printSkip("GET /playlists/showplaylist/:userId", "No primary user ID available");
  }

  if (playlistId) {
    checks.push(
      printResult(
        "GET /playlists/showplaylistbyid/:playlistId",
        await request({ method: "GET", endpoint: `/playlists/showplaylistbyid/${playlistId}`, token })
      )
    );

    checks.push(
      printResult(
        "PATCH /playlists/:playlistId/addvideo/:videoId",
        await request({ method: "PATCH", endpoint: `/playlists/${playlistId}/addvideo/${seeded.ownerVideoId}`, token })
      )
    );

    checks.push(
      printResult(
        "PATCH /playlists/updateplaylist/:playlistId",
        await request({
          method: "PATCH",
          endpoint: `/playlists/updateplaylist/${playlistId}`,
          token,
          body: { description: "Updated by smoke test" },
        })
      )
    );
  }

  let commentId = null;
  if (runWriteChecks && seeded?.ownerVideoId) {
    const addCommentRes = await request({
      method: "POST",
      endpoint: `/comment/addcomment/${seeded.ownerVideoId}`,
      token,
      body: { content: "API smoke comment" },
    });
    checks.push(printResult("POST /comment/addcomment/:videoId", addCommentRes));
    commentId = extractData(addCommentRes.json)?._id;
  } else {
    printSkip("POST /comment/addcomment/:videoId", "Write checks are disabled or video ID is missing");
  }

  if (seeded?.ownerVideoId) {
    checks.push(
      printResult(
        "GET /comment/videocomments/:videoId",
        await request({ method: "GET", endpoint: `/comment/videocomments/${seeded.ownerVideoId}`, token })
      )
    );
  } else {
    printSkip("GET /comment/videocomments/:videoId", "No video ID available");
  }

  if (commentId) {
    checks.push(
      printResult(
        "PATCH /comment/updatecomment/:commentId",
        await request({
          method: "PATCH",
          endpoint: `/comment/updatecomment/${commentId}`,
          token,
          body: { content: "API smoke comment updated" },
        })
      )
    );

    checks.push(
      printResult(
        "PATCH /likes/commentlike/:commentId",
        await request({ method: "PATCH", endpoint: `/likes/commentlike/${commentId}`, token })
      )
    );
  }

  if (runWriteChecks && seeded?.ownerVideoId) {
    checks.push(
      printResult(
        "PATCH /likes/videolike/:videoId",
        await request({ method: "PATCH", endpoint: `/likes/videolike/${seeded.ownerVideoId}`, token })
      )
    );
  } else {
    printSkip("PATCH /likes/videolike/:videoId", "Write checks are disabled or video ID is missing");
  }

  checks.push(
    printResult(
      "GET /likes/likedvideos",
      await request({ method: "GET", endpoint: "/likes/likedvideos", token })
    )
  );

  if (runWriteChecks && seeded?.channelUserId) {
    checks.push(
      printResult(
        "PATCH /subscription/subscriptions/:channelId",
        await request({ method: "PATCH", endpoint: `/subscription/subscriptions/${seeded.channelUserId}`, token })
      )
    );
  } else {
    printSkip("PATCH /subscription/subscriptions/:channelId", "Write checks are disabled or channel ID is missing");
  }

  if (seeded?.channelUserId) {
    checks.push(
      printResult(
        "GET /subscription/userchannelsubscribers/:channelId",
        await request({ method: "GET", endpoint: `/subscription/userchannelsubscribers/${seeded.channelUserId}`, token })
      )
    );
  } else {
    printSkip("GET /subscription/userchannelsubscribers/:channelId", "No channel ID available");
  }

  if (seeded?.primaryUserId) {
    checks.push(
      printResult(
        "GET /subscription/subscribedchannels/:subscriberId",
        await request({ method: "GET", endpoint: `/subscription/subscribedchannels/${seeded.primaryUserId}`, token })
      )
    );
  } else {
    printSkip("GET /subscription/subscribedchannels/:subscriberId", "No primary user ID available");
  }

  checks.push(
    printResult(
      "GET /dashboard/channelstats",
      await request({ method: "GET", endpoint: "/dashboard/channelstats", token })
    )
  );

  if (seeded?.primaryUserId) {
    checks.push(
      printResult(
        "GET /dashboard/channelvideos/:userId",
        await request({ method: "GET", endpoint: `/dashboard/channelvideos/${seeded.primaryUserId}`, token })
      )
    );
  } else {
    printSkip("GET /dashboard/channelvideos/:userId", "No primary user ID available");
  }

  if (commentId) {
    checks.push(
      printResult(
        "DELETE /comment/deletecomment/:commentId",
        await request({ method: "DELETE", endpoint: `/comment/deletecomment/${commentId}`, token })
      )
    );
  }

  if (playlistId) {
    checks.push(
      printResult(
        "DELETE /playlists/:playlistId/removevideo/:videoId",
        await request({ method: "DELETE", endpoint: `/playlists/${playlistId}/removevideo/${seeded.ownerVideoId}`, token })
      )
    );

    checks.push(
      printResult(
        "DELETE /playlists/removeplaylist/:playlistId",
        await request({ method: "DELETE", endpoint: `/playlists/removeplaylist/${playlistId}`, token })
      )
    );
  }

  if (tweetId) {
    checks.push(
      printResult(
        "DELETE /tweet/delete-tweet/:tweetId",
        await request({ method: "DELETE", endpoint: `/tweet/delete-tweet/${tweetId}`, token })
      )
    );
  }

  checks.push(
    printResult(
      "POST /users/refresh-token",
      await request({
        method: "POST",
        endpoint: "/users/refresh-token",
        body: { refreshToken },
      })
    )
  );

  checks.push(
    printResult(
      "POST /users/logout",
      await request({ method: "POST", endpoint: "/users/logout", token })
    )
  );

  const allPassed = checks.every(Boolean);
  console.log("\nSummary:");
  console.log(`Passed ${checks.filter(Boolean).length}/${checks.length} checks`);

  await mongoose.disconnect();
  process.exit(allPassed ? 0 : 1);
};

main().catch(async (error) => {
  console.error("Smoke test failed to run:", error);
  try {
    await mongoose.disconnect();
  } catch {
    // ignore
  }
  process.exit(1);
});
