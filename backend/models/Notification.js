const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Recipient reference is required"],
      index: true
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },
    type: {
      type: String,
      enum: ["NEW_VIDEO", "COMMENT_REPLY", "COMMENT_MENTION"],
      required: [true, "Notification type is required"]
    },
    message: {
      type: String,
      required: [true, "Notification message is required"],
      trim: true,
      maxLength: [500, "Message cannot exceed 500 characters"]
    },
    video: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Video",
      default: null
    },
    comment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Comment",
      default: null
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true
    }
  },
  {
    timestamps: true
  }
);

// Compound index to quickly fetch user's notifications sorted by recency
notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });

module.exports = mongoose.model("Notification", notificationSchema);

