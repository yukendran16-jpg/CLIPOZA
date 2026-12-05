const mongoose = require("mongoose");

const viewEventSchema = new mongoose.Schema(
  {
    video: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Video",
      required: [true, "Video reference is required"],
      index: true
    },
    channel: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Channel owner reference is required"],
      index: true
    },
    viewer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },
    viewedAt: {
      type: Date,
      default: Date.now,
      index: true
    }
  },
  {
    timestamps: false
  }
);

// Compound indexes for fast channel-level and video-level daily analytics queries
viewEventSchema.index({ channel: 1, viewedAt: -1 });
viewEventSchema.index({ video: 1, viewedAt: -1 });

module.exports = mongoose.model("ViewEvent", viewEventSchema);

