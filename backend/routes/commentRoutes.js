const express = require("express");
const router = express.Router();
const {
  getVideoComments,
  addComment,
  updateComment,
  deleteComment
} = require("../controllers/commentController");
const { protect } = require("../middleware/authMiddleware");

// Public route to fetch all comments for a video
router.get("/video/:videoId", getVideoComments);

// Protected routes (JWT required)
router.post("/video/:videoId", protect, addComment);
router.put("/:commentId", protect, updateComment);
router.delete("/:commentId", protect, deleteComment);

module.exports = router;

