import { Router } from "express";
import { verifyJWT, verifyJWTOptional } from "../middleware/auth.middleware.js";
import { createTweet, deleteTweet, getUserTweets, getAllTweets, getTweetById, updateTweet } from "../controllers/tweet.controllers.js";
import { upload } from "../middleware/multer.middleware.js";

const router = Router();

router.route("/create-tweet").post(verifyJWT, upload.single("image"), createTweet);
router.route("/alltweets").get(verifyJWTOptional, getAllTweets);
router.route("/getusertweet/:userId").get(verifyJWTOptional, getUserTweets);
router.route("/get-tweet/:tweetId").get(verifyJWTOptional, getTweetById);
router.route("/update-tweet/:tweetId").patch(verifyJWT, updateTweet);
router.route("/delete-tweet/:tweetId").delete(verifyJWT, deleteTweet);

export default router;