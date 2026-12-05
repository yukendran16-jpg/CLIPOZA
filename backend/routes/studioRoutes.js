const express = require("express");
const router = express.Router();
const {
  getStudioDashboard,
  getStudioVideos,
  updateStudioVideo,
  deleteStudioVideo,
  getStudioAnalytics,
  getStudioComments,
  replyToStudioComment,
  deleteStudioComment
} = require("../controllers/studioController");
const { protect } = require("../middleware/authMiddleware");
const { uploadThumbnailOnly } = require("../middleware/uploadMiddleware");

// Protect all Creator Studio endpoints with JWT authentication
router.use(protect);

// GET /api/studio/dashboard - Authenticated creator's studio overview
router.get("/dashboard", getStudioDashboard);

// GET /api/studio/analytics - Authenticated creator's analytics (channel or individual video)
router.get("/analytics", getStudioAnalytics);

// GET /api/studio/videos - Authenticated creator's content library with filters & pagination
router.get("/videos", getStudioVideos);

// PUT /api/studio/videos/:id - Update metadata & optional thumbnail replacement (Owner Only)
// DELETE /api/studio/videos/:id - Delete video + clean up Cloudinary & DB references (Owner Only)
router.route("/videos/:id")
  .put(uploadThumbnailOnly, updateStudioVideo)
  .delete(deleteStudioVideo);

// Creator Studio Comment Management (Video Owner Only)
router.get("/comments", getStudioComments);
router.post("/comments/:commentId/reply", replyToStudioComment);
router.delete("/comments/:commentId", deleteStudioComment);

module.exports = router;

