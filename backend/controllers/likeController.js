const mongoose = require("mongoose");
const Like = require("../models/Like");
const Video = require("../models/Video");

/**
 * @desc    Toggle like / unlike for a video
 * @route   POST /api/likes/video/:videoId
 * @access  Private (Requires JWT)
 */
const toggleVideoLike = async (req, res) => {
  const { videoId } = req.params;
  const userId = req.user && req.user._id;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required to like this video."
    });
  }

  // 1. Validate videoId format
  if (!mongoose.Types.ObjectId.isValid(videoId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid video ID format."
    });
  }

  try {
    // 2. Verify video exists
    const video = await Video.findById(videoId);
    if (!video) {
      return res.status(404).json({
        success: false,
        message: "Video not found."
      });
    }

    // 3. Check if user already liked the video
    const existingLike = await Like.findOne({ user: userId, video: videoId });

    if (existingLike) {
      // User has already liked -> Remove like (Unlike)
      await Like.findByIdAndDelete(existingLike._id);

      const likeCount = await Like.countDocuments({ video: videoId });

      return res.status(200).json({
        success: true,
        isLiked: false,
        likeCount,
        message: "Video unliked successfully."
      });
    }

    // User has not liked yet -> Add like
    try {
      await Like.create({ user: userId, video: videoId });
    } catch (createErr) {
      // Safely handle duplicate key error (code 11000) in concurrent requests
      if (createErr.code !== 11000) {
        throw createErr;
      }
    }

    const likeCount = await Like.countDocuments({ video: videoId });

    return res.status(200).json({
      success: true,
      isLiked: true,
      likeCount,
      message: "Video liked successfully."
    });
  } catch (error) {
    console.error("Toggle Video Like Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while toggling like."
    });
  }
};

/**
 * @desc    Get video like count and whether authenticated user liked it
 * @route   GET /api/likes/video/:videoId
 * @access  Public (Optional JWT)
 */
const getVideoLikeStatus = async (req, res) => {
  const { videoId } = req.params;
  const userId = req.user && req.user._id;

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

    // 3. Count total likes for this video
    const likeCount = await Like.countDocuments({ video: videoId });

    // 4. Check if requesting user has liked the video
    let isLiked = false;
    if (userId) {
      const existingLike = await Like.findOne({ user: userId, video: videoId });
      isLiked = Boolean(existingLike);
    }

    return res.status(200).json({
      success: true,
      likeCount,
      isLiked
    });
  } catch (error) {
    console.error("Get Video Like Status Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while retrieving like status."
    });
  }
};

/**
 * @desc    Get all videos liked by the authenticated user, newest liked first
 * @route   GET /api/likes/my
 * @access  Private (Requires JWT)
 */
const getMyLikedVideos = async (req, res) => {
  try {
    const userId = req.user && req.user._id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required to view liked videos."
      });
    }

    const likes = await Like.find({ user: userId })
      .sort({ createdAt: -1 })
      .populate({
        path: "video",
        select: "title description videoUrl thumbnailUrl duration views videoType createdAt owner category",
        populate: {
          path: "owner",
          select: "username avatar subscribersCount"
        }
      });

    // Safely filter out records where the referenced video may have been deleted
    const validLikes = likes.filter((item) => item.video !== null);

    return res.status(200).json({
      success: true,
      count: validLikes.length,
      likes: validLikes
    });
  } catch (error) {
    console.error("Get My Liked Videos Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while fetching liked videos."
    });
  }
};

module.exports = {
  toggleVideoLike,
  getVideoLikeStatus,
  getMyLikedVideos
};

