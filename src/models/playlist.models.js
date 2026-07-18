// isme videos jyada honge to video[{type : , ref}]
import mongoose from "mongoose";

const playlistScheme = new mongoose.Schema({
    name : {
        type : String,
        required : true,
    },
    description : {
        type : String,
        required : true
    },
    videos : [
        {
            type : mongoose.Schema.Types.ObjectId,
            ref : "Video"
        }
    ],
    owner : {
        type : mongoose.Schema.Types.ObjectId,
        ref : "User"
    },
    viewedBy: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
        },
    ],
    views: {
        type: Number,
        default: 0,
    }
}, {timestamps : true})

export const Playlist = mongoose.model("Playlist", playlistScheme)