const mongoose = require("mongoose");
const Comment = require("../models/Comment");
const Video = require("../models/Video");
const { createCommentReplyNotification } = require("./notificationController");

/**
 * @desc    Get all comments and nested replies for a video
 * @route   GET /api/comments/video/:videoId
 * @access  Public
 */
const getVideoComments = async (req, res) => {
  const { videoId } = req.params;

  // 1. Validate videoId format
  if (!mongoose.Types.ObjectId.isValid(videoId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid video ID format."
    });
  }

  try {
    // 2. Verify video exists
    const video = await Video.findById(videoId).select("_id");
    if (!video) {
      return res.status(404).json({
        success: false,
        message: "Video not found."
      });
    }

    // 3. Fetch all comments for this video sorted by createdAt
    const allComments = await Comment.find({ video: videoId })
      .populate("user", "username displayName avatar")
      .sort({ createdAt: -1 })
      .lean();

    // 4. Group comments into top-level comments and nested replies
    const commentMap = new Map();
    const topLevelComments = [];

    // Initialize map
    for (const comment of allComments) {
      comment.replies = [];
      commentMap.set(comment._id.toString(), comment);
    }

    // Structure hierarchy: oldest replies first for natural conversation flow
    for (const comment of allComments) {
      if (comment.parentComment) {
        const parentId = comment.parentComment.toString();
        const parent = commentMap.get(parentId);
        if (parent) {
          // Insert reply in chronological order
          parent.replies.unshift(comment);
        } else {
          // If parent was deleted or not found, treat as top-level fallback
          topLevelComments.push(comment);
        }
      } else {
        topLevelComments.push(comment);
      }
    }

    return res.status(200).json({
      success: true,
      totalComments: allComments.length,
      comments: topLevelComments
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
  const { text, parentCommentId } = req.body || {};
  const userId = req.user && req.user._id;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required to post a comment."
    });
  }

  // 1. Validate videoId format
  if (!mongoose.Types.ObjectId.isValid(videoId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid video ID format."
    });
  }

  // 2. Validate comment text
  if (!text || !text.trim()) {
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

  try {
    // 3. Verify video exists
    const video = await Video.findById(videoId).select("_id");
    if (!video) {
      return res.status(404).json({
        success: false,
        message: "Video not found."
      });
    }

    // 4. Validate parentCommentId if provided (reply operation)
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

      // If the parent comment is itself a reply, attach to root parent to avoid deep nesting
      validatedParentId = parentCommentDoc.parentComment || parentCommentDoc._id;
    }

    // 5. Create new comment in database
    const newComment = await Comment.create({
      user: userId,
      video: videoId,
      text: trimmedText,
      parentComment: validatedParentId
    });

    // Populate user profile details for immediate frontend rendering
    await newComment.populate("user", "username displayName avatar");

    // 6. If this is a reply, notify original comment author asynchronously
    if (parentCommentDoc) {
      createCommentReplyNotification(newComment, parentCommentDoc, req.user).catch((err) => {
        console.warn("Comment reply notification failed:", err.message);
      });
    }

    const responseComment = newComment.toObject();
    responseComment.replies = [];

    return res.status(201).json({
      success: true,
      message: validatedParentId ? "Reply posted successfully." : "Comment posted successfully.",
      comment: responseComment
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
 * @desc    Edit an existing comment (Owner only)
 * @route   PUT /api/comments/:commentId
 * @access  Private (Requires JWT)
 */
const updateComment = async (req, res) => {
  const { commentId } = req.params;
  const { text } = req.body || {};
  const userId = req.user && req.user._id;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required to edit a comment."
    });
  }

  // 1. Validate commentId format
  if (!mongoose.Types.ObjectId.isValid(commentId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid comment ID format."
    });
  }

  // 2. Validate text
  if (!text || !text.trim()) {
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

  try {
    // 3. Find comment
    const comment = await Comment.findById(commentId);
    if (!comment) {
      return res.status(404).json({
        success: false,
        message: "Comment not found."
      });
    }

    // 4. Verify ownership
    if (comment.user.toString() !== userId.toString()) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to edit this comment."
      });
    }

    // 5. Update and save
    comment.text = trimmedText;
    await comment.save();

    await comment.populate("user", "username displayName avatar");

    return res.status(200).json({
      success: true,
      message: "Comment updated successfully.",
      comment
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
 * @desc    Delete a comment and its replies (Owner only)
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

  // 1. Validate commentId format
  if (!mongoose.Types.ObjectId.isValid(commentId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid comment ID format."
    });
  }

  try {
    // 2. Find comment
    const comment = await Comment.findById(commentId);
    if (!comment) {
      return res.status(404).json({
        success: false,
        message: "Comment not found."
      });
    }

    // 3. Verify ownership
    if (comment.user.toString() !== userId.toString()) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to delete this comment."
      });
    }

    // 4. Cascade delete: if this is a parent comment, delete its replies too
    await Comment.deleteMany({ parentComment: comment._id });

    // 5. Delete the comment itself
    await Comment.findByIdAndDelete(commentId);

    return res.status(200).json({
      success: true,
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

module.exports = {
  getVideoComments,
  addComment,
  updateComment,
  deleteComment
};

