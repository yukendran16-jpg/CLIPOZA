const mongoose = require("mongoose");

const watchTimeUsageSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    dayKey: {
      type: String,
      required: true,
      trim: true
    },
    secondsWatched: {
      type: Number,
      default: 0,
      min: 0
    },
    lastHeartbeatAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

watchTimeUsageSchema.index({ user: 1, dayKey: 1 }, { unique: true });

module.exports = mongoose.model("WatchTimeUsage", watchTimeUsageSchema);

