import mongoose, { isValidObjectId } from "mongoose";
import { Bookmark } from "../models/bookmark.models.js";
import { Tweet } from "../models/tweet.models.js";
import { ApiError } from "../utils/apiError.js";
import { ApiResponse } from "../utils/apiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const toggleBookmarkTweet = asyncHandler(async (req, res) => {
    const { tweetId } = req.params;

    if (!tweetId || !isValidObjectId(tweetId)) {
        throw new ApiError(400, "Invalid Tweet ID");
    }

    const tweet = await Tweet.findById(tweetId);
    if (!tweet) {
        throw new ApiError(404, "Tweet not found");
    }

    const existingBookmark = await Bookmark.findOne({
        tweet: tweetId,
        bookmarkedBy: req.user._id
    });

    if (existingBookmark) {
        await Bookmark.findByIdAndDelete(existingBookmark._id);
        return res
            .status(200)
            .json(new ApiResponse(200, { bookmarked: false }, "Tweet removed from bookmarks"));
    } else {
        await Bookmark.create({
            tweet: tweetId,
            bookmarkedBy: req.user._id
        });
        return res
            .status(200)
            .json(new ApiResponse(200, { bookmarked: true }, "Tweet added to bookmarks"));
    }
});

const getBookmarkedTweets = asyncHandler(async (req, res) => {
    const userId = req.user._id;

    const bookmarks = await Bookmark.find({ bookmarkedBy: userId })
        .populate({
            path: "tweet",
            populate: {
                path: "owner",
                select: "username fullName avatar"
            }
        })
        .sort({ createdAt: -1 });

    const bookmarkedTweetsList = bookmarks
        .filter(b => b.tweet)
        .map((b) => {
            const tweetObj = b.tweet.toObject();
            return {
                ...tweetObj,
                isBookmarked: true
            };
        });

    return res
        .status(200)
        .json(new ApiResponse(200, bookmarkedTweetsList, "Bookmarked tweets fetched successfully"));
});

export {
    toggleBookmarkTweet,
    getBookmarkedTweets
};
