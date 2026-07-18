import { Router } from "express";
import { verifyJWT } from "../middleware/auth.middleware.js";
import { addVideoToPlaylist, createPlaylist, deletePlaylist, getPlaylistById, getUserPlaylists, removeVideoFromPlaylist, updatePlaylist } from "../controllers/playlist.controllers.js";

const router = Router();

router.route("/cerateplaylist").post(verifyJWT, createPlaylist);
router.route("/createplaylist").post(verifyJWT, createPlaylist);
router.route("/showplaylist/:userId").get(verifyJWT, getUserPlaylists);
router.route("/showplaylistbyid/:playlistId").get(verifyJWT, getPlaylistById);
router.route("/:playlistId/addvideo/:videoId").patch(verifyJWT, addVideoToPlaylist);
router.route("/:playlistId/removevideo/:videoId").delete(verifyJWT, removeVideoFromPlaylist);
router.route("/removeplaylist/:playlistId").delete(verifyJWT, deletePlaylist);
router.route("/updateplaylist/:playlistId").patch(verifyJWT, updatePlaylist);

export default router