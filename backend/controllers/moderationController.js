const mongoose = require("mongoose");
const Comment = require("../models/Comment");
const CommentReport = require("../models/CommentReport");
const ModerationAuditLog = require("../models/ModerationAuditLog");

const ALLOWED_ACTIONS = [
  "RESOLVE_REPORT",
  "DISMISS_REPORT",
  "HIDE_COMMENT",
  "RESTORE_COMMENT",
  "REMOVE_COMMENT"
];

/**
 * @desc    List comment reports for administrator review
 * @route   GET /api/moderation/reports?status=pending|resolved|dismissed|all&page=1&limit=25
 * @access  Private (Admin Only)
 */
const getModerationReports = async (req, res) => {
  try {
    const statusParam = String(req.query?.status || "pending").toLowerCase();
    const parsedPage = Number.parseInt(String(req.query?.page || "1"), 10);
    const parsedLimit = Number.parseInt(String(req.query?.limit || "25"), 10);
    const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
    const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(100, parsedLimit) : 25;

    const filter = {};
    if (["pending", "resolved", "dismissed"].includes(statusParam)) {
      filter.status = statusParam;
    }

    const [total, reports] = await Promise.all([
      CommentReport.countDocuments(filter),
      CommentReport.find(filter)
        .populate({
          path: "comment",
          select: "text user video parentComment moderationStatus reportCount isDeleted isEdited createdAt",
          populate: { path: "user", select: "username displayName avatar" }
        })
        .populate("video", "title thumbnailUrl")
        .populate("reporter", "username displayName avatar")
        .populate("reviewedBy", "username displayName")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
    ]);

    return res.status(200).json({
      success: true,
      page,
      limit,
      total,
      hasMore: page * limit < total,
      reports
    });
  } catch (error) {
    console.error("Get Moderation Reports Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while fetching moderation reports."
    });
  }
};

/**
 * @desc    Review a report and take a documented moderation action
 * @route   POST /api/moderation/reports/:reportId/decision
 * @access  Private (Admin Only)
 */
const reviewReportDecision = async (req, res) => {
  const { reportId } = req.params;
  const { action, note } = req.body || {};
  const adminId = req.user && req.user._id;

  if (!mongoose.Types.ObjectId.isValid(reportId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid report ID format."
    });
  }

  if (!ALLOWED_ACTIONS.includes(action)) {
    return res.status(400).json({
      success: false,
      message: `Invalid moderation action. Allowed actions: ${ALLOWED_ACTIONS.join(", ")}.`
    });
  }

  const trimmedNote = typeof note === "string" ? note.trim().slice(0, 500) : "";

  try {
    const report = await CommentReport.findById(reportId);
    if (!report) {
      return res.status(404).json({
        success: false,
        message: "Report not found."
      });
    }

    const comment = await Comment.findById(report.comment);
    if (!comment) {
      return res.status(404).json({
        success: false,
        message: "Target comment no longer exists."
      });
    }

    const previousCommentStatus = comment.moderationStatus || "active";
    let nextCommentStatus = previousCommentStatus;
    let nextReportStatus = "resolved";

    if (action === "DISMISS_REPORT") {
      nextReportStatus = "dismissed";
      if (previousCommentStatus === "flagged") {
        const remainingPending = await CommentReport.countDocuments({
          comment: comment._id,
          _id: { $ne: report._id },
          status: "pending"
        });
        if (remainingPending === 0) {
          nextCommentStatus = "active";
        }
      }
    } else if (action === "RESOLVE_REPORT" || action === "RESTORE_COMMENT") {
      nextReportStatus = "resolved";
      nextCommentStatus = "active";
    } else if (action === "HIDE_COMMENT") {
      nextReportStatus = "resolved";
      nextCommentStatus = "hidden";
    } else if (action === "REMOVE_COMMENT") {
      nextReportStatus = "resolved";
      nextCommentStatus = "removed";
    }

    const now = new Date();
    comment.moderationStatus = nextCommentStatus;
    await comment.save();

    // Update this report (and if hiding/removing, resolve other pending reports on the same comment)
    report.status = nextReportStatus;
    report.reviewedBy = adminId;
    report.reviewedAt = now;
    report.resolutionNote = trimmedNote;
    await report.save();

    if (action === "HIDE_COMMENT" || action === "REMOVE_COMMENT") {
      await CommentReport.updateMany(
        { comment: comment._id, _id: { $ne: report._id }, status: "pending" },
        {
          $set: {
            status: "resolved",
            reviewedBy: adminId,
            reviewedAt: now,
            resolutionNote: trimmedNote || `Resolved via ${action}`
          }
        }
      );
    }

    const auditLog = await ModerationAuditLog.create({
      admin: adminId,
      action,
      targetComment: comment._id,
      targetReport: report._id,
      targetVideo: report.video,
      previousStatus: previousCommentStatus,
      newStatus: nextCommentStatus,
      note: trimmedNote
    });

    return res.status(200).json({
      success: true,
      message: `Moderation action '${action}' recorded successfully.`,
      report,
      commentStatus: nextCommentStatus,
      auditLog
    });
  } catch (error) {
    console.error("Review Report Decision Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while processing moderation decision."
    });
  }
};

/**
 * @desc    Fetch moderation audit logs
 * @route   GET /api/moderation/audit-logs?page=1&limit=30
 * @access  Private (Admin Only)
 */
const getModerationAuditLogs = async (req, res) => {
  try {
    const parsedPage = Number.parseInt(String(req.query?.page || "1"), 10);
    const parsedLimit = Number.parseInt(String(req.query?.limit || "30"), 10);
    const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
    const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(100, parsedLimit) : 30;

    const [total, logs] = await Promise.all([
      ModerationAuditLog.countDocuments(),
      ModerationAuditLog.find()
        .populate("admin", "username displayName avatar")
        .populate("targetComment", "text moderationStatus isDeleted")
        .populate("targetVideo", "title")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
    ]);

    return res.status(200).json({
      success: true,
      page,
      limit,
      total,
      hasMore: page * limit < total,
      logs
    });
  } catch (error) {
    console.error("Get Audit Logs Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while fetching moderation audit logs."
    });
  }
};

module.exports = {
  getModerationReports,
  reviewReportDecision,
  getModerationAuditLogs
};

