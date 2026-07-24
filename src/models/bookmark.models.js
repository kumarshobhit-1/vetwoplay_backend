import mongoose from "mongoose";

const bookmarkSchema = new mongoose.Schema({
    tweet: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Tweet"
    },
    bookmarkedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
    }
}, { timestamps: true });

export const Bookmark = mongoose.model("Bookmark", bookmarkSchema);
