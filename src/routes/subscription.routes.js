import { Router } from "express";
import { verifyJWT } from "../middleware/auth.middleware.js";
import { getSubscribedChannels, getUserChannelSubscribers, toggleSubscription } from "../controllers/subscription.controllers.js";

const router = Router();

router.route("/subscriptions/:channelId").patch(verifyJWT, toggleSubscription)
router.route("/userchannelsubscribers/:channelId").get(verifyJWT, getUserChannelSubscribers)
router.route("/subscribedchannels/:subscriberId").get(verifyJWT, getSubscribedChannels)

export default router