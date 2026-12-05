const express = require("express");
const router = express.Router();
const {
  getModerationReports,
  reviewReportDecision,
  getModerationAuditLogs
} = require("../controllers/moderationController");
const { protect, requireAdmin } = require("../middleware/authMiddleware");

// All moderation routes require JWT authentication AND administrator role
router.use(protect, requireAdmin);

router.get("/reports", getModerationReports);
router.post("/reports/:reportId/decision", reviewReportDecision);
router.get("/audit-logs", getModerationAuditLogs);

module.exports = router;

