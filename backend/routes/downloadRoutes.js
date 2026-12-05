const express = require("express");
const router = express.Router();
const {
  getDownloadQuota,
  getDownloadHistory,
  requestVideoDownload,
  streamVideoDownload,
  retryFailedDownload,
  updateDeviceRestriction,
  getAdminDownloadAudit
} = require("../controllers/downloadController");
const { protect, requireAdmin } = require("../middleware/authMiddleware");

router.get("/quota", protect, getDownloadQuota);
router.get("/history", protect, getDownloadHistory);
router.post("/request/:videoId", protect, requestVideoDownload);
router.get("/:downloadId/stream", streamVideoDownload);
router.post("/:downloadId/retry", protect, retryFailedDownload);
router.patch("/devices", protect, updateDeviceRestriction);

// Admin-only download & suspicious activity audit
router.get("/admin/audit", protect, requireAdmin, getAdminDownloadAudit);

module.exports = router;

