import mongoose, {isValidObjectId} from "mongoose"
import {Like} from "../models/like.models.js"
import { Video } from "../models/video.models.js"
import { Tweet } from "../models/tweet.models.js"
import {Comment} from "../models/comment.models.js"
import {ApiError} from "../utils/apiError.js"
import {ApiResponse} from "../utils/apiResponse.js"
import {asyncHandler} from "../utils/asyncHandler.js"

const toggleVideoLike = asyncHandler(async (req, res) => {
    const {videoId} = req.params
    //TODO: toggle like on video
    if (!videoId || !isValidObjectId(videoId)) {
        throw new ApiError(400, "Bad request");
    }

    const video = await Video.findById(videoId);
    if (!video) {
        throw new ApiError(404, "Video not found!");
    }

    const existingVideoLike = await Like.findOne({
        likedBy : req.user._id,
        video : videoId
    });

    if (existingVideoLike) {
        await existingVideoLike.deleteOne();

        return res.status(200).json(
            new ApiResponse(
                200, { isLiked : false },
                "unliked successfully!"
            )
        )
    }

    await Like.create({
        likedBy : req.user._id,
        video : videoId
    });

    return res.status(200).json(
        new ApiResponse(
            200, { isLiked : true },
            "Liked Successfully!"
        )
    );
})

const toggleCommentLike = asyncHandler(async (req, res) => {
     //TODO: toggle like on comment
    const { commentId } = req.params;

    // Validate ID
    if (!commentId || !isValidObjectId(commentId)) {
        throw new ApiError(400, "Invalid commentId!");
    }

    // Check comment exists
    const comment = await Comment.findById(commentId);
    if (!comment) {
        throw new ApiError(404, "Comment not found!");
    }

    // Check existing like
    const existingLike = await Like.findOne({
        likedBy: req.user._id,
        comment: commentId
    });

    // UNLIKE
    if (existingLike) {
        await existingLike.deleteOne();

        return res.status(200).json(
            new ApiResponse(
                200,
                { isLiked: false },
                "Comment unliked successfully!"
            )
        );
    }

    // LIKE
    await Like.create({
        likedBy: req.user._id,
        comment: commentId
    });

    return res.status(200).json(
        new ApiResponse(
            200,
            { isLiked: true },
            "Comment liked successfully!"
        )
    );
});

const toggleTweetLike = asyncHandler(async (req, res) => {
    const {tweetId} = req.params
    //TODO: toggle like on tweet
    if (!tweetId || !isValidObjectId(tweetId)) {
        throw new ApiError(400, "Bad request!");
    }

    const tweet = await Tweet.findById(tweetId);
    if (!tweet) {
        throw new ApiError(404, "Tweet Not found");
    }

    const existingTweetLike = await Like.findOne({
        likedBy : req.user._id,
        tweet : tweetId
    })

    if (existingTweetLike) {
        await existingTweetLike.deleteOne();

        return res.status(200).json(
            new ApiResponse( 200,
                { isLiked : false },
                "unliked successfully"
            )
        )
    }

    await Like.create({
        likedBy : req.user._id,
        tweet : tweetId
    });

    return res.status(200).json(
        new ApiResponse(
            200, { isLiked : true },
            "Liked successfully!"
        )
    );
})

const getLikedVideos = asyncHandler(async (req, res) => {
    //TODO: get all liked videos
    const userId = req.user._id;

    const likes = await Like.find({
        likedBy : userId,
        video : { $exists : true, $ne : null}
    }).sort({ createdAt: -1 }).populate({
        path : "video",
        select : "title thumbnail owner createdAt duration views isPublished",
        populate: {
            path: "owner",
            select: "username avatar"
        }
    }).populate({
        path: "likedBy",
        select: "_id"
    });

    // If a liked video was deleted, cleanup orphan like records and skip them.
    const orphanLikeIds = likes
        .filter((like) => !like?.video)
        .map((like) => like?._id)
        .filter(Boolean);

    if (orphanLikeIds.length > 0) {
        await Like.deleteMany({ _id: { $in: orphanLikeIds } });
    }

    const likedVideos = likes
        .filter((like) => Boolean(like?.video))
        .map((like) => ({
            ...like.video.toObject(),
            ownerDetails: like.video.owner || null
        }))
        .filter((video) => Boolean(video));

    return res.status(200).json(
        new ApiResponse(
            200, likedVideos, "Liked videos fetched successfullly!"
        )
    );
})

export {
    toggleCommentLike,
    toggleTweetLike,
    toggleVideoLike,
    getLikedVideos
}