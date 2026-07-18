import { Router } from "express";
import { deleteVideo, getAllVideos, getVideoById, publishAVideo, togglePublishStatus, updateVideo } from "../controllers/video.controllers.js";
import { upload } from "../middleware/multer.middleware.js";
import { verifyJWT, verifyJWTOptional } from "../middleware/auth.middleware.js";

const router = Router()

router.route("/allvideos").get(getAllVideos)
router.route("/:videoId").get(verifyJWTOptional, getVideoById)
router.route("/upload-videos").post(verifyJWT, upload.single("videoFile"), publishAVideo)
router.route("/update-details/:videoId").patch(verifyJWT, upload.single("thumbnail"), updateVideo)
router.route("/delete/:videoId").delete(verifyJWT, deleteVideo);
router.route("/toggle-update/:videoId").patch(verifyJWT, togglePublishStatus);

export default router