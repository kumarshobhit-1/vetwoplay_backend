import express from "express"
import cors from "cors"
import cookieParser from "cookie-parser"

const app = express()

const envOrigins = (process.env.CORS_ORIGIN || "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean)

const allowedOrigins = new Set([
    ...envOrigins,
    "http://localhost:5173",
    "http://localhost:5174",
])

app.use(cors({
    origin: (origin, callback) => {
        // Allow non-browser or same-origin requests where Origin header is absent.
        if (!origin) {
            return callback(null, true)
        }

        if (allowedOrigins.has(origin)) {
            return callback(null, true)
        }

        return callback(new Error("CORS origin not allowed"), false)
    },
    credentials: true
}))

app.use(express.json({limit: "20kb"}))
app.use(express.urlencoded({extended: true, limit : "20kb"}))
app.use(express.static("public"))
app.use(cookieParser())


//routes import (segrigation of files)
import userRouter from "./routes/user.routes.js";
import videoRouter from "./routes/video.route.js";
import tweetRouter from "./routes/tweet.routes.js";
import subscriptionRouter from "./routes/subscription.routes.js";
import playlistRouter from "./routes/playlist.routes.js";
import likeRouter from "./routes/like.routes.js";
import dashboardRouter from "./routes/dashboard.routes.js";
import commentRouter from "./routes/comment.routes.js";
import contactRouter from "./routes/contact.routes.js";
import bookmarkRouter from "./routes/bookmark.routes.js";


//routes declaration
app.use("/api/v1/users", userRouter); // url like  http://localhost:8000/api/v1/users and then ye jayega routes/user.routes.js file me fir uske baad us file me jo method abd routes hongee bo perform hongee 
app.use("/api/v1/videos", videoRouter);
app.use("/api/v1/tweet", tweetRouter);
app.use("/api/v1/subscription", subscriptionRouter);
app.use("/api/v1/playlists", playlistRouter);
app.use("/api/v1/likes", likeRouter);
app.use("/api/v1/dashboard", dashboardRouter);
app.use("/api/v1/comment", commentRouter);
app.use("/api/v1/contact", contactRouter);
app.use("/api/v1/bookmarks", bookmarkRouter);

// Global Error Handling Middleware
app.use((err, req, res, next) => {
    const statusCode = err.statusCode || 500;
    const message = err.message || "Internal Server Error";
    return res.status(statusCode).json({
        success: false,
        statusCode,
        message,
        errors: err.errors || []
    });
});

export {app}