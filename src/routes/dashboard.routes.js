import { Router } from "express";
import { verifyJWT } from "../middleware/auth.middleware.js";
import { getChannelStats, getChannelVideos } from "../controllers/dashboard.controllers.js";

const router = Router();
router.route("/channelstats").get(verifyJWT, getChannelStats);
router.route("/channelvideos").get(verifyJWT, getChannelVideos);
router.route("/channelvideos/:userId").get(verifyJWT, getChannelVideos);

export default router