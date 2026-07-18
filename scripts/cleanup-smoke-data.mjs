import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import mongoose from "mongoose";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const isSmokeName = /^API Smoke/i;
const isSmokeContent = /^API smoke/i;
const isApiTestUser = /^apitest_/i;
const isApiTestFullName = /^API Test/i;

const run = async () => {
  const mongoUri = `${process.env.MONGODB_URI}/vetwoplay`;
  await mongoose.connect(mongoUri);

  const db = mongoose.connection.db;
  const usersCol = db.collection("users");
  const videosCol = db.collection("videos");
  const tweetsCol = db.collection("tweets");
  const commentsCol = db.collection("comments");
  const playlistsCol = db.collection("playlists");
  const likesCol = db.collection("likes");
  const subsCol = db.collection("subscriptions");

  const userDocs = await usersCol
    .find({
      $or: [{ username: isApiTestUser }, { email: isApiTestUser }, { fullName: isApiTestFullName }],
    })
    .project({ _id: 1, username: 1 })
    .toArray();
  const userIds = userDocs.map((u) => u._id);

  const videoDocs = await videosCol
    .find({
      $or: [{ title: isSmokeName }, { owner: { $in: userIds } }],
    })
    .project({ _id: 1, title: 1 })
    .toArray();
  const videoIds = videoDocs.map((v) => v._id);

  const tweetDocs = await tweetsCol
    .find({
      $or: [{ owner: { $in: userIds } }, { content: isSmokeContent }],
    })
    .project({ _id: 1 })
    .toArray();
  const tweetIds = tweetDocs.map((t) => t._id);

  const commentDocs = await commentsCol
    .find({
      $or: [{ owner: { $in: userIds } }, { video: { $in: videoIds } }, { content: isSmokeContent }],
    })
    .project({ _id: 1 })
    .toArray();
  const commentIds = commentDocs.map((c) => c._id);

  const playlistDocs = await playlistsCol
    .find({
      $or: [{ owner: { $in: userIds } }, { name: isSmokeName }, { description: /smoke/i }],
    })
    .project({ _id: 1 })
    .toArray();
  const playlistIds = playlistDocs.map((p) => p._id);

  const deleted = {};
  deleted.likes = (
    await likesCol.deleteMany({
      $or: [
        { likedBy: { $in: userIds } },
        { video: { $in: videoIds } },
        { tweet: { $in: tweetIds } },
        { comment: { $in: commentIds } },
      ],
    })
  ).deletedCount;

  deleted.subscriptions = (
    await subsCol.deleteMany({
      $or: [{ subscriber: { $in: userIds } }, { channel: { $in: userIds } }],
    })
  ).deletedCount;

  deleted.comments = (await commentsCol.deleteMany({ _id: { $in: commentIds } })).deletedCount;
  deleted.tweets = (await tweetsCol.deleteMany({ _id: { $in: tweetIds } })).deletedCount;
  deleted.playlists = (await playlistsCol.deleteMany({ _id: { $in: playlistIds } })).deletedCount;
  deleted.videos = (await videosCol.deleteMany({ _id: { $in: videoIds } })).deletedCount;
  deleted.users = (await usersCol.deleteMany({ _id: { $in: userIds } })).deletedCount;

  const remaining = {
    users: await usersCol.countDocuments({
      $or: [{ username: isApiTestUser }, { email: isApiTestUser }, { fullName: isApiTestFullName }],
    }),
    videos: await videosCol.countDocuments({ title: isSmokeName }),
    tweets: await tweetsCol.countDocuments({ content: isSmokeContent }),
    comments: await commentsCol.countDocuments({ content: isSmokeContent }),
    playlists: await playlistsCol.countDocuments({ name: isSmokeName }),
  };

  console.log(`SMOKE_USERS_FOUND=${userIds.length}`);
  console.log(`SMOKE_VIDEOS_FOUND=${videoIds.length}`);
  console.log(`DELETED=${JSON.stringify(deleted)}`);
  console.log(`REMAINING=${JSON.stringify(remaining)}`);

  await mongoose.disconnect();
};

run().catch(async (error) => {
  console.error("CLEANUP_ERROR", error.message);
  try {
    await mongoose.disconnect();
  } catch {
    // ignore
  }
  process.exit(1);
});
