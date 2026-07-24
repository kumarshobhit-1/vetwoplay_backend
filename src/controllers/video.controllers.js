import mongoose, {isValidObjectId} from "mongoose"
import {Video} from "../models/video.models.js"
import {User} from "../models/user.models.js"
import { Like } from "../models/like.models.js"
import { Comment } from "../models/comment.models.js"
import { Playlist } from "../models/playlist.models.js"
import { Subscription } from "../models/subscription.models.js"
import {ApiError} from "../utils/apiError.js"
import {ApiResponse} from "../utils/apiResponse.js"
import {asyncHandler} from "../utils/asyncHandler.js"
import {deleteFromCloudinary, uploadOnCloudinary} from "../utils/cloudinary.js"
import { v2 as cloudinary } from "cloudinary";



const getAllVideos = asyncHandler(async (req, res) => {
    let { page = 1, limit = 10, query, sortBy, sortType, userId, category } = req.query;
    //TODO: get all videos based on query, sort, pagination
    const MAX_LIMIT = 50;

    page = Number(page);
    limit = Number(limit);

    if (page < 1 || limit < 1 || limit > MAX_LIMIT) {
        throw new ApiError(400, "Invalid pagination values");
    }

    const filter = {
        isPublished: true,
    };

    if (query) {
        filter.$or = [
            { title: { $regex: query, $options: "i" } },
            { description: { $regex: query, $options: "i" } }
        ];
    }

    // Filter by category if provided and not "All"
    if (category && category !== "All") {
        filter.category = category;
    }
    if (userId) {
        if (!isValidObjectId(userId)) {
            throw new ApiError(400, "Invalid userId");
        }
        filter.owner = userId;
    }

    const allowedSortFields = ["createdAt", "views", "likes"];
    const sortOptions = {};

    if (sortBy && allowedSortFields.includes(sortBy)) {
        sortOptions[sortBy] = sortType === "desc" ? -1 : 1;
    } else {
        sortOptions.createdAt = -1;
    }

    const skip = (page - 1) * limit;

    const videos = await Video.find(filter)
        .sort(sortOptions)
        .skip(skip)
        .limit(limit)
        .populate("owner", "username avatar fullName");

    const totalVideos = await Video.countDocuments(filter);
    const totalPages = Math.ceil(totalVideos / limit);

    return res.status(200).json(
        new ApiResponse(200, {
            videos,
            pagination: {
                page,
                limit,
                totalVideos,
                totalPages
            }
        }, "Videos fetched successfully")
    );
});


const publishAVideo = asyncHandler(async (req, res) => {
    const { title, description, category } = req.body;
    // TODO: get video, upload to cloudinary, create video
    
    if (!title){
        throw new ApiError(400, "Title required!")
    }

    if (!req.file) {
        throw new ApiError(400, "Video file is required!")
    }
    
    const localVideoFilePath = req.file.path;
    
    const uploadVideo = await uploadOnCloudinary(localVideoFilePath)
    if (!uploadVideo || !uploadVideo.url) {
        throw new ApiError(500, "Faild to upload Video!")
    }

    const videoUrl = uploadVideo.url;
    const duration = uploadVideo.duration;
    const publicId = uploadVideo.public_id;
 
    const thumbnailUrl = cloudinary.url(publicId, {
        resource_type: "video",
        format: "jpg",
        transformation: [
            { width: 400, height: 225, crop: "fill" },
            { start_offset: "1" }
        ]
    });

    let video;
    try {
        video = await Video.create({
            title,
            description : description || "",
            thumbnail : thumbnailUrl,
            videoFile : videoUrl,
            duration,
            owner : req.user._id,
            videoPublicId : publicId,
            thumbnailPublicId : publicId,
            category: category || "All"
        })
    } catch (error) {
        deleteFromCloudinary(publicId)
        throw error
    }
    
    if (!video) {
        throw new ApiError(500, "Something went wrong while uploading Video!")
    }

    return res
    .status(201)
    .json(new ApiResponse(201, video, "Video uploaded successfully!"))
});
    

const getVideoById = asyncHandler(async (req, res) => {
    const { videoId } = req.params

    if (!videoId || !isValidObjectId(videoId)) {
        throw new ApiError(400, "Invalid video ID")
    }

    const visibilityVideo = await Video.findById(videoId).select("owner isPublished")

    if (!visibilityVideo) {
        throw new ApiError(404, "Video not Found!")
    }

    const isOwner = req.user?._id
        ? visibilityVideo.owner?.toString() === req.user._id.toString()
        : false

    if (!visibilityVideo.isPublished && !isOwner) {
        throw new ApiError(403, "This video is not available")
    }

    let video

    if (req.user?._id) {
        video = await Video.findOneAndUpdate(
            {
                _id: videoId,
                viewedBy: { $ne: req.user._id },
            },
            {
                $addToSet: { viewedBy: req.user._id },
                $inc: { views: 1 },
            },
            { returnDocument: "after" }
        ).populate("owner", "username fullName avatar coverImage")

        // Already viewed by this user; return current state without increment.
        if (!video) {
            video = await Video.findById(videoId).populate(
                "owner",
                "username fullName avatar coverImage"
            )
        }
    } else {
        // Do not increment views for guests/logged out users!
        video = await Video.findById(videoId).populate(
            "owner",
            "username fullName avatar coverImage"
        )
    }

    if (!video) {
        throw new ApiError(404, "Video not Found!")
    }

    const likesCount = await Like.countDocuments({ video: video._id })

    const [isLiked, subscribersCount, isSubscribed] = await Promise.all([
        Like.exists({ video: video._id, likedBy: req.user?._id }),
        Subscription.countDocuments({ channel: video.owner?._id }),
        Subscription.exists({
            channel: video.owner?._id,
            subscriber: req.user?._id,
        }),
    ])

    if (req.user?._id) {
        await User.findByIdAndUpdate(req.user._id, {
            $addToSet: { watchHistory: video._id },
        })
    }

    const videoObject = video.toObject()

    videoObject.owner = {
        ...videoObject.owner,
        subscribersCount,
        isSubscribed: Boolean(isSubscribed),
    }

    videoObject.likesCount = likesCount
    videoObject.isLiked = Boolean(isLiked)

    return res
        .status(200)
        .json(new ApiResponse(200, videoObject, "Video is fetched successfully!"))
});

const updateVideo = asyncHandler(async (req, res) => {
    const { videoId } = req.params
    //TODO: update video details like title, description, thumbnail
    if(!videoId || !isValidObjectId(videoId)){
        throw new ApiError(400, "Invalid video ID")
    }

    const video = await Video.findById(videoId);

    if (!video) {
        throw new ApiError(404, "Video not Found!")
    }

    const isOwner = video.owner.toString() === req.user._id.toString();

    if (!isOwner) {
        throw new ApiError(403, "Your are not Owner of this Video!");
    }

    const {title, description, } = req.body;
    if (!title && !description && !req.file) {
        throw new ApiError(400,"Fields are required!")
    }
    
    let uploadThumbnail;

    if (req.file) {
        const localThumbnailFilePath = req.file.path;

        uploadThumbnail = await uploadOnCloudinary(localThumbnailFilePath);

        if (!uploadThumbnail || !uploadThumbnail.url) {
            throw new ApiError(400, "Error while uploading thumbnail!");
        }
    }

    const updateFields = {};

    if (title) {
        updateFields.title = title;
    }

    if (description) {
        updateFields.description = description;
    }

    if (uploadThumbnail?.url) {
        updateFields.thumbnail = uploadThumbnail.url;
    }


    const updatedVideo = await Video.findByIdAndUpdate(
        videoId,
        { $set: updateFields },
        { returnDocument: "after" }
    );


    return res
    .status(200)
    .json(new ApiResponse(200, updatedVideo, "Video Details updated Successfully!"))
})

const deleteVideo = asyncHandler(async (req, res) => {
    const { videoId } = req.params
    //TODO: delete video
    if(!videoId || !isValidObjectId(videoId)){
        throw new ApiError(400, "Invalid video ID")
    }

    const video = await Video.findById(videoId);

    if (!video) {
        throw new ApiError(404, "Video not Found!")
    }

    const isOwner = video.owner.toString() === req.user._id.toString();

    if (!isOwner) {
        throw new ApiError(403, "You are not the owner of this video");
    }

    const [cloudinaryThumbnailResult, cloudinaryVideoResult] = await Promise.all([
        deleteFromCloudinary(video.thumbnailPublicId, "image"),
        deleteFromCloudinary(video.videoPublicId, "video")
    ]);

    const thumbnailStatus = cloudinaryThumbnailResult?.result;
    const videoStatus = cloudinaryVideoResult?.result;

    if (
        (thumbnailStatus !== "ok" && thumbnailStatus !== "not found") ||
        (videoStatus !== "ok" && videoStatus !== "not found")
    ) {
        throw new ApiError(500, "Failed to delete media from Cloudinary");
    }


    // Cascade cleanup video references across other database collections
    await Promise.all([
        Like.deleteMany({ video: videoId }),
        Comment.deleteMany({ video: videoId }),
        Playlist.updateMany({ videos: videoId }, { $pull: { videos: videoId } }),
        User.updateMany({ watchHistory: videoId }, { $pull: { watchHistory: videoId } })
    ]);

    await Video.findByIdAndDelete(videoId);

    return res
    .status(200)
    .json(new ApiResponse(200, null, "Video is deleted!"))

})

const togglePublishStatus = asyncHandler(async (req, res) => {
    const { videoId } = req.params

    if (!videoId || !isValidObjectId(videoId)) {
        throw new ApiError(400, "Invalid video ID")
    }

    const video = await Video.findById(videoId);

    if (!video) {
        throw new ApiError(404, "Video not found!")
    }

    const isOwner = video.owner.toString() === req.user._id.toString();

    if (!isOwner) {
        throw new ApiError(403, "Your are not owner of this video!");
    }

    const currentStatus = video.isPublished;
    const newStatus = !currentStatus;

    video.isPublished = !video.isPublished
    await video.save()

    const message = newStatus
        ? "Video published successfully"
        : "Video unpublished successfully";


    return res
        .status(200)
        .json(new ApiResponse(200, { isPublished: newStatus }, message));



})

export {
    getAllVideos,
    publishAVideo,
    getVideoById,
    updateVideo,
    deleteVideo,
    togglePublishStatus
}