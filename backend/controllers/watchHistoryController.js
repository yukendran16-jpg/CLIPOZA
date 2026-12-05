const mongoose = require("mongoose");
const WatchHistory = require("../models/WatchHistory");
const Video = require("../models/Video");

/**
 * @desc    Record or update a video in the authenticated user's watch history
 * @route   POST /api/history/:videoId
 * @access  Private (Requires JWT)
 */
const addToWatchHistory = async (req, res) => {
  try {
    const { videoId } = req.params;
    const userId = req.user && req.user._id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required to record watch history."
      });
    }

    if (!mongoose.Types.ObjectId.isValid(videoId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid video ID format."
      });
    }

    // Verify video exists
    const video = await Video.findById(videoId).select("_id");
    if (!video) {
      return res.status(404).json({
        success: false,
        message: "Video not found."
      });
    }

    // Update timestamp if record exists, otherwise create new record (no duplicates)
    const existing = await WatchHistory.findOne({
      user: userId,
      video: videoId
    });

    if (existing) {
      existing.watchedAt = new Date();
      await existing.save();
    } else {
      await WatchHistory.create({
        user: userId,
        video: videoId,
        watchedAt: new Date()
      });
    }

    return res.status(200).json({
      success: true,
      message: "Video recorded in watch history."
    });
  } catch (error) {
    console.error("Add to Watch History Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while recording watch history."
    });
  }
};

/**
 * @desc    Get all watch history for the authenticated user, newest first
 * @route   GET /api/history
 * @access  Private (Requires JWT)
 */
const getWatchHistory = async (req, res) => {
  try {
    const userId = req.user && req.user._id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required to view watch history."
      });
    }

    const history = await WatchHistory.find({ user: userId })
      .sort({ watchedAt: -1 })
      .populate({
        path: "video",
        select: "title description videoUrl thumbnailUrl duration views videoType createdAt owner category",
        populate: {
          path: "owner",
          select: "username avatar subscribersCount"
        }
      });

    // Filter out entries where referenced video was deleted
    const validHistory = history.filter((item) => item.video !== null);

    return res.status(200).json({
      success: true,
      count: validHistory.length,
      history: validHistory
    });
  } catch (error) {
    console.error("Get Watch History Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while fetching watch history."
    });
  }
};

/**
 * @desc    Remove a specific video from the authenticated user's watch history
 * @route   DELETE /api/history/:videoId
 * @access  Private (Requires JWT)
 */
const removeFromWatchHistory = async (req, res) => {
  try {
    const { videoId } = req.params;
    const userId = req.user && req.user._id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required to modify watch history."
      });
    }

    if (!mongoose.Types.ObjectId.isValid(videoId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid ID format."
      });
    }

    // Match either the video ID or the watch history document ID
    const deleted = await WatchHistory.findOneAndDelete({
      user: userId,
      $or: [{ video: videoId }, { _id: videoId }]
    });

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Video not found in watch history."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Video removed from watch history."
    });
  } catch (error) {
    console.error("Remove from Watch History Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while removing video from watch history."
    });
  }
};

/**
 * @desc    Clear all watch history for the authenticated user
 * @route   DELETE /api/history
 * @access  Private (Requires JWT)
 */
const clearWatchHistory = async (req, res) => {
  try {
    const userId = req.user && req.user._id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required to clear watch history."
      });
    }

    const result = await WatchHistory.deleteMany({ user: userId });

    return res.status(200).json({
      success: true,
      deletedCount: result.deletedCount,
      message: "Watch history cleared successfully."
    });
  } catch (error) {
    console.error("Clear Watch History Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while clearing watch history."
    });
  }
};

module.exports = {
  addToWatchHistory,
  getWatchHistory,
  removeFromWatchHistory,
  clearWatchHistory
};

