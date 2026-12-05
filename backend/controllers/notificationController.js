const mongoose = require("mongoose");
const Notification = require("../models/Notification");
const Subscription = require("../models/Subscription");

/**
 * Helper: Create notifications for all subscribers when a new video is published
 * Safely handles errors without interrupting video creation flow.
 */
const createVideoUploadNotifications = async (video, creator) => {
  try {
    if (!video || !creator || !creator._id) return;

    const creatorId = creator._id.toString();

    // 1. Fetch all subscribers for this creator
    const subscriptions = await Subscription.find({ channel: creatorId }).select("subscriber");
    if (!subscriptions || subscriptions.length === 0) return;

    const notificationsToInsert = [];

    for (const sub of subscriptions) {
      const subscriberId = sub.subscriber && sub.subscriber.toString();
      // Do not notify creator about their own upload
      if (!subscriberId || subscriberId === creatorId) continue;

      // Duplicate prevention: check if notification already exists for this video & recipient
      const existing = await Notification.findOne({
        recipient: subscriberId,
        type: "NEW_VIDEO",
        video: video._id
      });

      if (!existing) {
        notificationsToInsert.push({
          recipient: subscriberId,
          actor: creator._id,
          type: "NEW_VIDEO",
          message: `${creator.username || "A channel you subscribe to"} uploaded: "${video.title}"`,
          video: video._id,
          comment: null,
          isRead: false
        });
      }
    }

    if (notificationsToInsert.length > 0) {
      await Notification.insertMany(notificationsToInsert, { ordered: false });
    }
  } catch (error) {
    console.error("Non-fatal Notification Error (Video Upload):", error.message);
  }
};

/**
 * Helper: Create a notification when a user replies to an existing comment
 * Safely handles errors without interrupting comment creation flow.
 */
const createCommentReplyNotification = async (replyComment, parentComment, actor) => {
  try {
    if (!replyComment || !parentComment || !actor) return;

    const recipientId = parentComment.user ? parentComment.user.toString() : null;
    const actorId = actor._id ? actor._id.toString() : null;

    // Do not notify author when replying to their own comment
    if (!recipientId || !actorId || recipientId === actorId) return;

    // Duplicate prevention: check if notification already exists for this reply & recipient
    const existing = await Notification.findOne({
      recipient: recipientId,
      type: "COMMENT_REPLY",
      comment: replyComment._id
    });

    if (existing) return;

    const snippet =
      replyComment.text.length > 50
        ? `${replyComment.text.substring(0, 50)}...`
        : replyComment.text;

    await Notification.create({
      recipient: recipientId,
      actor: actor._id,
      type: "COMMENT_REPLY",
      message: `${actor.username || "Someone"} replied to your comment: "${snippet}"`,
      video: replyComment.video,
      comment: replyComment._id,
      isRead: false
    });
  } catch (error) {
    console.error("Non-fatal Notification Error (Comment Reply):", error.message);
  }
};

/**
 * Helper: Create notifications when users are @mentioned in a comment or reply.
 * Prevents self-notification and avoids duplicate notifications if recipient already received a reply notification.
 */
const createCommentMentionNotifications = async (
  comment,
  mentionedUsers,
  actor,
  excludeRecipientIds = []
) => {
  try {
    if (!comment || !Array.isArray(mentionedUsers) || mentionedUsers.length === 0 || !actor) {
      return;
    }

    const actorId = actor._id ? actor._id.toString() : null;
    const excluded = new Set((excludeRecipientIds || []).map((id) => id.toString()));
    if (actorId) excluded.add(actorId);

    const snippet =
      comment.text.length > 50 ? `${comment.text.substring(0, 50)}...` : comment.text;

    const toInsert = [];
    for (const target of mentionedUsers) {
      const targetId = target && target._id ? target._id.toString() : null;
      if (!targetId || excluded.has(targetId)) continue;
      excluded.add(targetId);

      const existing = await Notification.findOne({
        recipient: targetId,
        type: "COMMENT_MENTION",
        comment: comment._id
      });
      if (!existing) {
        toInsert.push({
          recipient: targetId,
          actor: actor._id,
          type: "COMMENT_MENTION",
          message: `@${actor.username || "Someone"} mentioned you in a comment: "${snippet}"`,
          video: comment.video,
          comment: comment._id,
          isRead: false
        });
      }
    }

    if (toInsert.length > 0) {
      await Notification.insertMany(toInsert, { ordered: false });
    }
  } catch (error) {
    console.error("Non-fatal Notification Error (Comment Mention):", error.message);
  }
};

/**
 * @desc    Get authenticated user's notifications (newest first)
 * @route   GET /api/notifications
 * @access  Private (Requires JWT)
 */
const getNotifications = async (req, res) => {
  try {
    const userId = req.user && req.user._id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required to fetch notifications."
      });
    }

    const parsedPage = Number.parseInt(String(req.query?.page ?? "1"), 10);
    const parsedLimit = Number.parseInt(String(req.query?.limit ?? "40"), 10);
    const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
    const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(100, parsedLimit) : 40;
    const skip = (page - 1) * limit;

    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ recipient: userId })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("actor", "username displayName avatar")
        .populate("video", "title thumbnailUrl duration videoType")
        .populate("comment", "text"),
      Notification.countDocuments({ recipient: userId, isRead: false })
    ]);

    return res.status(200).json({
      success: true,
      count: notifications.length,
      unreadCount,
      notifications
    });
  } catch (error) {
    console.error("Get Notifications Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while fetching notifications."
    });
  }
};

/**
 * @desc    Get unread notification count for the authenticated user
 * @route   GET /api/notifications/unread-count
 * @access  Private (Requires JWT)
 */
const getUnreadCount = async (req, res) => {
  try {
    const userId = req.user && req.user._id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required."
      });
    }

    const unreadCount = await Notification.countDocuments({
      recipient: userId,
      isRead: false
    });

    return res.status(200).json({
      success: true,
      unreadCount
    });
  } catch (error) {
    console.error("Get Unread Count Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while fetching unread count."
    });
  }
};

/**
 * @desc    Mark a single notification as read
 * @route   PATCH /api/notifications/:id/read
 * @access  Private (Requires JWT)
 */
const markAsRead = async (req, res) => {
  try {
    const userId = req.user && req.user._id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required."
      });
    }

    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID format."
      });
    }

    const notification = await Notification.findById(id);

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found."
      });
    }

    // Ownership check: user can only mark their own notifications as read
    if (notification.recipient.toString() !== userId.toString()) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to modify this notification."
      });
    }

    notification.isRead = true;
    await notification.save();

    const unreadCount = await Notification.countDocuments({
      recipient: userId,
      isRead: false
    });

    return res.status(200).json({
      success: true,
      message: "Notification marked as read.",
      notification,
      unreadCount
    });
  } catch (error) {
    console.error("Mark As Read Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while updating notification."
    });
  }
};

/**
 * @desc    Mark all notifications belonging to the authenticated user as read
 * @route   PATCH /api/notifications/read-all
 * @access  Private (Requires JWT)
 */
const markAllAsRead = async (req, res) => {
  try {
    const userId = req.user && req.user._id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required."
      });
    }

    await Notification.updateMany(
      { recipient: userId, isRead: false },
      { $set: { isRead: true } }
    );

    return res.status(200).json({
      success: true,
      message: "All notifications marked as read.",
      unreadCount: 0
    });
  } catch (error) {
    console.error("Mark All As Read Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while marking all notifications as read."
    });
  }
};

module.exports = {
  createVideoUploadNotifications,
  createCommentReplyNotification,
  createCommentMentionNotifications,
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead
};

