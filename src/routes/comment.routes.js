import { Router } from "express";
import { verifyJWT, verifyJWTOptional } from "../middleware/auth.middleware.js";
import { addComment, deleteComment, getVideoComments, updateComment } from "../controllers/comment.controllers.js";

const router = Router();
router.route("/videocomments/:videoId").get(verifyJWTOptional, getVideoComments);
router.route("/addcomment/:videoId").post(verifyJWT, addComment);
router.route("/updatecomment/:commentId").patch(verifyJWT, updateComment);
router.route("/deletecomment/:commentId").delete(verifyJWT, deleteComment);

export default router