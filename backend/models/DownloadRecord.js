const mongoose = require("mongoose");

const auditEventSchema = new mongoose.Schema(
  {
    action: { type: String, required: true, trim: true },
    at: { type: Date, default: Date.now },
    details: { type: String, default: "", trim: true }
  },
  { _id: false }
);

const downloadRecordSchema = new mongoose.Schema(
  {
    downloadId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true
    },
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
    planUsed: {
      type: String,
      enum: ["free", "bronze", "silver", "gold"],
      required: true,
      default: "free"
    },
    status: {
      type: String,
      enum: ["reserved", "streaming", "completed", "failed", "cancelled", "duplicate_reuse"],
      default: "reserved",
      index: true
    },
    fileSizeBytes: {
      type: Number,
      default: 0,
      min: 0
    },
    bytesTransferred: {
      type: Number,
      default: 0,
      min: 0
    },
    ipAddress: {
      type: String,
      default: "unknown",
      trim: true
    },
    deviceType: {
      type: String,
      default: "Desktop",
      trim: true
    },
    browser: {
      type: String,
      default: "Unknown",
      trim: true
    },
    os: {
      type: String,
      default: "Unknown",
      trim: true
    },
    userAgent: {
      type: String,
      default: "",
      trim: true
    },
    deviceFingerprint: {
      type: String,
      default: "",
      trim: true
    },
    idempotencyKey: {
      type: String,
      default: null,
      trim: true
    },
    quotaConsumed: {
      type: Boolean,
      default: false
    },
    quotaDayKey: {
      type: String,
      required: true,
      index: true
    },
    quotaMonthKey: {
      type: String,
      required: true,
      index: true
    },
    reservedAt: {
      type: Date,
      default: Date.now,
      index: true
    },
    completedAt: {
      type: Date,
      default: null,
      index: true
    },
    failedAt: {
      type: Date,
      default: null
    },
    failureReason: {
      type: String,
      default: "",
      trim: true
    },
    retryCount: {
      type: Number,
      default: 0,
      min: 0
    },
    parentDownloadId: {
      type: String,
      default: null,
      trim: true
    },
    suspiciousFlags: {
      type: [String],
      default: []
    },
    auditEvents: {
      type: [auditEventSchema],
      default: []
    }
  },
  {
    timestamps: true
  }
);

// Idempotency lookup per user (sparse so null keys don't collide)
downloadRecordSchema.index(
  { user: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: "string" } }
  }
);

// Fast lookup for 24-hour duplicate check & user history pagination
downloadRecordSchema.index({ user: 1, video: 1, status: 1, completedAt: -1 });
downloadRecordSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("DownloadRecord", downloadRecordSchema);

