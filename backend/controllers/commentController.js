const mongoose = require("mongoose");
const Comment = require("../models/Comment");
const CommentReport = require("../models/CommentReport");
const Video = require("../models/Video");
const User = require("../models/User");
const {
  createCommentReplyNotification,
  createCommentMentionNotifications
} = require("./notificationController");
const translationService = require("../utils/translationService");
const moderationUtils = require("../utils/commentModerationUtils");

const getClientIp = (req) => {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || "unknown";
};

const formatCommentForViewer = (comment, viewerId, viewerRole, reportedSet) => {
  const isDeleted = Boolean(comment.isDeleted);
  const likesArr = Array.isArray(comment.likes) ? comment.likes : [];
  const dislikesArr = Array.isArray(comment.dislikes) ? comment.dislikes : [];
  const viewerStr = viewerId ? viewerId.toString() : null;

  let userReaction = null;
  if (viewerStr) {
    if (likesArr.some((id) => id.toString() === viewerStr)) {
      userReaction = "like";
    } else if (dislikesArr.some((id) => id.toString() === viewerStr)) {
      userReaction = "dislike";
    }
  }

  const ownerId = comment.user?._id ? comment.user._id.toString() : comment.user?.toString?.() || null;
  const isOwner = Boolean(viewerStr && ownerId && viewerStr === ownerId);
  const isAdmin = viewerRole === "admin";

  // Safe user payload (never expose email/password/internal flags)
  const safeUser = isDeleted
    ? {
        _id: ownerId,
        username: "deleted",
        displayName: "Deleted",
        avatar: "",
        location: ""
      }
    : comment.user && typeof comment.user === "object"
    ? {
        _id: comment.user._id,
        username: comment.user.username || "unknown",
        displayName: comment.user.displayName || comment.user.username || "CLIPOZA User",
        avatar: comment.user.avatar || "",
        location: comment.user.location || ""
      }
    : {
        _id: null,
        username: "deleted",
        displayName: "Deleted User",
        avatar: "",
        location: ""
      };

  const formatted = {
    _id: comment._id,
    video: comment.video,
    parentComment: comment.parentComment || null,
    user: safeUser,
    text: isDeleted ? "[This comment has been deleted]" : comment.text,
    detectedLanguage: isDeleted ? "unknown" : comment.detectedLanguage || "unknown",
    likesCount: typeof comment.likesCount === "number" ? comment.likesCount : likesArr.length,
    dislikesCount:
      typeof comment.dislikesCount === "number" ? comment.dislikesCount : dislikesArr.length,
    repliesCount: typeof comment.repliesCount === "number" ? comment.repliesCount : 0,
    relevanceScore: typeof comment.relevanceScore === "number" ? comment.relevanceScore : 0,
    userReaction,
    hasReported: reportedSet ? reportedSet.has(comment._id.toString()) : false,
    isEdited: Boolean(comment.isEdited),
    editedAt: comment.editedAt || null,
    isDeleted,
    deletedAt: comment.deletedAt || null,
    version: comment.version || 1,
    moderationStatus: comment.moderationStatus || "active",
    createdAt: comment.createdAt,
    updatedAt: comment.updatedAt,
    replies: Array.isArray(comment.replies) ? comment.replies : []
  };

  if ((isOwner || isAdmin) && !isDeleted && Array.isArray(comment.editHistory)) {
    formatted.editHistory = comment.editHistory.map((h) => ({
      previousText: h.previousText,
      editedAt: h.editedAt
    }));
  }

  return formatted;
};

/**
 * @desc    Get all comments and nested replies for a video with sorting & pagination
 * @route   GET /api/comments/video/:videoId?sort=newest|oldest|most_liked|most_relevant&page=1&limit=30
 * @access  Public (optional JWT for userReaction & hasReported)
 */
const getVideoComments = async (req, res) => {
  const { videoId } = req.params;

  if (!mongoose.Types.ObjectId.isValid(videoId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid video ID format."
    });
  }

  const sortParam = String(req.query?.sort || "newest").toLowerCase();
  const parsedPage = Number.parseInt(String(req.query?.page || "1"), 10);
  const parsedLimit = Number.parseInt(String(req.query?.limit || "50"), 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(100, parsedLimit) : 50;

  let sortSpec = { createdAt: -1 };
  if (sortParam === "oldest") {
    sortSpec = { createdAt: 1 };
  } else if (sortParam === "most_liked") {
    sortSpec = { likesCount: -1, createdAt: -1 };
  } else if (sortParam === "most_relevant") {
    sortSpec = { relevanceScore: -1, likesCount: -1, createdAt: -1 };
  }

  try {
    const video = await Video.findById(videoId).select("_id");
    if (!video) {
      return res.status(404).json({
        success: false,
        message: "Video not found."
      });
    }

    const viewerId = req.user?._id || null;
    const viewerRole = req.user?.role || "user";

    // Top-level visibility filter: hide admin-hidden/removed comments unless viewer is admin
    const visibilityFilter =
      viewerRole === "admin"
        ? {}
        : { moderationStatus: { $nin: ["hidden", "removed"] } };

    const topLevelQuery = {
      video: videoId,
      parentComment: null,
      ...visibilityFilter
    };

    const [totalTopLevel, topLevelDocs, totalCommentsCount] = await Promise.all([
      Comment.countDocuments(topLevelQuery),
      Comment.find(topLevelQuery)
        .populate("user", "username displayName avatar location")
        .sort(sortSpec)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Comment.countDocuments({
        video: videoId,
        isDeleted: { $ne: true },
        ...visibilityFilter
      })
    ]);

    const parentIds = topLevelDocs.map((c) => c._id);
    const replyDocs =
      parentIds.length > 0
        ? await Comment.find({
            video: videoId,
            parentComment: { $in: parentIds },
            ...visibilityFilter
          })
            .populate("user", "username displayName avatar location")
            .sort({ createdAt: 1 })
            .lean()
        : [];

    // Fetch viewer's existing reports on these comments (to prevent duplicate report UI)
    const allIds = [...parentIds, ...replyDocs.map((r) => r._id)];
    const reportedSet = new Set();
    if (viewerId && allIds.length > 0) {
      const existingReports = await CommentReport.find({
        comment: { $in: allIds },
        reporter: viewerId
      })
        .select("comment")
        .lean();
      for (const rep of existingReports) {
        reportedSet.add(rep.comment.toString());
      }
    }

    const repliesByParent = new Map();
    for (const r of replyDocs) {
      const pid = r.parentComment.toString();
      if (!repliesByParent.has(pid)) repliesByParent.set(pid, []);
      repliesByParent.get(pid).push(formatCommentForViewer(r, viewerId, viewerRole, reportedSet));
    }

    const comments = topLevelDocs.map((c) => {
      const formatted = formatCommentForViewer(c, viewerId, viewerRole, reportedSet);
      formatted.replies = repliesByParent.get(c._id.toString()) || [];
      return formatted;
    });

    return res.status(200).json({
      success: true,
      sort: sortParam,
      page,
      limit,
      totalTopLevel,
      hasMore: page * limit < totalTopLevel,
      totalComments: totalCommentsCount,
      editWindowMinutes: moderationUtils.COMMENT_EDIT_WINDOW_MINUTES,
      deleteWindowMinutes: moderationUtils.COMMENT_DELETE_WINDOW_MINUTES,
      supportedLanguages: translationService.SUPPORTED_LANGUAGES,
      comments
    });
  } catch (error) {
    console.error("Get Video Comments Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while fetching comments."
    });
  }
};

/**
 * @desc    Add a comment or reply to a video
 * @route   POST /api/comments/video/:videoId
 * @access  Private (Requires JWT)
 */
const addComment = async (req, res) => {
  const { videoId } = req.params;
  const { text, parentCommentId, captchaToken } = req.body || {};
  const userId = req.user && req.user._id;
  const ip = getClientIp(req);

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required to post a comment."
    });
  }

  if (!mongoose.Types.ObjectId.isValid(videoId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid video ID format."
    });
  }

  if (!text || typeof text !== "string" || !text.trim()) {
    return res.status(400).json({
      success: false,
      code: "EMPTY_COMMENT",
      message: "Comment text cannot be empty."
    });
  }

  const trimmedText = text.trim();
  if (trimmedText.length > 1000) {
    return res.status(400).json({
      success: false,
      code: "COMMENT_TOO_LONG",
      message: "Comment text cannot exceed 1000 characters."
    });
  }

  // 1. Rate limiting & CAPTCHA challenge check
  const rateCheck = await moderationUtils.checkRateLimitAndCaptcha({
    userId: userId.toString(),
    ip,
    captchaToken
  });
  if (!rateCheck.ok) {
    return res.status(rateCheck.status).json({
      success: false,
      code: rateCheck.code,
      requiresCaptcha: Boolean(rateCheck.requiresCaptcha),
      message: rateCheck.message
    });
  }

  // 2. Anti-spam, profanity, character flood, emoji-only, and malicious URL check
  const safetyCheck = moderationUtils.checkSpamAndAbuse(trimmedText);
  if (!safetyCheck.ok) {
    await moderationUtils.recordSuspiciousAttempt({ userId: userId.toString(), ip });
    const suspCount = await moderationUtils.getSuspicionCount({
      userId: userId.toString(),
      ip
    });
    return res.status(400).json({
      success: false,
      code: safetyCheck.code,
      requiresCaptcha: suspCount >= moderationUtils.CAPTCHA_SUSPICION_THRESHOLD,
      message: safetyCheck.message
    });
  }

  try {
    const video = await Video.findById(videoId).select("_id");
    if (!video) {
      return res.status(404).json({
        success: false,
        message: "Video not found."
      });
    }

    // 3. Duplicate comment check (same user, same video, same normalized text within 10 mins)
    const tenMinsAgo = new Date(Date.now() - 10 * 60 * 1000);
    const duplicate = await Comment.findOne({
      video: videoId,
      user: userId,
      normalizedText: safetyCheck.normalized,
      isDeleted: { $ne: true },
      createdAt: { $gte: tenMinsAgo }
    }).select("_id");

    if (duplicate) {
      await moderationUtils.recordSuspiciousAttempt({ userId: userId.toString(), ip });
      const suspCount = await moderationUtils.getSuspicionCount({
        userId: userId.toString(),
        ip
      });
      return res.status(409).json({
        success: false,
        code: "DUPLICATE_COMMENT",
        requiresCaptcha: suspCount >= moderationUtils.CAPTCHA_SUSPICION_THRESHOLD,
        message: "Duplicate comment detected. You recently posted this exact comment."
      });
    }

    // 4. Validate parentCommentId if provided
    let validatedParentId = null;
    let parentCommentDoc = null;
    if (parentCommentId) {
      if (!mongoose.Types.ObjectId.isValid(parentCommentId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid parent comment ID format."
        });
      }

      parentCommentDoc = await Comment.findById(parentCommentId);
      if (!parentCommentDoc) {
        return res.status(404).json({
          success: false,
          message: "Parent comment not found."
        });
      }

      if (parentCommentDoc.video.toString() !== videoId) {
        return res.status(400).json({
          success: false,
          message: "Parent comment does not belong to this video."
        });
      }

      if (parentCommentDoc.isDeleted) {
        return res.status(400).json({
          success: false,
          message: "Cannot reply to a deleted comment."
        });
      }

      validatedParentId = parentCommentDoc.parentComment || parentCommentDoc._id;
    }

    // 5. Resolve @username mentions & detect language
    const mentionedUsernames = moderationUtils.extractMentions(trimmedText);
    const mentionedUsers =
      mentionedUsernames.length > 0
        ? await User.find({ username: { $in: mentionedUsernames } })
            .select("_id username")
            .lean()
        : [];
    const detectedLanguage = translationService.detectLanguage(trimmedText);
    const now = new Date();
    const initialRelevance = moderationUtils.computeRelevanceScore({
      likesCount: 0,
      dislikesCount: 0,
      repliesCount: 0,
      createdAt: now
    });

    const newComment = await Comment.create({
      user: userId,
      video: videoId,
      text: trimmedText,
      normalizedText: safetyCheck.normalized,
      parentComment: validatedParentId,
      mentions: mentionedUsers.map((u) => u._id),
      detectedLanguage,
      relevanceScore: initialRelevance
    });

    if (validatedParentId) {
      const updatedParent = await Comment.findByIdAndUpdate(
        validatedParentId,
        { $inc: { repliesCount: 1 } },
        { new: true }
      );
      if (updatedParent) {
        updatedParent.relevanceScore = moderationUtils.computeRelevanceScore(updatedParent);
        await updatedParent.save();
      }
    }

    await newComment.populate("user", "username displayName avatar location");

    // 6. Notifications (reply + @mentions, preventing self & duplicates)
    const excludeMentionIds = [];
    if (parentCommentDoc) {
      excludeMentionIds.push(parentCommentDoc.user);
      createCommentReplyNotification(newComment, parentCommentDoc, req.user).catch((err) => {
        console.warn("Comment reply notification failed:", err.message);
      });
    }
    if (mentionedUsers.length > 0) {
      createCommentMentionNotifications(
        newComment,
        mentionedUsers,
        req.user,
        excludeMentionIds
      ).catch((err) => {
        console.warn("Comment mention notification failed:", err.message);
      });
    }

    const formatted = formatCommentForViewer(
      newComment.toObject(),
      userId,
      req.user.role,
      null
    );

    return res.status(201).json({
      success: true,
      message: validatedParentId ? "Reply posted successfully." : "Comment posted successfully.",
      comment: formatted
    });
  } catch (error) {
    console.error("Add Comment Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while posting comment."
    });
  }
};

/**
 * @desc    Edit an existing comment (Owner only, within edit time limit, with optimistic concurrency)
 * @route   PUT /api/comments/:commentId
 * @access  Private (Requires JWT)
 */
const updateComment = async (req, res) => {
  const { commentId } = req.params;
  const { text, version, expectedVersion } = req.body || {};
  const userId = req.user && req.user._id;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required to edit a comment."
    });
  }

  if (!mongoose.Types.ObjectId.isValid(commentId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid comment ID format."
    });
  }

  if (!text || typeof text !== "string" || !text.trim()) {
    return res.status(400).json({
      success: false,
      message: "Comment text cannot be empty."
    });
  }

  const trimmedText = text.trim();
  if (trimmedText.length > 1000) {
    return res.status(400).json({
      success: false,
      message: "Comment text cannot exceed 1000 characters."
    });
  }

  const safetyCheck = moderationUtils.checkSpamAndAbuse(trimmedText);
  if (!safetyCheck.ok) {
    return res.status(400).json({
      success: false,
      code: safetyCheck.code,
      message: safetyCheck.message
    });
  }

  try {
    const comment = await Comment.findById(commentId);
    if (!comment) {
      return res.status(404).json({
        success: false,
        message: "Comment not found."
      });
    }

    if (comment.isDeleted) {
      return res.status(400).json({
        success: false,
        message: "Deleted comments cannot be edited."
      });
    }

    if (comment.user.toString() !== userId.toString()) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to edit this comment."
      });
    }

    // Enforce backend edit time limit
    const elapsedMs = Date.now() - new Date(comment.createdAt).getTime();
    const maxEditMs = moderationUtils.COMMENT_EDIT_WINDOW_MINUTES * 60 * 1000;
    if (elapsedMs > maxEditMs) {
      return res.status(403).json({
        success: false,
        code: "EDIT_WINDOW_EXPIRED",
        message: `Comments can only be edited within ${moderationUtils.COMMENT_EDIT_WINDOW_MINUTES} minutes of posting.`
      });
    }

    // Optimistic concurrency control
    const clientVersion =
      expectedVersion !== undefined ? expectedVersion : version;
    const currentVersion = comment.version || 1;
    if (clientVersion !== undefined && Number(clientVersion) !== currentVersion) {
      return res.status(409).json({
        success: false,
        code: "VERSION_CONFLICT",
        currentVersion,
        message:
          "This comment was modified elsewhere. Please refresh and try your edit again."
      });
    }

    const detectedLanguage = translationService.detectLanguage(trimmedText);
    const mentionedUsernames = moderationUtils.extractMentions(trimmedText);
    const mentionedUsers =
      mentionedUsernames.length > 0
        ? await User.find({ username: { $in: mentionedUsernames } })
            .select("_id username")
            .lean()
        : [];

    const now = new Date();
    const updateFilter = {
      _id: commentId,
      user: userId,
      isDeleted: { $ne: true },
      ...(currentVersion === 1
        ? { $or: [{ version: 1 }, { version: { $exists: false } }] }
        : { version: currentVersion })
    };

    const updated = await Comment.findOneAndUpdate(
      updateFilter,
      {
        $set: {
          text: trimmedText,
          normalizedText: safetyCheck.normalized,
          detectedLanguage,
          mentions: mentionedUsers.map((u) => u._id),
          isEdited: true,
          editedAt: now,
          translations: {}
        },
        $push: {
          editHistory: {
            previousText: comment.text,
            editedBy: userId,
            editedAt: now
          }
        },
        $inc: { version: 1 }
      },
      { new: true }
    ).populate("user", "username displayName avatar location");

    if (!updated) {
      return res.status(409).json({
        success: false,
        code: "VERSION_CONFLICT",
        message:
          "Concurrent edit conflict detected. Please reload the comment and try again."
      });
    }

    const formatted = formatCommentForViewer(
      updated.toObject(),
      userId,
      req.user.role,
      null
    );

    return res.status(200).json({
      success: true,
      message: "Comment updated successfully.",
      comment: formatted
    });
  } catch (error) {
    console.error("Update Comment Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while updating comment."
    });
  }
};

/**
 * @desc    Delete a comment (Owner only, within delete time limit; tombstones parent if replies exist)
 * @route   DELETE /api/comments/:commentId
 * @access  Private (Requires JWT)
 */
const deleteComment = async (req, res) => {
  const { commentId } = req.params;
  const userId = req.user && req.user._id;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required to delete a comment."
    });
  }

  if (!mongoose.Types.ObjectId.isValid(commentId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid comment ID format."
    });
  }

  try {
    const comment = await Comment.findById(commentId);
    if (!comment) {
      return res.status(404).json({
        success: false,
        message: "Comment not found."
      });
    }

    if (comment.user.toString() !== userId.toString()) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to delete this comment."
      });
    }

    // Enforce backend delete time limit
    const elapsedMs = Date.now() - new Date(comment.createdAt).getTime();
    const maxDeleteMs = moderationUtils.COMMENT_DELETE_WINDOW_MINUTES * 60 * 1000;
    if (elapsedMs > maxDeleteMs) {
      return res.status(403).json({
        success: false,
        code: "DELETE_WINDOW_EXPIRED",
        message: `Comments can only be deleted within ${moderationUtils.COMMENT_DELETE_WINDOW_MINUTES} minutes of posting.`
      });
    }

    // If top-level comment has existing replies, tombstone instead of destroying replies
    const activeRepliesCount = !comment.parentComment
      ? await Comment.countDocuments({
          parentComment: comment._id,
          isDeleted: { $ne: true }
        })
      : 0;

    if (activeRepliesCount > 0) {
      const tombstoned = await Comment.findByIdAndUpdate(
        commentId,
        {
          $set: {
            isDeleted: true,
            deletedAt: new Date(),
            deletedBy: userId,
            text: "[This comment has been deleted]",
            normalizedText: ""
          }
        },
        { new: true }
      ).lean();

      return res.status(200).json({
        success: true,
        tombstoned: true,
        comment: formatCommentForViewer(tombstoned, userId, req.user.role, null),
        message: "Comment deleted. Existing replies have been preserved."
      });
    }

    // Otherwise hard-delete the comment (and update parent's repliesCount if it was a reply)
    if (comment.parentComment) {
      const parent = await Comment.findByIdAndUpdate(
        comment.parentComment,
        { $inc: { repliesCount: -1 } },
        { new: true }
      );
      if (parent) {
        if (parent.repliesCount < 0) parent.repliesCount = 0;
        parent.relevanceScore = moderationUtils.computeRelevanceScore(parent);
        await parent.save();
      }
    }

    await Comment.findByIdAndDelete(commentId);

    return res.status(200).json({
      success: true,
      tombstoned: false,
      message: "Comment deleted successfully."
    });
  } catch (error) {
    console.error("Delete Comment Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while deleting comment."
    });
  }
};

/**
 * @desc    Toggle or change like/dislike reaction on a comment atomically
 * @route   POST /api/comments/:commentId/react
 * @access  Private (Requires JWT)
 */
const reactToComment = async (req, res) => {
  const { commentId } = req.params;
  const { reaction } = req.body || {};
  const userId = req.user && req.user._id;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required to react to a comment."
    });
  }

  if (!mongoose.Types.ObjectId.isValid(commentId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid comment ID format."
    });
  }

  if (!["like", "dislike", "none"].includes(reaction)) {
    return res.status(400).json({
      success: false,
      message: "Reaction must be 'like', 'dislike', or 'none'."
    });
  }

  try {
    const comment = await Comment.findById(commentId);
    if (!comment || comment.isDeleted) {
      return res.status(404).json({
        success: false,
        message: "Comment not found or has been deleted."
      });
    }

    // Atomic update prevents duplicate user reactions
    let updateOp;
    if (reaction === "like") {
      updateOp = {
        $addToSet: { likes: userId },
        $pull: { dislikes: userId }
      };
    } else if (reaction === "dislike") {
      updateOp = {
        $addToSet: { dislikes: userId },
        $pull: { likes: userId }
      };
    } else {
      updateOp = {
        $pull: { likes: userId, dislikes: userId }
      };
    }

    const updated = await Comment.findByIdAndUpdate(commentId, updateOp, { new: true });
    updated.likesCount = updated.likes.length;
    updated.dislikesCount = updated.dislikes.length;
    updated.relevanceScore = moderationUtils.computeRelevanceScore(updated);
    await updated.save();

    return res.status(200).json({
      success: true,
      likesCount: updated.likesCount,
      dislikesCount: updated.dislikesCount,
      relevanceScore: updated.relevanceScore,
      userReaction: reaction === "none" ? null : reaction
    });
  } catch (error) {
    console.error("React Comment Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while updating reaction."
    });
  }
};

/**
 * @desc    Translate a comment into the target language with caching & graceful error handling
 * @route   POST /api/comments/:commentId/translate
 * @access  Public
 */
const translateComment = async (req, res) => {
  const { commentId } = req.params;
  const targetLang = String(req.body?.targetLang || "en").trim().toLowerCase();

  if (!mongoose.Types.ObjectId.isValid(commentId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid comment ID format."
    });
  }

  if (!translationService.SUPPORTED_LANGUAGE_CODES.has(targetLang)) {
    return res.status(400).json({
      success: false,
      code: "UNSUPPORTED_LANGUAGE",
      message: `Language '${targetLang}' is not supported.`
    });
  }

  try {
    const comment = await Comment.findById(commentId);
    if (!comment || comment.isDeleted) {
      return res.status(404).json({
        success: false,
        message: "Comment not found or has been deleted."
      });
    }

    const sourceLanguage =
      comment.detectedLanguage && comment.detectedLanguage !== "unknown"
        ? comment.detectedLanguage
        : translationService.detectLanguage(comment.text);

    // Return cached translation if available
    const cached = comment.translations?.get?.(targetLang);
    if (cached && cached.text) {
      return res.status(200).json({
        success: true,
        cached: true,
        sourceLanguage,
        targetLanguage: targetLang,
        translatedText: cached.text,
        provider: cached.provider || "cache"
      });
    }

    if (sourceLanguage === targetLang) {
      return res.status(200).json({
        success: true,
        cached: true,
        sourceLanguage,
        targetLanguage: targetLang,
        translatedText: comment.text,
        provider: "identity"
      });
    }

    const result = await translationService.translateWithProvider({
      text: comment.text,
      sourceLang: sourceLanguage,
      targetLang
    });

    if (!result.success) {
      return res.status(result.status || 503).json({
        success: false,
        code: result.code || "TRANSLATION_FAILED",
        message: result.message
      });
    }

    // Cache translation safely on the comment
    if (!comment.translations) comment.translations = new Map();
    comment.translations.set(targetLang, {
      text: result.translatedText,
      provider: result.provider,
      translatedAt: new Date()
    });
    await comment.save();

    return res.status(200).json({
      success: true,
      cached: false,
      sourceLanguage,
      targetLanguage: targetLang,
      translatedText: result.translatedText,
      provider: result.provider
    });
  } catch (error) {
    console.error("Translate Comment Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while translating comment."
    });
  }
};

/**
 * @desc    Report a comment for administrator review (prevents duplicate reports)
 * @route   POST /api/comments/:commentId/report
 * @access  Private (Requires JWT)
 */
const reportComment = async (req, res) => {
  const { commentId } = req.params;
  const { reason, details } = req.body || {};
  const userId = req.user && req.user._id;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required to report a comment."
    });
  }

  if (!mongoose.Types.ObjectId.isValid(commentId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid comment ID format."
    });
  }

  if (!CommentReport.REPORT_REASONS.includes(reason)) {
    return res.status(400).json({
      success: false,
      message: `Invalid report reason. Allowed reasons: ${CommentReport.REPORT_REASONS.join(", ")}.`
    });
  }

  const trimmedDetails = typeof details === "string" ? details.trim().slice(0, 500) : "";

  try {
    const comment = await Comment.findById(commentId);
    if (!comment || comment.isDeleted) {
      return res.status(404).json({
        success: false,
        message: "Comment not found or has been deleted."
      });
    }

    if (comment.user.toString() === userId.toString()) {
      return res.status(400).json({
        success: false,
        message: "You cannot report your own comment."
      });
    }

    await CommentReport.create({
      comment: comment._id,
      video: comment.video,
      reporter: userId,
      reason,
      details: trimmedDetails,
      status: "pending"
    });

    // Flag for administrator review without auto-deleting
    await Comment.findByIdAndUpdate(comment._id, {
      $inc: { reportCount: 1 },
      ...(comment.moderationStatus === "active" ? { $set: { moderationStatus: "flagged" } } : {})
    });

    return res.status(201).json({
      success: true,
      message: "Comment reported for administrator review."
    });
  } catch (error) {
    if (error && error.code === 11000) {
      return res.status(409).json({
        success: false,
        code: "DUPLICATE_REPORT",
        message: "You have already reported this comment."
      });
    }
    console.error("Report Comment Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while submitting report."
    });
  }
};

module.exports = {
  getVideoComments,
  addComment,
  updateComment,
  deleteComment,
  reactToComment,
  translateComment,
  reportComment
};
