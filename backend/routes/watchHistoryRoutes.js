const express = require("express");
const router = express.Router();
const {
  addToWatchHistory,
  getWatchHistory,
  removeFromWatchHistory,
  clearWatchHistory
} = require("../controllers/watchHistoryController");
const { protect } = require("../middleware/authMiddleware");

// All watch history operations require authentication
router.use(protect);

// Retrieve full watch history and clear all watch history
router.route("/").get(getWatchHistory).delete(clearWatchHistory);

// Add video to watch history and remove single video from watch history
router.route("/:videoId").post(addToWatchHistory).delete(removeFromWatchHistory);

module.exports = router;

