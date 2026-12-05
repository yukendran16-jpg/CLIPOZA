const mongoose = require("mongoose");

const REPORT_REASONS = [
  "Spam",
  "Harassment",
  "Offensive content",
  "Hate speech",
  "Misinformation",
  "Other"
];

const commentReportSchema = new mongoose.Schema(
  {
    comment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Comment",
      required: [true, "Comment reference is required"],
      index: true
    },
    video: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Video",
      required: [true, "Video reference is required"],
      index: true
    },
    reporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Reporter reference is required"],
      index: true
    },
    reason: {
      type: String,
      enum: REPORT_REASONS,
      required: [true, "Report reason is required"]
    },
    details: {
      type: String,
      trim: true,
      maxLength: [500, "Report details cannot exceed 500 characters"],
      default: ""
    },
    status: {
      type: String,
      enum: ["pending", "resolved", "dismissed"],
      default: "pending",
      index: true
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },
    reviewedAt: {
      type: Date,
      default: null
    },
    resolutionNote: {
      type: String,
      trim: true,
      maxLength: [500, "Resolution note cannot exceed 500 characters"],
      default: ""
    }
  },
  {
    timestamps: true
  }
);

// Prevent duplicate reports from the same user for the same comment
commentReportSchema.index({ comment: 1, reporter: 1 }, { unique: true });
commentReportSchema.index({ status: 1, createdAt: -1 });

const CommentReport = mongoose.model("CommentReport", commentReportSchema);
CommentReport.REPORT_REASONS = REPORT_REASONS;

module.exports = CommentReport;

