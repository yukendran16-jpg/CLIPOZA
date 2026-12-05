const mongoose = require("mongoose");
const Playlist = require("../models/Playlist");
const Video = require("../models/Video");

/**
 * Helper: Safely get or create the default "Watch Later" system playlist for a user
 * Avoids duplicates under concurrent invocations.
 */
const getOrCreateWatchLater = async (userId) => {
  let watchLater = await Playlist.findOne({
    owner: userId,
    $or: [{ isSystem: true }, { name: "Watch Later" }]
  });

  if (!watchLater) {
    try {
      watchLater = await Playlist.create({
        owner: userId,
        name: "Watch Later",
        description: "Your saved videos to watch later",
        isPrivate: true,
        isSystem: true,
        videos: []
      });
    } catch (err) {
      // Handle potential race condition
      watchLater = await Playlist.findOne({
        owner: userId,
        $or: [{ isSystem: true }, { name: "Watch Later" }]
      });
      if (!watchLater) throw err;
    }
  } else if (!watchLater.isSystem || !watchLater.isPrivate) {
    // Ensure system flags are consistently set
    watchLater.isSystem = true;
    watchLater.isPrivate = true;
    await watchLater.save();
  }

  return watchLater;
};

/**
 * @desc    Create a new playlist
 * @route   POST /api/playlists
 * @access  Private (JWT Required)
 */
const createPlaylist = async (req, res) => {
  try {
    const userId = req.user && req.user._id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required to create a playlist."
      });
    }

    const { name, description = "", isPrivate, privacy } = req.body || {};

    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Playlist name is required."
      });
    }

    const trimmedName = name.trim();
    if (trimmedName.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Playlist name cannot exceed 100 characters."
      });
    }

    if (trimmedName.toLowerCase() === "watch later") {
      return res.status(400).json({
        success: false,
        message: "'Watch Later' is a reserved system playlist name."
      });
    }

    const trimmedDescription = typeof description === "string" ? description.trim() : "";
    if (trimmedDescription.length > 500) {
      return res.status(400).json({
        success: false,
        message: "Playlist description cannot exceed 500 characters."
      });
    }

    const privateFlag = isPrivate === true || privacy === "private";

    const playlist = await Playlist.create({
      owner: userId,
      name: trimmedName,
      description: trimmedDescription,
      isPrivate: privateFlag,
      isSystem: false,
      videos: []
    });

    return res.status(201).json({
      success: true,
      message: "Playlist created successfully.",
      playlist
    });
  } catch (error) {
    console.error("Create Playlist Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while creating playlist."
    });
  }
};

/**
 * @desc    Get all playlists for the authenticated user (including Watch Later)
 * @route   GET /api/playlists
 * @access  Private (JWT Required)
 */
const getMyPlaylists = async (req, res) => {
  try {
    const userId = req.user && req.user._id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required to retrieve playlists."
      });
    }

    // Ensure user has their default Watch Later playlist initialized
    await getOrCreateWatchLater(userId);

    const playlists = await Playlist.find({ owner: userId })
      .sort({ isSystem: -1, createdAt: -1 })
      .populate({
        path: "videos",
        select: "title thumbnailUrl duration views videoType createdAt owner",
        populate: {
          path: "owner",
          select: "username avatar"
        }
      });

    // Clean up any null video entries in each playlist
    const sanitizedPlaylists = playlists.map((p) => {
      const doc = p.toObject();
      doc.videos = (doc.videos || []).filter((v) => v !== null && v !== undefined);
      doc.videoCount = doc.videos.length;
      return doc;
    });

    return res.status(200).json({
      success: true,
      count: sanitizedPlaylists.length,
      playlists: sanitizedPlaylists
    });
  } catch (error) {
    console.error("Get My Playlists Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while retrieving playlists."
    });
  }
};

/**
 * @desc    Get details and populated videos for a playlist (or 'watch-later')
 * @route   GET /api/playlists/:id
 * @access  Private / Public (Requires ownership if playlist is private)
 */
const getPlaylistById = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user && req.user._id ? req.user._id.toString() : null;

    let playlist;

    if (id === "watch-later") {
      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Authentication required to access Watch Later."
        });
      }
      playlist = await getOrCreateWatchLater(req.user._id);
    } else {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid playlist ID format."
        });
      }
      playlist = await Playlist.findById(id);
    }

    if (!playlist) {
      return res.status(404).json({
        success: false,
        message: "Playlist not found."
      });
    }

    // Check privacy authorization
    if (playlist.isPrivate) {
      if (!userId || playlist.owner.toString() !== userId) {
        return res.status(403).json({
          success: false,
          message: "This playlist is private."
        });
      }
    }

    // Populate owner and video references
    await playlist.populate({
      path: "owner",
      select: "username avatar subscribersCount"
    });

    await playlist.populate({
      path: "videos",
      select: "title description videoUrl thumbnailUrl duration views videoType createdAt owner category",
      populate: {
        path: "owner",
        select: "username avatar subscribersCount"
      }
    });

    const doc = playlist.toObject();
    // Filter out deleted/null videos
    doc.videos = (doc.videos || []).filter((v) => v !== null && v !== undefined);
    doc.videoCount = doc.videos.length;

    return res.status(200).json({
      success: true,
      playlist: doc
    });
  } catch (error) {
    console.error("Get Playlist By ID Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while retrieving playlist."
    });
  }
};

/**
 * @desc    Get the authenticated user's Watch Later playlist
 * @route   GET /api/playlists/watch-later
 * @access  Private (JWT Required)
 */
const getWatchLaterPlaylist = async (req, res) => {
  req.params.id = "watch-later";
  return getPlaylistById(req, res);
};

/**
 * @desc    Add a video to a playlist (or 'watch-later')
 * @route   POST /api/playlists/:id/videos/:videoId
 * @access  Private (Owner Only)
 */
const addVideoToPlaylist = async (req, res) => {
  try {
    const userId = req.user && req.user._id ? req.user._id.toString() : null;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required."
      });
    }

    const { id, videoId } = req.params;

    // 1. Validate video ID
    if (!mongoose.Types.ObjectId.isValid(videoId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid video ID format."
      });
    }

    // 2. Verify target video exists in database
    const video = await Video.findById(videoId).select("_id title");
    if (!video) {
      return res.status(404).json({
        success: false,
        message: "Video not found."
      });
    }

    // 3. Locate target playlist
    let playlist;
    if (id === "watch-later") {
      playlist = await getOrCreateWatchLater(req.user._id);
    } else {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid playlist ID format."
        });
      }
      playlist = await Playlist.findById(id);
    }

    if (!playlist) {
      return res.status(404).json({
        success: false,
        message: "Playlist not found."
      });
    }

    // 4. Verify ownership
    if (playlist.owner.toString() !== userId) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to modify this playlist."
      });
    }

    // 5. Prevent duplicate videos in playlist
    const isDuplicate = playlist.videos.some(
      (v) => (v._id ? v._id.toString() : v.toString()) === videoId
    );

    if (isDuplicate) {
      return res.status(400).json({
        success: false,
        message: "Video is already in this playlist."
      });
    }

    playlist.videos.push(videoId);
    await playlist.save();

    return res.status(200).json({
      success: true,
      message: "Video added to playlist successfully.",
      playlist: {
        _id: playlist._id,
        name: playlist.name,
        videoCount: playlist.videos.length
      }
    });
  } catch (error) {
    console.error("Add Video To Playlist Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while adding video to playlist."
    });
  }
};

/**
 * @desc    Remove a video from a playlist (or 'watch-later')
 * @route   DELETE /api/playlists/:id/videos/:videoId
 * @access  Private (Owner Only)
 */
const removeVideoFromPlaylist = async (req, res) => {
  try {
    const userId = req.user && req.user._id ? req.user._id.toString() : null;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required."
      });
    }

    const { id, videoId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(videoId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid video ID format."
      });
    }

    let playlist;
    if (id === "watch-later") {
      playlist = await getOrCreateWatchLater(req.user._id);
    } else {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid playlist ID format."
        });
      }
      playlist = await Playlist.findById(id);
    }

    if (!playlist) {
      return res.status(404).json({
        success: false,
        message: "Playlist not found."
      });
    }

    // Verify ownership
    if (playlist.owner.toString() !== userId) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to modify this playlist."
      });
    }

    const initialLength = playlist.videos.length;
    playlist.videos = playlist.videos.filter(
      (v) => (v._id ? v._id.toString() : v.toString()) !== videoId
    );

    if (playlist.videos.length === initialLength) {
      return res.status(404).json({
        success: false,
        message: "Video not found in this playlist."
      });
    }

    await playlist.save();

    return res.status(200).json({
      success: true,
      message: "Video removed from playlist successfully.",
      playlist: {
        _id: playlist._id,
        name: playlist.name,
        videoCount: playlist.videos.length
      }
    });
  } catch (error) {
    console.error("Remove Video From Playlist Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while removing video from playlist."
    });
  }
};

/**
 * @desc    Delete a playlist (disallows deleting the system Watch Later playlist)
 * @route   DELETE /api/playlists/:id
 * @access  Private (Owner Only)
 */
const deletePlaylist = async (req, res) => {
  try {
    const userId = req.user && req.user._id ? req.user._id.toString() : null;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required."
      });
    }

    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid playlist ID format."
      });
    }

    const playlist = await Playlist.findById(id);
    if (!playlist) {
      return res.status(404).json({
        success: false,
        message: "Playlist not found."
      });
    }

    // Verify ownership
    if (playlist.owner.toString() !== userId) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to delete this playlist."
      });
    }

    // Disallow deleting system Watch Later playlist
    if (playlist.isSystem || playlist.name === "Watch Later") {
      return res.status(403).json({
        success: false,
        message: "Cannot delete the default Watch Later playlist."
      });
    }

    await Playlist.findByIdAndDelete(id);

    return res.status(200).json({
      success: true,
      message: "Playlist deleted successfully."
    });
  } catch (error) {
    console.error("Delete Playlist Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while deleting playlist."
    });
  }
};

module.exports = {
  getOrCreateWatchLater,
  createPlaylist,
  getMyPlaylists,
  getPlaylistById,
  getWatchLaterPlaylist,
  addVideoToPlaylist,
  removeVideoFromPlaylist,
  deletePlaylist
};

