const mongoose = require("mongoose");
const Video = require("../models/Video");
const User = require("../models/User");
const Like = require("../models/Like");
const Comment = require("../models/Comment");
const ViewEvent = require("../models/ViewEvent");
const WatchTimeUsage = require("../models/WatchTimeUsage");
const {
  uploadToCloudinary,
  deleteFromCloudinary,
  deleteLocalFile
} = require("../utils/cloudinaryUploader");
const { validateThumbnailFile } = require("../utils/imageValidator");
const { createVideoUploadNotifications } = require("./notificationController");
const { getPlanConfig, hasPlanAccess } = require("../utils/subscriptionConfig");
const { resolveEffectivePlan, getUtcDayKey } = require("../utils/downloadQuotaService");
const { processExpiredSubscriptionForUser } = require("../utils/subscriptionExpiryService");

const resolveViewerEntitlements = async (reqUser) => {
  const now = new Date();
  const dayKey = getUtcDayKey(now);
  if (!reqUser || !reqUser._id) {
    const freeCfg = getPlanConfig("free");
    return {
      userId: null,
      role: "guest",
      effectivePlan: "free",
      planCfg: freeCfg,
      watchedSeconds: 0,
      dayKey
    };
  }

  await processExpiredSubscriptionForUser(reqUser._id, now);
  const freshUser = await User.findById(reqUser._id)
    .select("role subscriptionPlan subscriptionStatus subscriptionExpiresAt")
    .lean();
  const effective = resolveEffectivePlan(freshUser || reqUser, now);
  const planCfg = getPlanConfig(effective.effectivePlan);
  const watchUsage = await WatchTimeUsage.findOne({ user: reqUser._id, dayKey }).lean();

  return {
    userId: String(reqUser._id),
    role: freshUser?.role || reqUser.role || "user",
    effectivePlan: effective.effectivePlan,
    planCfg,
    watchedSeconds: watchUsage?.secondsWatched || 0,
    dayKey
  };
};

const evaluateVideoAccess = ({ videoDoc, viewerCtx }) => {
  const requiredPlan = ["free", "bronze", "silver", "gold"].includes(videoDoc?.requiredPlan)
    ? videoDoc.requiredPlan
    : "free";
  const ownerId =
    videoDoc?.owner && videoDoc.owner._id
      ? String(videoDoc.owner._id)
      : videoDoc?.owner
      ? String(videoDoc.owner)
      : null;

  const isOwnerOrAdmin =
    Boolean(viewerCtx.userId && ownerId && viewerCtx.userId === ownerId) ||
    viewerCtx.role === "admin";

  const limitMinutes = viewerCtx.planCfg.entitlements.dailyWatchMinutesLimit;
  const maxStreamingQuality = viewerCtx.planCfg.entitlements.maxStreamingQuality;

  if (isOwnerOrAdmin || requiredPlan === "free") {
    if (
      !isOwnerOrAdmin &&
      limitMinutes !== null &&
      viewerCtx.watchedSeconds >= limitMinutes * 60
    ) {
      return {
        allowed: false,
        locked: true,
        reason: "DAILY_WATCH_LIMIT_REACHED",
        requiredPlan,
        currentPlan: viewerCtx.effectivePlan,
        maxStreamingQuality,
        dailyWatchMinutesLimit: limitMinutes,
        watchedSeconds: viewerCtx.watchedSeconds,
        message: `Daily watch limit (${limitMinutes} min) reached for your ${viewerCtx.planCfg.label} plan.`
      };
    }
    return {
      allowed: true,
      locked: false,
      reason: null,
      requiredPlan,
      currentPlan: viewerCtx.effectivePlan,
      maxStreamingQuality,
      dailyWatchMinutesLimit: limitMinutes,
      watchedSeconds: viewerCtx.watchedSeconds
    };
  }

  if (!hasPlanAccess(viewerCtx.effectivePlan, requiredPlan)) {
    return {
      allowed: false,
      locked: true,
      reason: "PLAN_UPGRADE_REQUIRED",
      requiredPlan,
      currentPlan: viewerCtx.effectivePlan,
      maxStreamingQuality,
      dailyWatchMinutesLimit: limitMinutes,
      watchedSeconds: viewerCtx.watchedSeconds,
      message: `This content requires a ${requiredPlan.toUpperCase()} membership.`
    };
  }

  if (limitMinutes !== null && viewerCtx.watchedSeconds >= limitMinutes * 60) {
    return {
      allowed: false,
      locked: true,
      reason: "DAILY_WATCH_LIMIT_REACHED",
      requiredPlan,
      currentPlan: viewerCtx.effectivePlan,
      maxStreamingQuality,
      dailyWatchMinutesLimit: limitMinutes,
      watchedSeconds: viewerCtx.watchedSeconds,
      message: `Daily watch limit (${limitMinutes} min) reached for your ${viewerCtx.planCfg.label} plan.`
    };
  }

  return {
    allowed: true,
    locked: false,
    reason: null,
    requiredPlan,
    currentPlan: viewerCtx.effectivePlan,
    maxStreamingQuality,
    dailyWatchMinutesLimit: limitMinutes,
    watchedSeconds: viewerCtx.watchedSeconds
  };
};

/**
 * Shared internal helper for creating normal videos and vertical Shorts cleanly
 * Enforces backend-verified videoType regardless of client payload manipulation.
 */
const handleVideoCreation = async (req, res, enforcedVideoType = "normal") => {
  const videoFile =
    (req.files && req.files.video && req.files.video[0]) ||
    (req.files && req.files.videoFile && req.files.videoFile[0]) ||
    null;

  const thumbnailFile =
    (req.files && req.files.thumbnail && req.files.thumbnail[0]) ||
    (req.files && req.files.thumbnailFile && req.files.thumbnailFile[0]) ||
    null;

  let uploadedVideoUrl = "";
  let uploadedThumbnailUrl = "";

  try {
    const { title, description, category, tags, videoType: rawBodyVideoType } = req.body || {};

    // Reject explicit mismatched or invalid videoType tampering
    if (rawBodyVideoType !== undefined && rawBodyVideoType !== "") {
      const normalizedBodyType = String(rawBodyVideoType).trim().toLowerCase();
      if (!["normal", "short"].includes(normalizedBodyType)) {
        if (videoFile) deleteLocalFile(videoFile.path);
        if (thumbnailFile) deleteLocalFile(thumbnailFile.path);
        return res.status(400).json({
          success: false,
          message: "Invalid videoType. Allowed values: normal, short."
        });
      }
      if (normalizedBodyType !== enforcedVideoType) {
        if (videoFile) deleteLocalFile(videoFile.path);
        if (thumbnailFile) deleteLocalFile(thumbnailFile.path);
        return res.status(400).json({
          success: false,
          message:
            enforcedVideoType === "short"
              ? "Shorts upload endpoint only supports videoType 'short'."
              : "Standard video upload endpoint only supports videoType 'normal'."
        });
      }
    }

    // 1. Validate required inputs
    if (!title || !title.trim()) {
      if (videoFile) deleteLocalFile(videoFile.path);
      if (thumbnailFile) deleteLocalFile(thumbnailFile.path);
      return res.status(400).json({
        success: false,
        message: enforcedVideoType === "short" ? "Short title is required." : "Video title is required."
      });
    }

    if (!videoFile) {
      if (thumbnailFile) deleteLocalFile(thumbnailFile.path);
      return res.status(400).json({
        success: false,
        message: "Please select a video file to upload."
      });
    }

    // 1b. Validate custom thumbnail magic bytes & size (max 10MB) before Cloudinary upload
    if (thumbnailFile) {
      const thumbValidation = validateThumbnailFile(thumbnailFile.path);
      if (!thumbValidation.valid) {
        deleteLocalFile(videoFile.path);
        deleteLocalFile(thumbnailFile.path);
        return res.status(400).json({
          success: false,
          message: thumbValidation.message
        });
      }
    }

    // 2. Check for Cloudinary configuration
    const isCloudinaryConfigured =
      process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET &&
      process.env.CLOUDINARY_CLOUD_NAME !== "your_cloudinary_cloud_name";

    if (!isCloudinaryConfigured) {
      deleteLocalFile(videoFile.path);
      if (thumbnailFile) deleteLocalFile(thumbnailFile.path);
      return res.status(500).json({
        success: false,
        message:
          "Cloudinary credentials are not configured. Please add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET to your backend/.env file."
      });
    }

    // 3. Upload video file to scoped Cloudinary folder
    const videoUpload = await uploadToCloudinary(videoFile.path, {
      resourceType: "video",
      folder: enforcedVideoType === "short" ? "youtube_clone/shorts" : "youtube_clone/videos"
    });
    uploadedVideoUrl = videoUpload.secure_url;

    // 4. Handle thumbnail (custom or auto-generated from video frame)
    let finalThumbnailUrl = "";
    if (thumbnailFile) {
      const thumbnailUpload = await uploadToCloudinary(thumbnailFile.path, {
        resourceType: "image",
        folder: "youtube_clone/thumbnails"
      });
      uploadedThumbnailUrl = thumbnailUpload.secure_url;
      finalThumbnailUrl = thumbnailUpload.secure_url;
    } else {
      // Cloudinary automatically provides a poster image by replacing extension with .jpg
      finalThumbnailUrl = videoUpload.secure_url.replace(/\.[^/.]+$/, ".jpg");
    }

    // 5. Parse tags if provided
    let parsedTags = [];
    if (tags) {
      parsedTags = Array.isArray(tags)
        ? tags
        : tags.split(",").map((t) => t.trim()).filter(Boolean);
    }

    const reqPlan = ["free", "bronze", "silver", "gold"].includes(
      String(req.body?.requiredPlan || "").toLowerCase()
    )
      ? String(req.body.requiredPlan).toLowerCase()
      : "free";
    const reqCategory = [
      "standard",
      "premium_video",
      "premium_course",
      "exclusive_gold"
    ].includes(String(req.body?.contentCategory || "").toLowerCase())
      ? String(req.body.contentCategory).toLowerCase()
      : "standard";

    // 6. Save video metadata to MongoDB
    const newVideo = await Video.create({
      title: title.trim(),
      description: description ? description.trim() : "",
      category: category ? category.trim() : "All",
      tags: parsedTags,
      videoUrl: videoUpload.secure_url,
      thumbnailUrl: finalThumbnailUrl,
      duration: Math.round(videoUpload.duration || 0),
      owner: req.user._id,
      videoType: enforcedVideoType,
      requiredPlan: reqPlan,
      contentCategory: reqCategory
    });

    // 7. Populate owner details for clean client display
    await newVideo.populate("owner", "username displayName avatar");

    // 8. Notify subscribed users asynchronously without blocking upload response
    createVideoUploadNotifications(newVideo, newVideo.owner).catch((err) => {
      console.warn("Subscriber notification creation failed:", err.message);
    });

    return res.status(201).json({
      success: true,
      message:
        enforcedVideoType === "short"
          ? "Short uploaded and processed successfully."
          : "Video uploaded and processed successfully.",
      video: newVideo
    });
  } catch (error) {
    // Ensure temporary files and newly uploaded Cloudinary assets are cleaned up on failure
    if (videoFile) deleteLocalFile(videoFile.path);
    if (thumbnailFile) deleteLocalFile(thumbnailFile.path);
    if (uploadedThumbnailUrl) {
      await deleteFromCloudinary(uploadedThumbnailUrl, "image").catch(() => {});
    }
    if (uploadedVideoUrl) {
      await deleteFromCloudinary(uploadedVideoUrl, "video").catch(() => {});
    }

    console.error("Video Upload Error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to upload video. Please try again."
    });
  }
};

/**
 * @desc    Upload a new normal video
 * @route   POST /api/videos/upload
 * @access  Private (Requires JWT)
 */
const uploadVideo = async (req, res) => {
  return handleVideoCreation(req, res, "normal");
};

/**
 * @desc    Upload a new vertical Short video
 * @route   POST /api/videos/upload/shorts
 * @access  Private (Requires JWT)
 */
const uploadShort = async (req, res) => {
  return handleVideoCreation(req, res, "short");
};

/**
 * Safely escape RegExp special characters to prevent RegExp injection
 * @param {string} str - Raw search query string
 * @returns {string} Escaped string safe for RegExp construction
 */
const escapeRegex = (str) => {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

/**
 * @desc    Fetch all videos (feed / recommendations / search)
 * @route   GET /api/videos
 * @access  Public
 */
const getAllVideos = async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: "Database connection unavailable. Please verify MongoDB Atlas connection."
      });
    }

    const { category, search, userId } = req.query || {};
    const query = {};

    if (typeof userId === "string" && userId.trim()) {
      const trimmedUserId = userId.trim();
      if (!mongoose.Types.ObjectId.isValid(trimmedUserId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid channel ID format."
        });
      }
      query.owner = trimmedUserId;
    }

    if (typeof category === "string" && category.trim() && category.trim() !== "All") {
      query.category = category.trim();
    }

    // Preserve legacy normal-video feed behavior (exclude vertical Shorts unless explicitly requested)
    if (typeof req.query?.videoType === "string" && req.query.videoType.trim()) {
      const requestedType = req.query.videoType.trim().toLowerCase();
      if (requestedType === "short") {
        query.videoType = "short";
      } else if (requestedType !== "all") {
        query.videoType = { $ne: "short" };
      }
    } else {
      query.videoType = { $ne: "short" };
    }

    // Flexible, case-insensitive partial keyword matching across title, description & tags
    if (typeof search === "string" && search.trim()) {
      const sanitized = escapeRegex(search.trim());
      const regex = new RegExp(sanitized, "i");
      query.$or = [
        { title: { $regex: regex } },
        { description: { $regex: regex } },
        { tags: { $regex: regex } }
      ];
    }

    const [rawVideos, viewerCtx] = await Promise.all([
      Video.find(query)
        .populate("owner", "username displayName avatar subscribersCount")
        .sort({ createdAt: -1 })
        .lean(),
      resolveViewerEntitlements(req.user)
    ]);

    const videos = rawVideos.map((v) => {
      const access = evaluateVideoAccess({ videoDoc: v, viewerCtx });
      if (!access.allowed) {
        return {
          ...v,
          videoUrl: "",
          locked: true,
          requiredPlan: access.requiredPlan,
          accessDeniedReason: access.reason
        };
      }
      return {
        ...v,
        locked: false,
        requiredPlan: access.requiredPlan
      };
    });

    return res.status(200).json({
      success: true,
      count: videos.length,
      videos
    });
  } catch (error) {
    console.error("Get All Videos Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while fetching videos."
    });
  }
};

/**
 * @desc    Fetch paginated vertical Shorts feed (newest first, strictly videoType: "short")
 * @route   GET /api/videos/shorts?page=1&limit=8
 * @access  Public (Optional JWT for initial isLiked status)
 */
const getShortsFeed = async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: "Database connection unavailable. Please verify MongoDB Atlas connection."
      });
    }

    const parsedPage = Number.parseInt(String(req.query?.page ?? "1"), 10);
    const parsedLimit = Number.parseInt(String(req.query?.limit ?? "8"), 10);
    const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
    const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(30, parsedLimit) : 8;
    const skip = (page - 1) * limit;

    const query = { videoType: "short" };

    const [shortDocs, totalCount] = await Promise.all([
      Video.find(query)
        .populate("owner", "username displayName avatar subscribersCount")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Video.countDocuments(query)
    ]);

    const shortIds = shortDocs.map((s) => s._id);
    const userId = req.user && req.user._id ? req.user._id : null;

    let likeCountRows = [];
    let commentCountRows = [];
    let userLikedRows = [];

    if (shortIds.length > 0) {
      [likeCountRows, commentCountRows, userLikedRows] = await Promise.all([
        Like.aggregate([
          { $match: { video: { $in: shortIds } } },
          { $group: { _id: "$video", count: { $sum: 1 } } }
        ]),
        Comment.aggregate([
          { $match: { video: { $in: shortIds } } },
          { $group: { _id: "$video", count: { $sum: 1 } } }
        ]),
        userId
          ? Like.find({ user: userId, video: { $in: shortIds } })
              .select("video")
              .lean()
          : Promise.resolve([])
      ]);
    }

    const likeMap = new Map(likeCountRows.map((r) => [r._id.toString(), r.count]));
    const commentMap = new Map(commentCountRows.map((r) => [r._id.toString(), r.count]));
    const likedSet = new Set(userLikedRows.map((r) => r.video.toString()));

    const shorts = shortDocs.map((doc) => {
      const idStr = doc._id.toString();
      return {
        ...doc,
        videoType: "short",
        likesCount: likeMap.get(idStr) || 0,
        commentsCount: commentMap.get(idStr) || 0,
        isLiked: likedSet.has(idStr)
      };
    });

    const totalPages = Math.max(1, Math.ceil(totalCount / limit));

    return res.status(200).json({
      success: true,
      count: shorts.length,
      totalCount,
      page,
      limit,
      totalPages,
      hasMore: skip + shorts.length < totalCount,
      shorts
    });
  } catch (error) {
    console.error("Get Shorts Feed Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while fetching Shorts feed."
    });
  }
};

/**
 * @desc    Fetch all videos uploaded by a specific channel / user
 * @route   GET /api/videos/user/:userId
 * @access  Public
 */
const getVideosByUserId = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid channel ID format."
      });
    }

    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: "Database connection unavailable. Please verify MongoDB Atlas connection."
      });
    }

    const videos = await Video.find({ owner: userId })
      .populate("owner", "username displayName avatar subscribersCount")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: videos.length,
      videos
    });
  } catch (error) {
    console.error("Get Videos By User Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while fetching channel videos."
    });
  }
};

/**
 * @desc    Fetch single video details by ID & increment view count
 * @route   GET /api/videos/:id
 * @access  Public
 */
const getVideoById = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid video ID format."
      });
    }

    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: "Database connection unavailable. Please verify MongoDB Atlas connection."
      });
    }

    const existingVideo = await Video.findById(req.params.id)
      .populate("owner", "username displayName avatar subscribersCount")
      .lean();

    if (!existingVideo) {
      return res.status(404).json({
        success: false,
        message: "Video not found."
      });
    }

    const viewerCtx = await resolveViewerEntitlements(req.user);
    const access = evaluateVideoAccess({ videoDoc: existingVideo, viewerCtx });

    if (!access.allowed) {
      return res.status(200).json({
        success: true,
        locked: true,
        accessDeniedReason: access.reason,
        accessMessage: access.message,
        requiredPlan: access.requiredPlan,
        currentPlan: access.currentPlan,
        maxStreamingQuality: access.maxStreamingQuality,
        dailyWatchMinutesLimit: access.dailyWatchMinutesLimit,
        watchedSeconds: access.watchedSeconds,
        video: {
          ...existingVideo,
          videoUrl: "",
          locked: true
        }
      });
    }

    const video = await Video.findByIdAndUpdate(
      req.params.id,
      { $inc: { views: 1 } },
      { returnDocument: "after" }
    )
      .populate("owner", "username displayName avatar subscribersCount")
      .lean();

    // Record timestamped ViewEvent safely without blocking or breaking playback
    try {
      const ownerId = video.owner && video.owner._id ? video.owner._id : video.owner;
      if (ownerId) {
        await ViewEvent.create({
          video: video._id,
          channel: ownerId,
          viewer: req.user && req.user._id ? req.user._id : null,
          viewedAt: new Date()
        });
      }
    } catch (trackError) {
      console.error("ViewEvent Tracking Error:", trackError.message);
    }

    return res.status(200).json({
      success: true,
      locked: false,
      requiredPlan: access.requiredPlan,
      currentPlan: access.currentPlan,
      maxStreamingQuality: access.maxStreamingQuality,
      dailyWatchMinutesLimit: access.dailyWatchMinutesLimit,
      watchedSeconds: access.watchedSeconds,
      video: {
        ...video,
        locked: false
      }
    });
  } catch (error) {
    console.error("Get Video By ID Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while fetching video details."
    });
  }
};

/**
 * @desc    Track server-side daily watch-time heartbeat for active viewer
 * @route   POST /api/videos/:id/watch-heartbeat
 * @access  Optional JWT
 */
const recordWatchHeartbeat = async (req, res) => {
  try {
    const rawDelta = Number(req.body?.deltaSeconds ?? 10);
    const deltaSeconds = Number.isFinite(rawDelta)
      ? Math.max(1, Math.min(60, Math.round(rawDelta)))
      : 10;

    const viewerCtx = await resolveViewerEntitlements(req.user);
    const limitMinutes = viewerCtx.planCfg.entitlements.dailyWatchMinutesLimit;

    if (!viewerCtx.userId) {
      return res.status(200).json({
        success: true,
        tracked: false,
        currentPlan: viewerCtx.effectivePlan,
        dailyWatchMinutesLimit: limitMinutes,
        watchedSeconds: 0,
        limitReached: false
      });
    }

    const updated = await WatchTimeUsage.findOneAndUpdate(
      { user: viewerCtx.userId, dayKey: viewerCtx.dayKey },
      { $inc: { secondsWatched: deltaSeconds }, $set: { lastHeartbeatAt: new Date() } },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    ).lean();

    const watchedSeconds = updated?.secondsWatched || 0;
    const limitReached =
      limitMinutes !== null && watchedSeconds >= limitMinutes * 60;

    return res.status(200).json({
      success: true,
      tracked: true,
      currentPlan: viewerCtx.effectivePlan,
      dailyWatchMinutesLimit: limitMinutes,
      watchedSeconds,
      remainingSeconds:
        limitMinutes === null ? null : Math.max(0, limitMinutes * 60 - watchedSeconds),
      limitReached
    });
  } catch (error) {
    console.error("Watch Heartbeat Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to record watch heartbeat."
    });
  }
};

module.exports = {
  uploadVideo,
  uploadShort,
  getAllVideos,
  getShortsFeed,
  getVideoById,
  getVideosByUserId,
  recordWatchHeartbeat
};
