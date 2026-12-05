const express = require("express");
const router = express.Router();
const {
  createPlaylist,
  getMyPlaylists,
  getPlaylistById,
  getWatchLaterPlaylist,
  addVideoToPlaylist,
  removeVideoFromPlaylist,
  deletePlaylist
} = require("../controllers/playlistController");
const { protect, optionalProtect } = require("../middleware/authMiddleware");

// GET /api/playlists - List all playlists of authenticated user
// POST /api/playlists - Create a new playlist
router.route("/")
  .get(protect, getMyPlaylists)
  .post(protect, createPlaylist);

// GET /api/playlists/watch-later - Access default Watch Later playlist
router.get("/watch-later", protect, getWatchLaterPlaylist);

// GET /api/playlists/:id - Public playlists are viewable; private playlists require owner JWT
// DELETE /api/playlists/:id - Delete a custom playlist (disallowing Watch Later)
router.route("/:id")
  .get(optionalProtect, getPlaylistById)
  .delete(protect, deletePlaylist);

// POST /api/playlists/:id/videos/:videoId - Add video to playlist
// DELETE /api/playlists/:id/videos/:videoId - Remove video from playlist
router.route("/:id/videos/:videoId")
  .post(protect, addVideoToPlaylist)
  .delete(protect, removeVideoFromPlaylist);

module.exports = router;

