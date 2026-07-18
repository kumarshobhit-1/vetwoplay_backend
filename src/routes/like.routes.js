import { Router } from "express";
import { verifyJWT } from "../middleware/auth.middleware.js";
import { getLikedVideos, toggleCommentLike, toggleTweetLike, toggleVideoLike } from "../controllers/like.controllers.js";

const router = Router();
router.route("/videolike/:videoId").patch(verifyJWT, toggleVideoLike);
router.route("/commentlike/:commentId").patch(verifyJWT, toggleCommentLike);
router.route("/tweetlike/:tweetId").patch(verifyJWT, toggleTweetLike);
router.route("/likedvideos").get(verifyJWT, getLikedVideos);

export default router