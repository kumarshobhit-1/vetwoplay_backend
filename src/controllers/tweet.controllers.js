import mongoose, { isValidObjectId } from "mongoose"
import {Tweet} from "../models/tweet.models.js"
import {User} from "../models/user.models.js"
import { Like } from "../models/like.models.js"
import { Bookmark } from "../models/bookmark.models.js"
import { ApiError } from "../utils/apiError.js"
import {ApiResponse} from "../utils/apiResponse.js"
import {asyncHandler} from "../utils/asyncHandler.js"
import { uploadOnCloudinary } from "../utils/cloudinary.js"

const createTweet = asyncHandler(async (req, res) => {
    //TODO: create tweet
    const { content } = req.body;

    if (!content || !content.trim()) {
        throw new ApiError(400, "content is required!");
    }

    const trimedContent = content.trim();

    if (trimedContent.length > 280) {
        throw new ApiError(400, "Content must be less than 280 characters!")
    }

    const imageLocalPath = req.file?.path;
    let uploadedImageUrl = "";

    if (imageLocalPath) {
        const cloudinaryResponse = await uploadOnCloudinary(imageLocalPath);
        if (cloudinaryResponse?.url) {
            uploadedImageUrl = cloudinaryResponse.url;
        }
    }

    const tweet = await Tweet.create({
        content : trimedContent,
        image : uploadedImageUrl,
        owner : req.user._id
    })

    await tweet.populate("owner", "username avatar");

    return res
    .status(201)
    .json(new ApiResponse(201, tweet, "Tweet is created!"))
})

const getUserTweets = asyncHandler(async (req, res) => {
    // TODO: get user tweets
    const { userId } = req.params;

    if (!userId || !isValidObjectId(userId)) {
        throw new ApiError(400, "Invalid User Id!");
    }

    const tweets = await Tweet.find({ owner: userId })
        .populate("owner", "username avatar")
        .sort({ createdAt: -1 });

    const tweetsWithMeta = await Promise.all(
        tweets.map(async (tweet) => {
            const [likesCount, isLiked, isBookmarked] = await Promise.all([
                Like.countDocuments({ tweet: tweet._id }),
                req.user ? Like.exists({ tweet: tweet._id, likedBy: req.user._id }) : false,
                req.user ? Bookmark.exists({ tweet: tweet._id, bookmarkedBy: req.user._id }) : false,
            ])

            return {
                ...tweet.toObject(),
                likesCount,
                isLiked: Boolean(isLiked),
                isBookmarked: Boolean(isBookmarked),
            }
        })
    )
    

    return res
    .status(200)
    .json(new ApiResponse(200, tweetsWithMeta,"Tweets fetched successfully!"))
})

const updateTweet = asyncHandler(async (req, res) => {
    //TODO: update tweet
    const { tweetId } = req.params;

    if (!tweetId || !isValidObjectId(tweetId)) {
        throw new ApiError(400, "Invalid Tweet id!")
    }

    const tweet = await Tweet.findById(tweetId);

    if (!tweet) {
        throw new ApiError(404, "Tweet not found!");
    }

    const isOwner = tweet.owner.toString() === req.user._id.toString();

    if (!isOwner) {
        throw new ApiError(403, "You are not Onwer of this tweet!")
    }

    const { content } = req.body;

    if (!content) {
        throw new ApiError(400, "Content is required!");
    }
    
    const trimmedContent = content.trim();

    if (trimmedContent.length > 280) {
        throw new ApiError(400, "Content must be less than 280 characters!")
    }

    const updatedTweet = await Tweet.findByIdAndUpdate(
        tweetId,
        { $set : { content : trimmedContent }},
        { returnDocument: "after" }
    );

    return res
    .status(200)
    .json(new ApiResponse(200, updatedTweet, "Tweet update successfully!"));
})

const deleteTweet = asyncHandler(async (req, res) => {
    //TODO: delete tweet
    const { tweetId } = req.params;

    if (!tweetId || !isValidObjectId(tweetId)) {
        throw new ApiError(400, "Invalid Tweet id!");
    }

    const tweet = await Tweet.findById(tweetId);

    if (!tweet) {
        throw new ApiError(404, "Tweet Not Found!");
    }

    const isOwner = tweet.owner.toString() === req.user._id.toString();

    if (!isOwner) {
        throw new ApiError(403, "Your are not the owner of this Tweet!")
    }

    // Cascade cleanup tweet references across other database collections
    await Promise.all([
        Like.deleteMany({ tweet: tweetId }),
        Bookmark.deleteMany({ tweet: tweetId })
    ]);

    await Tweet.findByIdAndDelete(tweetId);

    return res
    .status(200)
    .json(new ApiResponse(200, null, "Tweet is deleted!"));
})

const getTweetById = asyncHandler(async (req, res) => {
    const { tweetId } = req.params;

    if (!tweetId || !isValidObjectId(tweetId)) {
        throw new ApiError(400, "Invalid Tweet ID!");
    }

    const tweet = await Tweet.findById(tweetId).populate("owner", "username avatar fullName");

    if (!tweet) {
        throw new ApiError(404, "Tweet not found!");
    }

    const [likesCount, isLiked] = await Promise.all([
        Like.countDocuments({ tweet: tweet._id }),
        req.user ? Like.exists({ tweet: tweet._id, likedBy: req.user._id }) : false,
    ]);

    const tweetWithMeta = {
        ...tweet.toObject(),
        likesCount,
        isLiked: Boolean(isLiked)
    };

    return res
    .status(200)
    .json(new ApiResponse(200, tweetWithMeta, "Tweet retrieved successfully"));
})

const getAllTweets = asyncHandler(async (req, res) => {
    let { page = 1, limit = 10 } = req.query;
    page = parseInt(page);
    limit = parseInt(limit);

    const skip = (page - 1) * limit;

    const tweets = await Tweet.find()
        .populate("owner", "username avatar fullName")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit);

    const tweetsWithMeta = await Promise.all(
        tweets.map(async (tweet) => {
            const [likesCount, isLiked, isBookmarked] = await Promise.all([
                Like.countDocuments({ tweet: tweet._id }),
                req.user ? Like.exists({ tweet: tweet._id, likedBy: req.user._id }) : false,
                req.user ? Bookmark.exists({ tweet: tweet._id, bookmarkedBy: req.user._id }) : false,
            ])

            return {
                ...tweet.toObject(),
                likesCount,
                isLiked: Boolean(isLiked),
                isBookmarked: Boolean(isBookmarked),
            }
        })
    )

    const totalTweets = await Tweet.countDocuments();

    return res
    .status(200)
    .json(new ApiResponse(200, {
        tweets: tweetsWithMeta,
        pagination: {
            page,
            limit,
            totalTweets,
            totalPages: Math.ceil(totalTweets / limit)
        }
    }, "All tweets fetched successfully!"))
})

export {
    createTweet,
    getUserTweets,
    getAllTweets,
    getTweetById,
    updateTweet,
    deleteTweet
}