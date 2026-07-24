import mongoose, {isValidObjectId} from "mongoose"
import {User} from "../models/user.models.js"
import { Subscription } from "../models/subscription.models.js"
import {ApiError} from "../utils/apiError.js"
import {ApiResponse} from "../utils/apiResponse.js"
import {asyncHandler} from "../utils/asyncHandler.js"


const toggleSubscription = asyncHandler(async (req, res) => {
    const {channelId} = req.params
    if (!channelId || !isValidObjectId(channelId)) {
        throw new ApiError(400, "Bad Request!")
    }

    if (channelId === req.user._id.toString()) {
        throw new ApiError(400, "You cannot subscribe to your own channel!")
    }

    const targetUser = await User.findById(channelId);
    if (!targetUser) {
        throw new ApiError(404, "Target user not found!");
    }

    if (!targetUser.hasChannel) {
        throw new ApiError(400, "This user profile does not have an active creator channel!");
    }

    const existingSubscription = await Subscription.findOne({
        subscriber : req.user._id,
        channel : channelId
    });

    if (existingSubscription) {
        await existingSubscription.deleteOne();

        return res.status(200).json(
            new ApiResponse(
                200, { isSubscribed : false},
                "Unsubscribed successfully"
            )
        );
    }

    await Subscription.create({
        subscriber : req.user._id,
        channel : channelId
    });

    return res.status(200).json(
        new ApiResponse(
            200,
            {isSubscribed : true},
            "Subscribed successfully!"
        )
    );
})

// controller to return subscriber list of a channel
const getUserChannelSubscribers = asyncHandler(async (req, res) => {
    const {channelId} = req.params

    if (!channelId || !isValidObjectId(channelId)) {
        throw new ApiError(400, "Bad Request!")
    }

    const channel = await User.findById(channelId);
    if (!channel) {
        throw new ApiError(404, "Channel not Found!")
    }

    const subscribers = await Subscription.find({channel : channelId })
       .populate("subscriber", "username avatar");

    const totalSubscribers = subscribers.length;

    return res.status(200).json(
        new ApiResponse(200, {totalSubscribers, subscribers}, "Subscribers fetched successfully!")
    )
})

// controller to return channel list to which user has subscribed
const getSubscribedChannels = asyncHandler(async (req, res) => {
    const { subscriberId } = req.params

    if (!subscriberId || !isValidObjectId(subscriberId)) {
        throw new ApiError(400, "Bad Request!");
    }

    const subscriberUser = await User.findById(subscriberId);
    if (!subscriberUser) {
        throw new ApiError(404, "User not found!");
    }

    const subscribedChannel = await Subscription.find({ 
        subscriber : subscriberId 
    }).populate("channel", "username avatar");
    
    let totalsubscribedChannel = subscribedChannel.length;

    return res.status(200).json(
        new ApiResponse(200, {totalsubscribedChannel, subscribedChannel}, "channels fetched successfully!")
    );
})

export {
    toggleSubscription,
    getUserChannelSubscribers,
    getSubscribedChannels
}