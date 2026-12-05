const express = require("express");
const router = express.Router();
const {
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead
} = require("../controllers/notificationController");
const { protect } = require("../middleware/authMiddleware");

// All notification endpoints require JWT authentication
router.use(protect);

// GET /api/notifications - Get authenticated user's notifications
router.get("/", getNotifications);

// GET /api/notifications/unread-count - Get total unread notifications
router.get("/unread-count", getUnreadCount);

// PATCH /api/notifications/read-all - Mark all user's notifications as read
router.patch("/read-all", markAllAsRead);

// PATCH /api/notifications/:id/read - Mark a single notification as read
router.patch("/:id/read", markAsRead);

module.exports = router;

