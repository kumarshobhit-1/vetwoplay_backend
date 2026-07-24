import mongoose, { isValidObjectId } from "mongoose"
import {Comment} from "../models/comment.models.js"
import {Video} from "../models/video.models.js"
import { Like } from "../models/like.models.js"
import {ApiError} from "../utils/apiError.js"
import {ApiResponse} from "../utils/apiResponse.js"
import {asyncHandler} from "../utils/asyncHandler.js"


const getVideoComments = asyncHandler(async (req, res) => {
    //TODO: get all comments for a video
    const { videoId } = req.params;
    let { page = 1, limit = 10 } = req.query;

    // Convert to number
    page = parseInt(page);
    limit = parseInt(limit);

    // Validate videoId
    if (!videoId || !isValidObjectId(videoId)) {
        throw new ApiError(400, "Invalid videoId!");
    }

    // Check video exists
    const video = await Video.findById(videoId);
    if (!video) {
        throw new ApiError(404, "Video not found!");
    }

    const skip = (page - 1) * limit;

    // Get comments
    const comments = await Comment.find({ video: videoId })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("owner", "username avatar hasChannel");

    const commentsWithMeta = await Promise.all(
        comments.map(async (comment) => {
            const [likesCount, isLiked] = await Promise.all([
                Like.countDocuments({ comment: comment._id }),
                req.user ? Like.exists({ comment: comment._id, likedBy: req.user._id }) : false,
            ])

            return {
                ...comment.toObject(),
                likesCount,
                isLiked: Boolean(isLiked),
            }
        })
    )

    // Total count
    const totalComments = await Comment.countDocuments({ video: videoId });

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                comments: commentsWithMeta,
                totalComments,
                currentPage: page,
                totalPages: Math.ceil(totalComments / limit)
            },
            "Comments fetched successfully!"
        )
    );
});

const addComment = asyncHandler(async (req, res) => {
    // add new comment
    const { videoId } = req.params;
    const { content } = req.body;

    // Validate videoId
    if (!videoId || !isValidObjectId(videoId)) {
        throw new ApiError(400, "Invalid videoId!");
    }

    // Check video exists
    const video = await Video.findById(videoId);
    if (!video) {
        throw new ApiError(404, "Video not found!");
    }

    // Validate content
    if (!content || !content.trim()) {
        throw new ApiError(400, "Content is required!");
    }

    const trimmedContent = content.trim();

    // Create comment
    const comment = await Comment.create({
        content: trimmedContent,
        owner: req.user._id,
        video: videoId
    });

    // Populate owner
    await comment.populate("owner", "username avatar");

    return res.status(201).json(
        new ApiResponse(
            201,
            comment,
            "Comment added successfully!"
        )
    );
});

    
const updateComment = asyncHandler(async (req, res) => {
    // TODO: update a comment
    const { commentId } = req.params;
    const { content } = req.body;

    // Validate commentId
    if (!commentId || !isValidObjectId(commentId)) {
        throw new ApiError(400, "Invalid commentId!");
    }

    // Find comment
    const comment = await Comment.findById(commentId);
    if (!comment) {
        throw new ApiError(404, "Comment not found!");
    }

    // Ownership check
    if (comment.owner.toString() !== req.user._id.toString()) {
        throw new ApiError(403, "You are not allowed to update this comment!");
    }

    // Validate content
    if (!content || !content.trim()) {
        throw new ApiError(400, "Content is required!");
    }

    const trimmedContent = content.trim();

    // Update
    comment.content = trimmedContent;
    await comment.save();

    // Optional populate
    await comment.populate("owner", "username avatar");

    return res.status(200).json(
        new ApiResponse(
            200,
            comment,
            "Comment updated successfully!"
        )
    );
});


const deleteComment = asyncHandler(async (req, res) => {
    // TODO: delete a comment
    const { commentId } = req.params;

    // Validate commentId
    if (!commentId || !isValidObjectId(commentId)) {
        throw new ApiError(400, "Invalid commentId!");
    }

    // Find comment
    const comment = await Comment.findById(commentId);
    if (!comment) {
        throw new ApiError(404, "Comment not found!");
    }

    // Ownership check
    if (comment.owner.toString() !== req.user._id.toString()) {
        throw new ApiError(403, "You are not allowed to delete this comment!");
    }

    // Delete comment
    await comment.deleteOne();

    return res.status(200).json(
        new ApiResponse(
            200,
            null,
            "Comment deleted successfully!"
        )
    );
});

export {
    getVideoComments, 
    addComment, 
    updateComment,
    deleteComment
}