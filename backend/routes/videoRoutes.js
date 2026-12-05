const express = require("express");
const router = express.Router();
const {
  uploadVideo,
  uploadShort,
  getAllVideos,
  getShortsFeed,
  getVideoById,
  getVideosByUserId
} = require("../controllers/videoController");
const { protect, optionalProtect } = require("../middleware/authMiddleware");
const {
  uploadVideoAndThumbnail,
  uploadShortAndThumbnail
} = require("../middleware/uploadMiddleware");

// Protected upload routes (separate workflows for standard videos vs Shorts)
router.post("/upload/shorts", protect, uploadShortAndThumbnail, uploadShort);
router.post("/upload", protect, uploadVideoAndThumbnail, uploadVideo);

// Public routes for Shorts feed, normal video feeds & playback
router.get("/shorts", optionalProtect, getShortsFeed);
router.get("/user/:userId", getVideosByUserId);
router.get("/", getAllVideos);
router.get("/:id", optionalProtect, getVideoById);

module.exports = router;

