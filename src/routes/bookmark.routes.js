import { Router } from "express";
import { verifyJWT } from "../middleware/auth.middleware.js";
import { getBookmarkedTweets, toggleBookmarkTweet } from "../controllers/bookmark.controllers.js";

const router = Router();

router.use(verifyJWT); // Protect all bookmark routes

router.route("/tweets").get(getBookmarkedTweets);
router.route("/toggle/:tweetId").post(toggleBookmarkTweet);

export default router;
