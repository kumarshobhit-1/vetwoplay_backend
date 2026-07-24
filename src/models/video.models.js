import mongoose, { mongo } from "mongoose";
import mongooseAggregatePaginate from "mongoose-aggregate-paginate-v2";

const videoSchema = new mongoose.Schema({
    videoFile : {
        type : String, // cloudinary url
        required : true,
    },
    thumbnail : {
        type : String, // cloudinary url
        required : true,
    },
    title : {
        type : String,
        required : true,
    },
    description : {
        type : String,
    },
    duration : {
        type : Number,
        required : true,
    },
    views : {
        type : Number,
        default : 0
    },
    viewedBy: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
        },
    ],
    isPublished : {
        type : Boolean,
        default : true
    },
    owner : {
        type : mongoose.Schema.Types.ObjectId,
        ref : "User"
    },
    videoPublicId: {
        type: String,
        required: true
    },
    thumbnailPublicId: {
        type: String,
        required: true
    },
    category: {
        type: String,
        enum: ["All", "Coding", "Gaming", "Music", "React", "Tech", "Vlogs"],
        default: "All"
    }

},{timestamps : true})

videoSchema.plugin(mongooseAggregatePaginate)

export const Video = mongoose.model("Video", videoSchema)