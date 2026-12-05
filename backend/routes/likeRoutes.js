const express = require("express");
const router = express.Router();
const {
  toggleVideoLike,
  getVideoLikeStatus,
  getMyLikedVideos
} = require("../controllers/likeController");
const { protect, optionalProtect } = require("../middleware/authMiddleware");

// Protected route to get all videos liked by authenticated user
router.get("/my", protect, getMyLikedVideos);

// Public route to get video like count and authenticated user's like status
router.get("/video/:videoId", optionalProtect, getVideoLikeStatus);

// Protected route to toggle like / unlike for authenticated user
router.post("/video/:videoId", protect, toggleVideoLike);

module.exports = router;

