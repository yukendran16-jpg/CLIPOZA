const mongoose = require("mongoose");

const moderationAuditLogSchema = new mongoose.Schema(
  {
    admin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Admin reference is required"],
      index: true
    },
    action: {
      type: String,
      enum: [
        "RESOLVE_REPORT",
        "DISMISS_REPORT",
        "HIDE_COMMENT",
        "RESTORE_COMMENT",
        "REMOVE_COMMENT"
      ],
      required: [true, "Moderation action is required"]
    },
    targetComment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Comment",
      required: [true, "Target comment reference is required"],
      index: true
    },
    targetReport: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CommentReport",
      default: null
    },
    targetVideo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Video",
      default: null
    },
    previousStatus: {
      type: String,
      default: ""
    },
    newStatus: {
      type: String,
      default: ""
    },
    note: {
      type: String,
      trim: true,
      maxLength: [500, "Audit note cannot exceed 500 characters"],
      default: ""
    }
  },
  {
    timestamps: true
  }
);

moderationAuditLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model("ModerationAuditLog", moderationAuditLogSchema);

