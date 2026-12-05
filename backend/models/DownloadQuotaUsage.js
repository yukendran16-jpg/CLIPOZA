const mongoose = require("mongoose");

const downloadQuotaUsageSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    periodType: {
      type: String,
      enum: ["daily", "monthly"],
      required: true
    },
    periodKey: {
      type: String,
      required: true,
      trim: true
    },
    usedCount: {
      type: Number,
      default: 0,
      min: 0
    }
  },
  {
    timestamps: true
  }
);

downloadQuotaUsageSchema.index(
  { user: 1, periodType: 1, periodKey: 1 },
  { unique: true }
);

module.exports = mongoose.model("DownloadQuotaUsage", downloadQuotaUsageSchema);

