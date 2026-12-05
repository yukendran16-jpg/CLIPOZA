const express = require("express");
const router = express.Router();
const {
  getVideoComments,
  addComment,
  updateComment,
  deleteComment,
  reactToComment,
  translateComment,
  reportComment
} = require("../controllers/commentController");
const { protect, optionalProtect } = require("../middleware/authMiddleware");

// Public route (optional auth for viewer's reactions & report status)
router.get("/video/:videoId", optionalProtect, getVideoComments);

// Public translation endpoint (with backend caching & safety)
router.post("/:commentId/translate", translateComment);

// Protected routes (JWT required)
router.post("/video/:videoId", protect, addComment);
router.put("/:commentId", protect, updateComment);
router.delete("/:commentId", protect, deleteComment);
router.post("/:commentId/react", protect, reactToComment);
router.post("/:commentId/report", protect, reportComment);

module.exports = router;
