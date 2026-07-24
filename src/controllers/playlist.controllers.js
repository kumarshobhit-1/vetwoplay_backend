import mongoose, {isValidObjectId} from "mongoose"
import {Playlist} from "../models/playlist.models.js"
import { Video } from "../models/video.models.js"
import {ApiError} from "../utils/apiError.js"
import {ApiResponse} from "../utils/apiResponse.js"
import {asyncHandler} from "../utils/asyncHandler.js"

const withPlaylistMeta = (playlistDoc) => {
    const playlist = typeof playlistDoc?.toObject === "function"
        ? playlistDoc.toObject()
        : playlistDoc;

    if (!playlist) return playlist;

    const firstVideo = Array.isArray(playlist.videos) ? playlist.videos[0] : null;
    const coverThumbnail =
        typeof firstVideo?.thumbnail === "string"
            ? firstVideo.thumbnail
            : firstVideo?.thumbnail?.url || null;

    return {
        ...playlist,
        totalVideos: Array.isArray(playlist.videos) ? playlist.videos.length : 0,
        totalViews: Number(playlist.views || 0),
        coverThumbnail,
    };
};


const createPlaylist = asyncHandler(async (req, res) => {
    const {name, description} = req.body
    //TODO: create playlist
    if (!name?.trim()) {
        throw new ApiError(400, "Name is required!")
    }

    const trimmedName = name.trim();
    const trimmedDescription = description ? description.trim() : "";

    if (trimmedDescription.length > 500) {
        throw new ApiError(400, "Description must be less than 500 characters!")
    }

    const playlist = await Playlist.create({
        name : trimmedName,
        description : trimmedDescription,
        videos : [],
        owner : req.user._id
    });

    await playlist.populate("owner", "username avatar");

    return res
    .status(201)
    .json(new ApiResponse(201, withPlaylistMeta(playlist), "Playlist is created!"));

})

const getUserPlaylists = asyncHandler(async (req, res) => {
    const {userId} = req.params
    //TODO: get user playlists
    if (!userId || !isValidObjectId(userId)) {
        throw new ApiError(400, "Invalid User Id!");
    }

    const playlists = await Playlist.find({ owner : userId })
        .populate({
            path: "videos",
            select: "thumbnail",
            match: { isPublished: true },
        })
        .populate("owner", "username avatar")
        .sort({ createdAt : -1 });

    const playlistsWithMeta = playlists.map(withPlaylistMeta);
    
    return res
    .status(200)
    .json(new ApiResponse(200, {playlistsCount : playlistsWithMeta.length, playlists: playlistsWithMeta}, "Playlists fetched successfully!"));
})

const getPlaylistById = asyncHandler(async (req, res) => {
    const {playlistId} = req.params
    //TODO: get playlist by id
    if (!playlistId || !isValidObjectId(playlistId)) {
        throw new ApiError(400, "Invalid playlist Id!");
    }

    let playlistbyId = await Playlist.findOneAndUpdate(
        {
            _id: playlistId,
            viewedBy: { $ne: req.user._id },
        },
        {
            $addToSet: { viewedBy: req.user._id },
            $inc: { views: 1 },
        },
        { returnDocument: "after" }
    )
        .populate({
            path: "videos",
            match: { isPublished: true },
        })
        .populate("owner", "username avatar hasChannel");

    // If the user has already viewed this playlist, return current document without increment.
    if (!playlistbyId) {
        playlistbyId = await Playlist.findById(playlistId)
            .populate({
                path: "videos",
                match: { isPublished: true },
            })
            .populate("owner", "username avatar hasChannel");
    }

    if (!playlistbyId) {
        throw new ApiError(404, "playlist not found!")
    }

    return res
    .status(200)
    .json(new ApiResponse(200, withPlaylistMeta(playlistbyId), "Playlist fetched successfully!"));
})

const addVideoToPlaylist = asyncHandler(async (req, res) => {
    const {playlistId, videoId} = req.params

    if (!playlistId || !isValidObjectId(playlistId) || !videoId || !isValidObjectId(videoId)) {
        throw new ApiError(400, "Bad Request!");
    }

    const playlist = await Playlist.findById(playlistId);
    if (!playlist) {
        throw new ApiError(404, "Playlist not found!");
    }
    const isOwner = playlist.owner.toString() === req.user._id.toString();

    if (!isOwner) {
        throw new ApiError(403, "You are not owner of this playlist!")
    }

    const video = await Video.findById(videoId);
    if (!video) {
        throw new ApiError(404, "Video not found!");
    }

    const updatedPlaylist = await Playlist.findByIdAndUpdate(
        playlistId,
        {
            $addToSet : { videos : videoId }
        },{ returnDocument: "after" }
    )
    .populate({
        path: "videos",
        match: { isPublished: true },
    })
    .populate("owner", "username avatar");

    return res
    .status(200)
    .json(new ApiResponse(200, withPlaylistMeta(updatedPlaylist), "Video added to playlist successfully!"))
})

const removeVideoFromPlaylist = asyncHandler(async (req, res) => {
    const {playlistId, videoId} = req.params
    // TODO: remove video from playlist
    if (!playlistId || !isValidObjectId(playlistId) || !videoId || !isValidObjectId(videoId)) {
        throw new ApiError(400, "Bad request!");
    }

    const playlist = await Playlist.findById(playlistId);
    if (!playlist) {
        throw new ApiError(404, "Playlist not found!");
    }

    const isOwner = playlist.owner.toString() === req.user._id.toString();
    if (!isOwner) {
        throw new ApiError(403, "Your are not the owner of this playlist!");
    }

    const updatedPlaylist = await Playlist.findByIdAndUpdate(
        playlistId,
        { 
            $pull : { videos : videoId }
        }, { returnDocument: "after" }
    ).populate({
        path: "videos",
        match: { isPublished: true },
    })
    .populate("owner", "username avatar");

    return res
    .status(200)
    .json(new ApiResponse(200, withPlaylistMeta(updatedPlaylist), "Video removed form the playlist successfully!"));
})

const deletePlaylist = asyncHandler(async (req, res) => {
    const {playlistId} = req.params
    // TODO: delete playlist
    if (!playlistId || !isValidObjectId(playlistId)) {
        throw new ApiError(400, "Bad Request!");
    }

    const playlist = await Playlist.findById(playlistId);

    if (!playlist) {
        throw new ApiError(404, "Playlist Not found!");
    }

    const isOwner = playlist.owner.toString() === req.user._id.toString();

    if (!isOwner) {
        throw new ApiError(403, "Your are not the owner of this playlist!")
    }

    const  deletedPlaylist = await Playlist.findByIdAndDelete(playlistId);

    return res
    .status(200)
    .json(new ApiResponse(200, deletedPlaylist, "playlist deleted successfully!"));

})

const updatePlaylist = asyncHandler(async (req, res) => {
    const { playlistId } = req.params;
    const { name, description } = req.body;

    if (!playlistId || !isValidObjectId(playlistId)) {
        throw new ApiError(400, "Invalid playlistId!");
    }

    if (!name?.trim() && !description?.trim()) {
        throw new ApiError(400, "At least one field (name or description) is required!");
    }

    const updateFields = {};

    if (name?.trim()) {
        updateFields.name = name.trim();
    }

    if (description?.trim()) {
        updateFields.description = description.trim();
    }

    const updatedPlaylist = await Playlist.findOneAndUpdate(
        {
            _id: playlistId,
            owner: req.user._id
        },
        {
            $set: updateFields
        },
        { returnDocument: "after" }
    );

    if (!updatedPlaylist) {
        throw new ApiError(
            404,
            "Playlist not found or you are not the owner!"
        );
    }

    return res.status(200).json(
        new ApiResponse(200, withPlaylistMeta(updatedPlaylist), "Playlist updated successfully!")
    );
});

export {
    createPlaylist,
    getUserPlaylists,
    getPlaylistById,
    addVideoToPlaylist,
    removeVideoFromPlaylist,
    deletePlaylist,
    updatePlaylist
}