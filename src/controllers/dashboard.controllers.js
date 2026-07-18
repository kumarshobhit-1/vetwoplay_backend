import mongoose, {isValidObjectId} from "mongoose"
import {Video} from "../models/video.models.js"
import {Subscription} from "../models/subscription.models.js"
import {Like} from "../models/like.models.js"
import { User } from "../models/user.models.js"
import {ApiError} from "../utils/apiError.js"
import {ApiResponse} from "../utils/apiResponse.js"
import {asyncHandler} from "../utils/asyncHandler.js"

const getChannelStats = asyncHandler(async (req, res) => {
    // TODO: Get the channel stats like total video views, total subscribers, total videos, total likes etc.
    const userId = req.user._id;
    // Total videos
    const totalVideos = await Video.countDocuments({ owner: userId });

    // Total views
    const viewsResult = await Video.aggregate([
        { $match: { owner: userId } },
        {
            $group: {
                _id: null,
                totalViews: { $sum: "$views" }
            }
        }
    ]);

    const totalViews = viewsResult[0]?.totalViews || 0;

    // Total subscribers
    const totalSubscribers = await Subscription.countDocuments({
        channel: userId
    });

    // Get all video IDs of this user
    const userVideos = await Video.find({ owner: userId }).select("_id");

    const videoIds = userVideos.map(video => video._id);

    // Total likes on all videos
    const totalLikes = await Like.countDocuments({
        video: { $in: videoIds }
    });

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                totalVideos,
                totalViews,
                totalSubscribers,
                totalLikes
            },
            "Channel stats fetched successfully!"
        )
    );
});

const getChannelVideos = asyncHandler(async (req, res) => {
    // Use route param when provided, otherwise fallback to logged-in user.
    const requestedUserId = req.params?.userId;
    const targetUserId = requestedUserId || req.user?._id?.toString();

    if (!targetUserId || !isValidObjectId(targetUserId)) {
        throw new ApiError(400, "Invalid userId!");
    }

    const user = await User.findById(targetUserId);
    if (!user) {
        throw new ApiError(404, "User not found!");
    }

    // Dashboard should show all own videos so user can toggle publish/unpublish.
    const videos = await Video.find({ owner: targetUserId })
        .sort({ createdAt: -1 })
        .populate("owner", "username avatar");

    const videoIds = videos.map((video) => video._id);

    const likeAgg = await Like.aggregate([
        { $match: { video: { $in: videoIds } } },
        { $group: { _id: "$video", count: { $sum: 1 } } },
    ]);

    const likesMap = new Map(likeAgg.map((item) => [String(item._id), item.count]));

    const videosWithMeta = videos.map((video) => ({
        ...video.toObject(),
        likesCount: likesMap.get(String(video._id)) || 0,
    }));

    return res.status(200).json(
        new ApiResponse(
            200,
            videosWithMeta,
            "Channel videos fetched successfully!"
        )
    );
});

export {
    getChannelStats, 
    getChannelVideos
}