import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apiError.js";
import { User } from "../models/user.models.js";
import { Video } from "../models/video.models.js";
import { Playlist } from "../models/playlist.models.js";
import { uploadOnCloudinary } from "../utils/cloudinary.js";
import { ApiResponse } from "../utils/apiResponse.js";
import jwt from "jsonwebtoken";
import { Subscription } from "../models/subscription.models.js";
import { Tweet } from "../models/tweet.models.js";
import mongoose from "mongoose";

const generateAccessAndRefereshTokens = async(userId) =>{
    try {
        const user = await User.findById(userId)

        if(!user) {
            throw new ApiError(404, "User not found");
        }
        const accessToken = user.generateAccessToken()
        const refreshToken = user.generateRefreshToken()

        user.refreshToken = refreshToken
        await user.save({ validateBeforeSave: false })

        return {accessToken, refreshToken}


    } catch (error) {
        console.log("token generating error", error)
        throw new ApiError(500, "Something went wrong while generating referesh and access token")
    }
}

const resgisterUser = asyncHandler(async (req, res) => {
    // get user details from frontend(postman) --------------------------
    const { fullName, email, username, password } = req.body

    // validation - not empty -------------------------------------------
    if(
        [fullName, email, username, password].some((field) => 
            field?.trim() === "" )
    ){
        throw new ApiError(400, "All fields are required!")
    }

    // check if user already exist : username, email --------------------
    const existedUser = await User.findOne({
        $or: [
            { username: username.trim().toLowerCase() },
            { email: email.trim().toLowerCase() }
        ]
    })

    if (existedUser) {
        if (existedUser.username === username.trim().toLowerCase()) {
            // Generate username suggestions
            const suggestions = [];
            const suffixes = ["123", "_dev", "99", "_official", "creator", "_play"];
            
            for (const suffix of suffixes) {
                const candidate = `${username.trim().toLowerCase()}${suffix}`;
                const exists = await User.findOne({ username: candidate });
                if (!exists) {
                    suggestions.push(candidate);
                }
                if (suggestions.length >= 3) break;
            }

            if (suggestions.length === 0) {
                suggestions.push(`${username.trim().toLowerCase()}123`);
                suggestions.push(`${username.trim().toLowerCase()}_dev`);
            }

            throw new ApiError(
                409,
                `Username '${username}' is already taken!`,
                suggestions
            );
        } else {
            throw new ApiError(409, "Email address is already registered!");
        }
    }

    // Check for uploaded files (avatar & coverImage optional)
    const avatarLocalPath = req.files && Array.isArray(req.files.avatar) && req.files.avatar.length > 0 ? req.files.avatar[0].path : null;

    let coverImageLocalPath;
    if (req.files && Array.isArray(req.files.coverImage) && req.files.coverImage.length > 0) {
        coverImageLocalPath = req.files.coverImage[0].path;
    }

    // Upload files to Cloudinary if provided
    let avatarUrl = "";
    if (avatarLocalPath) {
        const uploadedAvatar = await uploadOnCloudinary(avatarLocalPath);
        if (uploadedAvatar?.url) {
            avatarUrl = uploadedAvatar.url;
        }
    }

    // If no custom avatar uploaded, generate default initial avatar with brand background
    if (!avatarUrl) {
        avatarUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName.trim())}&background=7b2cbf&color=fff`;
    }

    const coverImage = await uploadOnCloudinary(coverImageLocalPath);

    // create user object - create entry in db ----------------------------
    const user = await User.create({
        fullName: fullName.trim(),
        avatar: avatarUrl,
        coverImage: coverImage?.url || "",
        email: email.trim().toLowerCase(),
        password: password.trim(),
        username: username.trim().toLowerCase()
    })

    // remove password and refresh token field from response ---------------
    const createdUser = await User.findById(user._id).select(
        "-password -refreshToken"
    )

    // check for user creation ---------------------------------------------
    if(!createdUser) {
        throw new ApiError(500, "Something went wrong while registering the user!")
    }

    // return response -----------------------------------------------------
    return res.status(201).json(
        new ApiResponse(200, createdUser, "User registered Successfully!")
    )
})


const loginUser = asyncHandler(async (req, res) => {
    // req body -> data ----------------------------------------------------
    const {email, username, password} = req.body;

    // username or email ----------------------------------------------------
    if(!username && !email) {
        throw new ApiError(400, "Username or email is required");
    }

    const searchStr = (email || username || "").trim().toLowerCase();

    // find the user (case-insensitive for both email & username) ------------
    const user = await User.findOne({
        $or: [
            { email: { $regex: new RegExp(`^${searchStr.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&')}$`, "i") } },
            { username: { $regex: new RegExp(`^${searchStr.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&')}$`, "i") } }
        ]
    });

    if(!user) {
        throw new ApiError(404, "User does not exist!");
    }
    // password check --------------------------------------------------------
    const isPasswordValid = await user.isPasswordCorrect(password)

    if (!isPasswordValid) {
        throw new ApiError(401, "Invalid Password")
    }
    // access and refresh token-----------------------------------------------
    const {accessToken, refreshToken } = await generateAccessAndRefereshTokens(user._id)

    // send cookie
    const loggedInUser = await User.findById(user._id).select("-password -refreshToken")

    const isProduction = process.env.NODE_ENV === "production"
    const options = {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? "none" : "lax"
    }

    return res
    .status(200)
    .cookie("accessToken", accessToken, options)
    .cookie("refreshToken", refreshToken, options)
    .json(
        new ApiResponse(
            200, { user: loggedInUser, accessToken, refreshToken },
            "User logged In Successfully!"
        )
    )
})

const logoutUser = asyncHandler(async (req, res) => {
    await User.findByIdAndUpdate(
        req.user._id, {
            $unset : {
                refreshToken : 1
            }
        },
        {
            returnDocument: "after"
        }
    )

    const isProduction = process.env.NODE_ENV === "production"
    const options = {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? "none" : "lax"
    }

    return res
    .status(200)
    .clearCookie("accessToken", options)
    .clearCookie("refreshToken", options)
    .json(new ApiResponse(200, {}, "User logged Out!"))
})

const refereshAccessToken = asyncHandler(async (req, res) => {
    const incomigRefreshToken = req.cookies.refreshToken || req.body.refreshToken

    if (!incomigRefreshToken) {
        throw new ApiError(401, "unauthorized request")
    }

    try {
        const decodedToken = jwt.verify(
            incomigRefreshToken, process.env.REFRESH_TOKEN_SECRECT
        )
    
        const user = await User.findById(decodedToken?._id)
    
        if(!user) {
            throw new ApiError(401, "Invalid refresh token")
        }
    
        if(incomigRefreshToken !== user?.refreshToken) {
            throw new ApiError(401, "Refresh token is expired or used")
        }
    
        const isProduction = process.env.NODE_ENV === "production"
        const options =  {
            httpOnly : true,
            secure : isProduction,
            sameSite: isProduction ? "none" : "lax"
        }
    
        const { accessToken, refreshToken: newRefreshToken } = await generateAccessAndRefereshTokens(user._id)
    
        return res
        .status(200)
        .cookie("accessToken", accessToken, options)
        .cookie("refreshToken", newRefreshToken, options)
        .json(
            new ApiResponse (
                200, {accessToken, refreshToken : newRefreshToken},
                "Access token refreshed!"
            )
        )
    } catch (error) {
        throw new ApiError(401, error?.message || "Invalid refresh token")
    }
})

const changeCurrentPassword = asyncHandler(async (req, res) => {
    const {oldPassword, newPassword} = req.body

    const user = await User.findById(req.user?._id)
    const isPasswordCorrect = await user.isPasswordCorrect(oldPassword)

    if (!isPasswordCorrect) {
        throw new ApiError(400, "Invalid old password!")
    }

    user.password = newPassword
    await user.save({validateBeforeSave : false})

    return res
    .status(200)
    .json(new ApiResponse(200, {}, "Password changed successfully!"))
})

const getCurrentUser = asyncHandler(async(req, res) =>{
    return res
    .status(200)
    .json(new ApiResponse(200, req.user, "current user fetched successfully!"))
})

const updateAccountDetails = asyncHandler(async(req, res) =>{
    const {fullName, email} = req.body

    if (!fullName || !email) {
        throw new ApiError(400, "All fields are required!")        
    }

    const user = await User.findByIdAndUpdate(
        req.user?._id,
        {
            $set : {
                fullName : fullName,
                email : email
            }
        },
        { returnDocument: "after" }
    ).select("-password")

    return res
    .status(200)
    .json(new ApiResponse(200, user, "Account details update successfully!"))
})

const updateUserAvatar = asyncHandler(async(req, res) =>{
    const avatarLocalPath = req.file?.path

    if (!avatarLocalPath) {
        throw new ApiError(400, "Avatar file is missing!")
    }

    const avatar  = await uploadOnCloudinary(avatarLocalPath)

    if (!avatar || !avatar.url) {
        throw new ApiError(400, "Error while uploading avatar to Cloudinary!")
    }

    const user = await User.findByIdAndUpdate(
        req.user?._id,
        {
            $set : {
                avatar : avatar.url
            }
        },
        { returnDocument: "after" }
    ).select("-password")

    return res
    .status(200)
    .json(new ApiResponse(200, user, "Avatar image updated Successfully!"))
})

const updateUserCoverImage = asyncHandler(async(req, res) =>{
    const coverImageLocalPath = req.file?.path

    if (!coverImageLocalPath) {
        throw new ApiError(400, "Cover image is missing!")
    }

    const coverImage  = await uploadOnCloudinary(coverImageLocalPath)

    if (!coverImage || !coverImage.url) {
        throw new ApiError(400, "Error while uploading Cover Image to Cloudinary!")
    }

    const user = await User.findByIdAndUpdate(
        req.user?._id,
        {
            $set : {
                coverImage : coverImage.url
            }
        },
        { returnDocument: "after" }
    ).select("-password")

    return res
    .status(200)
    .json(new ApiResponse(200, user, "Cover image updated Successfully!"))
})

const getUserChannelProfile = asyncHandler(async (req, res) => {
    const { username } = req.params

    if(!username?.trim()){
        throw new ApiError(400, "username is missing!")
    }

    const channel = await User.aggregate([
        {
            $match : {
                username : username?.toLowerCase()
            }
        },
        {
            $lookup : {
                from : "subscriptions",
                localField : "_id",
                foreignField : "channel",
                as : "subscribers"
            }
        },
        {
            $lookup : {
                from : "subscriptions",
                localField : "_id",
                foreignField : "subscriber",
                as : "subscribedTo"
            }
        },
        {
            $addFields :{
                subscribersCount : {
                    $size : "$subscribers"
                },
                channelsSubscribedToCount : {
                    $size : "$subscribedTo"
                },
                isSubscribed : {
                    $cond : {
                        if : {$in : [req.user?._id, "$subscribers.subscriber"]},
                        then : true,
                        else : false
                    }
                }
            }
        },
        {
            $project : {
                email : 1,
                avatar : 1,
                username :1,
                fullName : 1,
                coverImage : 1,
                isSubscribed : 1,
                subscribersCount : 1,
                channelsSubscribedToCount : 1,
                hasChannel : 1,
            }
        }
    ])

    if(!channel?.length) {
        throw new ApiError(404, "channel does not exist!")
    }

    return res
    .status(200)
    .json(new ApiResponse(200, channel[0], "User channel fetched Successfully!"))
})

const getWatchHistory = asyncHandler(async (req, res) => {
    const user = await User.aggregate([
        {
            $match : {
                _id : new mongoose.Types.ObjectId(req.user._id)
            }
        },
        {
            $lookup : {
                from : "videos",
                localField : "watchHistory",
                foreignField  : "_id",
                as : "watchHistory",
                pipeline : [
                    {
                        $lookup : {
                            from : "users",
                            localField : "owner",
                            foreignField : "_id",
                            as : "owner",
                            pipeline : [
                                {
                                    $project : {
                                        avatar : 1,
                                        username :1,
                                        fullName : 1,
                                    }
                                }
                            ]
                        }
                    },
                    {
                        $addFields : {
                            owner : {
                                $first : "$owner"
                            }
                        }
                    }
                ]
            }
        }
    ])

    return res
    .status(200)
    .json(new ApiResponse(200, user[0]?.watchHistory || [], "Watch history fetched successfully!"))
})

const getSearchSuggestions = asyncHandler(async (req, res) => {
    const { query } = req.query;

    if (!query || !query.trim()) {
        return res.status(200).json(new ApiResponse(200, { users: [], videos: [], playlists: [] }, "Empty query"));
    }

    const searchTerm = query.trim();

    // 1. Search matching users with active channels (limit to 5)
    const users = await User.find({
        hasChannel: true,
        $or: [
            { username: { $regex: searchTerm, $options: "i" } },
            { fullName: { $regex: searchTerm, $options: "i" } }
        ]
    })
    .select("username fullName avatar")
    .limit(5);

    // 2. Search matching videos (limit to 5)
    const videos = await Video.find({
        title: { $regex: searchTerm, $options: "i" },
        isPublished: true
    })
    .select("title")
    .limit(5);

    // 3. Search matching playlists (limit to 5)
    const rawPlaylists = await Playlist.find({
        name: { $regex: searchTerm, $options: "i" }
    })
    .populate({
        path: "videos",
        select: "thumbnail",
        match: { isPublished: true },
        options: { limit: 1 }
    })
    .populate("owner", "username avatar")
    .limit(5);

    const playlists = rawPlaylists.map(pl => {
        const firstVideo = pl.videos && pl.videos.length > 0 ? pl.videos[0] : null;
        return {
            _id: pl._id,
            name: pl.name,
            totalVideos: pl.videos ? pl.videos.length : 0,
            coverThumbnail: firstVideo?.thumbnail || null,
            owner: pl.owner ? {
                username: pl.owner.username,
                avatar: pl.owner.avatar
            } : null
        };
    });

    return res
    .status(200)
    .json(new ApiResponse(200, { users, videos, playlists }, "Suggestions fetched successfully!"));
})

const createChannel = asyncHandler(async (req, res) => {
    const { fullName, username } = req.body;
    const user = await User.findById(req.user._id);

    if (!user) {
        throw new ApiError(404, "User not found");
    }

    if (username && username.toLowerCase() !== user.username) {
        const existingUser = await User.findOne({ username: username.toLowerCase() });
        if (existingUser) {
            // Generate username suggestions
            const suggestions = [];
            const suffixes = ["123", "_dev", "99", "_official", "creator", "_play"];
            
            for (const suffix of suffixes) {
                const candidate = `${username.trim().toLowerCase()}${suffix}`;
                const exists = await User.findOne({ username: candidate });
                if (!exists) {
                    suggestions.push(candidate);
                }
                if (suggestions.length >= 3) break;
            }

            if (suggestions.length === 0) {
                suggestions.push(`${username.trim().toLowerCase()}123`);
                suggestions.push(`${username.trim().toLowerCase()}_dev`);
            }

            throw new ApiError(400, "Username is already taken", suggestions);
        }
        user.username = username.toLowerCase();
    }

    if (fullName) {
        user.fullName = fullName;
    }

    user.hasChannel = true;
    await user.save();

    return res
    .status(200)
    .json(new ApiResponse(200, user, "Channel created successfully!"));
})

const deleteChannel = asyncHandler(async (req, res) => {
    const user = await User.findById(req.user._id);
    if (!user) {
        throw new ApiError(404, "User not found");
    }

    user.hasChannel = false;
    await user.save();

    // Delete all videos owned by this user
    await Video.deleteMany({ owner: user._id });

    // Delete all tweets posted by this user
    await Tweet.deleteMany({ owner: user._id });

    // Delete all playlists owned by this user
    await Playlist.deleteMany({ owner: user._id });

    // Remove subscriptions relating to this user
    await Subscription.deleteMany({
        $or: [
            { channel: user._id },
            { subscriber: user._id }
        ]
    });

    return res
    .status(200)
    .json(new ApiResponse(200, user, "Channel deleted successfully!"));
})

const checkEmailExists = asyncHandler(async (req, res) => {
    const { email } = req.query;
    if (!email || !email.trim()) {
        throw new ApiError(400, "Email parameter is required");
    }

    const existedUser = await User.findOne({ email: email.trim().toLowerCase() });
    if (existedUser) {
        return res.status(200).json(new ApiResponse(200, { exists: true }, "Email is already registered"));
    }

    return res.status(200).json(new ApiResponse(200, { exists: false }, "Email is available"));
});

export {
    resgisterUser,
    loginUser,
    logoutUser,
    refereshAccessToken,
    changeCurrentPassword,
    getCurrentUser,
    updateAccountDetails,
    updateUserAvatar,
    updateUserCoverImage,
    getUserChannelProfile,
    getWatchHistory,
    getSearchSuggestions,
    createChannel,
    deleteChannel,
    checkEmailExists
}