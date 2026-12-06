const mongoose = require("mongoose");

const videoSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Video title is required"],
      trim: true,
      maxLength: [150, "Title cannot exceed 150 characters"]
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxLength: [5000, "Description cannot exceed 5000 characters"]
    },
    videoUrl: {
      type: String,
      required: [true, "Video URL is required"]
    },
    thumbnailUrl: {
      type: String,
      required: [true, "Thumbnail URL is required"]
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Video owner is required"],
      index: true
    },
    views: {
      type: Number,
      default: 0,
      min: [0, "Views cannot be negative"]
    },
    duration: {
      type: Number,
      default: 0,
      min: [0, "Duration cannot be negative"]
    },
    category: {
      type: String,
      default: "All",
      trim: true
    },
    tags: {
      type: [String],
      default: []
    },
    videoType: {
      type: String,
      enum: ["normal", "short"],
      default: "normal",
      index: true
    },
    requiredPlan: {
      type: String,
      enum: ["free", "bronze", "silver", "gold"],
      default: "free",
      index: true
    },
    contentCategory: {
      type: String,
      enum: ["standard", "premium_video", "premium_course", "exclusive_gold"],
      default: "standard"
    }
  },
  {
    timestamps: true
  }
);

// Compound text index for video search functionality
videoSchema.index({ title: "text", description: "text" });

// Recency index for home feed & Shorts feed sorting
videoSchema.index({ createdAt: -1 });
videoSchema.index({ videoType: 1, createdAt: -1 });

module.exports = mongoose.model("Video", videoSchema);

