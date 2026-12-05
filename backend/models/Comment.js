const mongoose = require("mongoose");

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
    parentComment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Comment",
      default: null,
      index: true
    }
  },
  {
    timestamps: true
  }
);

// Compound index to quickly fetch top-level comments for a video sorted by recency
commentSchema.index({ video: 1, createdAt: -1 });

module.exports = mongoose.model("Comment", commentSchema);

