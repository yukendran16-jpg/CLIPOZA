const mongoose = require("mongoose");

const editHistoryEntrySchema = new mongoose.Schema(
  {
    previousText: {
      type: String,
      required: true,
      maxLength: 1000
    },
    editedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    editedAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);

const translationEntrySchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: true
    },
    provider: {
      type: String,
      default: "unknown"
    },
    translatedAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);

const commentSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User reference is required"],
      index: true
    },
    video: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Video",
      required: [true, "Video reference is required"],
      index: true
    },
    text: {
      type: String,
      required: [true, "Comment text cannot be empty"],
      trim: true,
      maxLength: [1000, "Comment cannot exceed 1000 characters"]
    },
    normalizedText: {
      type: String,
      default: "",
      select: false
    },
    parentComment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Comment",
      default: null,
      index: true
    },
    likes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
      }
    ],
    dislikes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
      }
    ],
    likesCount: {
      type: Number,
      default: 0,
      min: 0,
      index: true
    },
    dislikesCount: {
      type: Number,
      default: 0,
      min: 0
    },
    repliesCount: {
      type: Number,
      default: 0,
      min: 0
    },
    relevanceScore: {
      type: Number,
      default: 0,
      index: true
    },
    mentions: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
      }
    ],
    detectedLanguage: {
      type: String,
      trim: true,
      lowercase: true,
      default: "unknown"
    },
    translations: {
      type: Map,
      of: translationEntrySchema,
      default: () => new Map()
    },
    isEdited: {
      type: Boolean,
      default: false
    },
    editedAt: {
      type: Date,
      default: null
    },
    editHistory: {
      type: [editHistoryEntrySchema],
      default: []
    },
    version: {
      type: Number,
      default: 1,
      min: 1
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true
    },
    deletedAt: {
      type: Date,
      default: null
    },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },
    moderationStatus: {
      type: String,
      enum: ["active", "flagged", "hidden", "removed"],
      default: "active",
      index: true
    },
    reportCount: {
      type: Number,
      default: 0,
      min: 0
    }
  },
  {
    timestamps: true
  }
);

// Compound indexes for performant sorting and moderation queues
commentSchema.index({ video: 1, parentComment: 1, createdAt: -1 });
commentSchema.index({ video: 1, parentComment: 1, createdAt: 1 });
commentSchema.index({ video: 1, parentComment: 1, likesCount: -1, createdAt: -1 });
commentSchema.index({ video: 1, parentComment: 1, relevanceScore: -1, createdAt: -1 });
commentSchema.index({ video: 1, user: 1, createdAt: -1 });
commentSchema.index({ moderationStatus: 1, reportCount: -1, createdAt: -1 });

module.exports = mongoose.model("Comment", commentSchema);
