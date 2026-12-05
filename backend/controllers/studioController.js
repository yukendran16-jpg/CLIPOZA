const mongoose = require("mongoose");
const User = require("../models/User");
const Video = require("../models/Video");
const Like = require("../models/Like");
const Subscription = require("../models/Subscription");
const Comment = require("../models/Comment");
const Playlist = require("../models/Playlist");
const WatchHistory = require("../models/WatchHistory");
const Notification = require("../models/Notification");
const ViewEvent = require("../models/ViewEvent");
const { createCommentReplyNotification } = require("./notificationController");
const {
  uploadToCloudinary,
  deleteFromCloudinary,
  extractCloudinaryPublicId,
  deleteLocalFile
} = require("../utils/cloudinaryUploader");

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * @desc    Get Creator Studio dashboard overview for authenticated channel owner
 * @route   GET /api/studio/dashboard
 * @access  Private (Requires JWT)
 */
const getStudioDashboard = async (req, res) => {
  try {
    const rawUserId = req.user && req.user._id ? req.user._id.toString() : null;

    if (!rawUserId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required to access Creator Studio."
      });
    }

    if (!mongoose.Types.ObjectId.isValid(rawUserId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID format."
      });
    }

    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: "Database connection unavailable. Please try again shortly."
      });
    }

    const ownerObjectId = new mongoose.Types.ObjectId(rawUserId);

    // 1. Fetch authenticated creator profile & video aggregates in parallel
    const [channelUser, videoTotalsAgg, allVideoDocs, recentVideoDocs, subscribersCount] =
      await Promise.all([
        User.findById(ownerObjectId)
          .select("_id username avatar channelDescription createdAt")
          .lean(),
        Video.aggregate([
          { $match: { owner: ownerObjectId } },
          {
            $group: {
              _id: null,
              totalVideos: { $sum: 1 },
              totalViews: { $sum: "$views" }
            }
          }
        ]),
        Video.find({ owner: ownerObjectId }).select("_id").lean(),
        Video.find({ owner: ownerObjectId })
          .sort({ createdAt: -1 })
          .limit(5)
          .select("_id title thumbnailUrl duration views category videoType createdAt")
          .lean(),
        Subscription.countDocuments({ channel: ownerObjectId })
      ]);

    if (!channelUser) {
      return res.status(404).json({
        success: false,
        message: "Channel account not found."
      });
    }

    const totalVideos = videoTotalsAgg[0]?.totalVideos || 0;
    const totalViews = videoTotalsAgg[0]?.totalViews || 0;
    const allVideoIds = allVideoDocs.map((v) => v._id);
    const recentVideoIds = recentVideoDocs.map((v) => v._id);

    // 2. Fetch channel-wide likes/comments & recent activity based on real MongoDB records
    let totalLikes = 0;
    let totalComments = 0;
    let recentLikeCounts = [];
    let recentCommentCounts = [];
    let recentCommentDocs = [];

    if (allVideoIds.length > 0) {
      [
        totalLikes,
        totalComments,
        recentLikeCounts,
        recentCommentCounts,
        recentCommentDocs
      ] = await Promise.all([
        Like.countDocuments({ video: { $in: allVideoIds } }),
        Comment.countDocuments({ video: { $in: allVideoIds } }),
        Like.aggregate([
          { $match: { video: { $in: recentVideoIds } } },
          { $group: { _id: "$video", count: { $sum: 1 } } }
        ]),
        Comment.aggregate([
          { $match: { video: { $in: recentVideoIds } } },
          { $group: { _id: "$video", count: { $sum: 1 } } }
        ]),
        Comment.find({ video: { $in: allVideoIds }, user: { $ne: ownerObjectId } })
          .sort({ createdAt: -1 })
          .limit(5)
          .populate("user", "_id username displayName avatar")
          .populate("video", "_id title videoType")
          .lean()
      ]);
    }

    // Fetch recent subscribers to the creator's channel
    const recentSubscriberDocs = await Subscription.find({ channel: ownerObjectId })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate("subscriber", "_id username displayName avatar")
      .lean();

    // Map per-video likes & comments onto recent videos
    const likeMap = new Map(
      recentLikeCounts.map((item) => [item._id.toString(), item.count])
    );
    const commentMap = new Map(
      recentCommentCounts.map((item) => [item._id.toString(), item.count])
    );

    const recentVideos = recentVideoDocs.map((video) => {
      const vidId = video._id.toString();
      return {
        _id: video._id,
        title: video.title,
        thumbnailUrl: video.thumbnailUrl,
        duration: video.duration || 0,
        views: video.views || 0,
        category: video.category || "All",
        videoType: video.videoType === "short" ? "short" : "normal",
        likesCount: likeMap.get(vidId) || 0,
        commentsCount: commentMap.get(vidId) || 0,
        createdAt: video.createdAt
      };
    });

    const latestVideo = recentVideos.length > 0
      ? {
          ...recentVideos[0],
          channelViewsSharePercent:
            totalViews > 0
              ? Math.round(((recentVideos[0].views || 0) / totalViews) * 100)
              : 0
        }
      : null;

    // Combine real comments & subscriber events into sorted recent channel activity
    const commentActivity = recentCommentDocs
      .filter((c) => c.user && c.video)
      .map((c) => ({
        id: `comment-${c._id}`,
        type: "COMMENT",
        actor: {
          _id: c.user._id,
          username: c.user.username,
          avatar: c.user.avatar
        },
        video: {
          _id: c.video._id,
          title: c.video.title,
          videoType: c.video.videoType === "short" ? "short" : "normal"
        },
        text: c.text,
        createdAt: c.createdAt
      }));

    const subscriberActivity = recentSubscriberDocs
      .filter((s) => s.subscriber)
      .map((s) => ({
        id: `sub-${s._id}`,
        type: "SUBSCRIBER",
        actor: {
          _id: s.subscriber._id,
          username: s.subscriber.username,
          avatar: s.subscriber.avatar
        },
        video: null,
        text: "Subscribed to your channel",
        createdAt: s.createdAt
      }));

    const recentActivity = [...commentActivity, ...subscriberActivity]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 8);

    return res.status(200).json({
      success: true,
      channel: {
        _id: channelUser._id,
        username: channelUser.username,
        avatar: channelUser.avatar,
        channelDescription: channelUser.channelDescription || "",
        createdAt: channelUser.createdAt
      },
      stats: {
        totalVideos,
        totalViews,
        totalLikes,
        totalComments,
        subscribersCount
      },
      latestVideo,
      recentVideos,
      recentActivity
    });
  } catch (error) {
    console.error("Studio Dashboard Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while loading Creator Studio dashboard."
    });
  }
};

/**
 * Helper: Enrich video list with likesCount & commentsCount via MongoDB aggregation
 */
const enrichVideosWithCounts = async (videoDocs) => {
  if (!videoDocs || videoDocs.length === 0) return [];

  const videoIds = videoDocs.map((v) => v._id);
  const [likeCounts, commentCounts] = await Promise.all([
    Like.aggregate([
      { $match: { video: { $in: videoIds } } },
      { $group: { _id: "$video", count: { $sum: 1 } } }
    ]),
    Comment.aggregate([
      { $match: { video: { $in: videoIds } } },
      { $group: { _id: "$video", count: { $sum: 1 } } }
    ])
  ]);

  const likeMap = new Map(likeCounts.map((item) => [item._id.toString(), item.count]));
  const commentMap = new Map(commentCounts.map((item) => [item._id.toString(), item.count]));

  return videoDocs.map((video) => {
    const vidId = video._id.toString();
    return {
      _id: video._id,
      title: video.title,
      description: video.description || "",
      videoUrl: video.videoUrl,
      thumbnailUrl: video.thumbnailUrl,
      duration: video.duration || 0,
      views: video.views || 0,
      category: video.category || "All",
      tags: Array.isArray(video.tags) ? video.tags : [],
      videoType: video.videoType === "short" ? "short" : "normal",
      visibility: "public",
      likesCount: likeMap.get(vidId) || 0,
      commentsCount: commentMap.get(vidId) || 0,
      createdAt: video.createdAt,
      updatedAt: video.updatedAt
    };
  });
};

/**
 * @desc    Get authenticated creator's uploaded videos with search, category, sort & pagination
 * @route   GET /api/studio/videos
 * @access  Private (Requires JWT)
 */
const getStudioVideos = async (req, res) => {
  try {
    const rawUserId = req.user && req.user._id ? req.user._id.toString() : null;
    if (!rawUserId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required."
      });
    }

    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: "Database connection unavailable. Please try again shortly."
      });
    }

    const ownerObjectId = new mongoose.Types.ObjectId(rawUserId);
    const { search, category, visibility, videoType, sort = "newest" } = req.query || {};

    const query = { owner: ownerObjectId };

    if (typeof category === "string" && category.trim() && category.trim() !== "All") {
      query.category = category.trim();
    }

    if (typeof videoType === "string" && videoType.trim()) {
      const vt = videoType.trim().toLowerCase();
      if (vt === "short") {
        query.videoType = "short";
      } else if (vt === "normal") {
        query.videoType = { $ne: "short" };
      }
    }

    // Platform videos are public; filtering by visibility != public cleanly returns 0 matches
    if (typeof visibility === "string" && visibility.trim() && visibility.toLowerCase() !== "all") {
      if (visibility.toLowerCase() !== "public") {
        return res.status(200).json({
          success: true,
          count: 0,
          totalCount: 0,
          page: 1,
          limit: 20,
          totalPages: 0,
          hasMore: false,
          videos: []
        });
      }
    }

    if (typeof search === "string" && search.trim()) {
      const sanitized = escapeRegex(search.trim());
      const regex = new RegExp(sanitized, "i");
      query.$or = [
        { title: { $regex: regex } },
        { description: { $regex: regex } },
        { tags: { $regex: regex } }
      ];
    }

    let sortSpec = { createdAt: -1 };
    if (sort === "oldest") {
      sortSpec = { createdAt: 1 };
    } else if (sort === "views") {
      sortSpec = { views: -1, createdAt: -1 };
    }

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const [videoDocs, totalCount] = await Promise.all([
      Video.find(query).sort(sortSpec).skip(skip).limit(limit).lean(),
      Video.countDocuments(query)
    ]);

    const enrichedVideos = await enrichVideosWithCounts(videoDocs);
    const totalPages = Math.ceil(totalCount / limit);

    return res.status(200).json({
      success: true,
      count: enrichedVideos.length,
      totalCount,
      page,
      limit,
      totalPages,
      hasMore: skip + enrichedVideos.length < totalCount,
      videos: enrichedVideos
    });
  } catch (error) {
    console.error("Studio Get Videos Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while loading your videos."
    });
  }
};

/**
 * @desc    Update video metadata and optionally replace thumbnail (Owner Only)
 * @route   PUT /api/studio/videos/:id
 * @access  Private (Owner Only)
 */
const updateStudioVideo = async (req, res) => {
  const thumbnailFile =
    (req.files && req.files.thumbnail && req.files.thumbnail[0]) ||
    (req.files && req.files.thumbnailFile && req.files.thumbnailFile[0]) ||
    null;

  try {
    const rawUserId = req.user && req.user._id ? req.user._id.toString() : null;
    if (!rawUserId) {
      if (thumbnailFile) deleteLocalFile(thumbnailFile.path);
      return res.status(401).json({
        success: false,
        message: "Authentication required."
      });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      if (thumbnailFile) deleteLocalFile(thumbnailFile.path);
      return res.status(400).json({
        success: false,
        message: "Invalid video ID format."
      });
    }

    if (mongoose.connection.readyState !== 1) {
      if (thumbnailFile) deleteLocalFile(thumbnailFile.path);
      return res.status(503).json({
        success: false,
        message: "Database connection unavailable. Please try again shortly."
      });
    }

    const video = await Video.findById(id);
    if (!video) {
      if (thumbnailFile) deleteLocalFile(thumbnailFile.path);
      return res.status(404).json({
        success: false,
        message: "Video not found."
      });
    }

    // Strictly enforce owner-only authorization
    if (video.owner.toString() !== rawUserId) {
      if (thumbnailFile) deleteLocalFile(thumbnailFile.path);
      return res.status(403).json({
        success: false,
        message: "You do not have permission to edit this video."
      });
    }

    const { title, description, category, tags } = req.body || {};

    if (title !== undefined) {
      if (typeof title !== "string" || !title.trim()) {
        if (thumbnailFile) deleteLocalFile(thumbnailFile.path);
        return res.status(400).json({
          success: false,
          message: "Video title is required."
        });
      }
      const trimmedTitle = title.trim();
      if (trimmedTitle.length > 150) {
        if (thumbnailFile) deleteLocalFile(thumbnailFile.path);
        return res.status(400).json({
          success: false,
          message: "Title cannot exceed 150 characters."
        });
      }
      video.title = trimmedTitle;
    }

    if (description !== undefined) {
      if (typeof description !== "string") {
        if (thumbnailFile) deleteLocalFile(thumbnailFile.path);
        return res.status(400).json({
          success: false,
          message: "Description must be a string."
        });
      }
      const trimmedDesc = description.trim();
      if (trimmedDesc.length > 5000) {
        if (thumbnailFile) deleteLocalFile(thumbnailFile.path);
        return res.status(400).json({
          success: false,
          message: "Description cannot exceed 5000 characters."
        });
      }
      video.description = trimmedDesc;
    }

    if (category !== undefined && typeof category === "string") {
      video.category = category.trim() || "All";
    }

    if (tags !== undefined) {
      let parsedTags = [];
      if (Array.isArray(tags)) {
        parsedTags = tags.map((t) => String(t).trim()).filter(Boolean);
      } else if (typeof tags === "string") {
        parsedTags = tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean);
      }
      video.tags = [...new Set(parsedTags)];
    }

    // Optional thumbnail replacement using Cloudinary + Multer
    if (thumbnailFile) {
      const isCloudinaryConfigured =
        process.env.CLOUDINARY_CLOUD_NAME &&
        process.env.CLOUDINARY_API_KEY &&
        process.env.CLOUDINARY_API_SECRET &&
        process.env.CLOUDINARY_CLOUD_NAME !== "your_cloudinary_cloud_name";

      if (!isCloudinaryConfigured) {
        deleteLocalFile(thumbnailFile.path);
        return res.status(500).json({
          success: false,
          message: "Cloudinary credentials are not configured."
        });
      }

      const previousThumbUrl = video.thumbnailUrl;
      const thumbnailUpload = await uploadToCloudinary(thumbnailFile.path, {
        resourceType: "image",
        folder: "youtube_clone/thumbnails"
      });

      video.thumbnailUrl = thumbnailUpload.secure_url;

      // Clean up old custom Cloudinary thumbnail only if it is under youtube_clone/thumbnails/
      const prevThumbPublicId = extractCloudinaryPublicId(
        previousThumbUrl,
        "youtube_clone/thumbnails/"
      );
      if (prevThumbPublicId && previousThumbUrl !== video.thumbnailUrl) {
        deleteFromCloudinary(previousThumbUrl, "image").catch(() => {});
      }
    }

    await video.save();

    const [enriched] = await enrichVideosWithCounts([video.toObject()]);

    return res.status(200).json({
      success: true,
      message: "Video updated successfully.",
      video: enriched
    });
  } catch (error) {
    if (thumbnailFile) deleteLocalFile(thumbnailFile.path);
    console.error("Studio Update Video Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while updating video."
    });
  }
};

/**
 * @desc    Delete a video and clean up Cloudinary assets + DB references (Owner Only)
 * @route   DELETE /api/studio/videos/:id
 * @access  Private (Owner Only)
 */
const deleteStudioVideo = async (req, res) => {
  try {
    const rawUserId = req.user && req.user._id ? req.user._id.toString() : null;
    if (!rawUserId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required."
      });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid video ID format."
      });
    }

    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: "Database connection unavailable. Please try again shortly."
      });
    }

    const video = await Video.findById(id);
    if (!video) {
      return res.status(404).json({
        success: false,
        message: "Video not found."
      });
    }

    // Strictly enforce owner-only authorization
    if (video.owner.toString() !== rawUserId) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to delete this video."
      });
    }

    // 1. Clean up Cloudinary video & distinct custom thumbnail assets safely
    const cloudinaryCleanup = {
      videoDeleted: false,
      thumbnailDeleted: false
    };

    if (
      extractCloudinaryPublicId(video.videoUrl, "youtube_clone/videos/") ||
      extractCloudinaryPublicId(video.videoUrl, "youtube_clone/shorts/")
    ) {
      const vidDel = await deleteFromCloudinary(video.videoUrl, "video");
      cloudinaryCleanup.videoDeleted = Boolean(vidDel.deleted);
    }

    if (extractCloudinaryPublicId(video.thumbnailUrl, "youtube_clone/thumbnails/")) {
      const thumbDel = await deleteFromCloudinary(video.thumbnailUrl, "image");
      cloudinaryCleanup.thumbnailDeleted = Boolean(thumbDel.deleted);
    }

    // 2. Remove video references from related collections and delete the video record
    await Promise.all([
      Like.deleteMany({ video: video._id }),
      Comment.deleteMany({ video: video._id }),
      WatchHistory.deleteMany({ video: video._id }),
      Notification.deleteMany({ video: video._id }),
      ViewEvent.deleteMany({ video: video._id }),
      Playlist.updateMany({ videos: video._id }, { $pull: { videos: video._id } }),
      Video.findByIdAndDelete(video._id)
    ]);

    return res.status(200).json({
      success: true,
      message: "Video deleted successfully.",
      deletedVideoId: id,
      cloudinaryCleanup
    });
  } catch (error) {
    console.error("Studio Delete Video Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while deleting video."
    });
  }
};

const VALID_ANALYTICS_RANGES = {
  "7d": 7,
  "28d": 28,
  "90d": 90,
  all: null
};

const toUtcDayString = (dateObj) => {
  const y = dateObj.getUTCFullYear();
  const m = String(dateObj.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const startOfUtcDay = (dateObj) =>
  new Date(
    Date.UTC(
      dateObj.getUTCFullYear(),
      dateObj.getUTCMonth(),
      dateObj.getUTCDate(),
      0,
      0,
      0,
      0
    )
  );

/**
 * @desc    Get Creator Studio analytics (channel-wide or individual video) with date filtering
 * @route   GET /api/studio/analytics?range=7d|28d|90d|all&videoId=<optional>
 * @access  Private (Requires JWT)
 */
const getStudioAnalytics = async (req, res) => {
  try {
    const rawUserId = req.user && req.user._id ? req.user._id.toString() : null;
    if (!rawUserId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required to access Creator Studio analytics."
      });
    }

    if (!mongoose.Types.ObjectId.isValid(rawUserId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID format."
      });
    }

    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: "Database connection unavailable. Please try again shortly."
      });
    }

    const rawRange =
      typeof req.query.range === "string" && req.query.range.trim()
        ? req.query.range.trim().toLowerCase()
        : "28d";

    if (!Object.prototype.hasOwnProperty.call(VALID_ANALYTICS_RANGES, rawRange)) {
      return res.status(400).json({
        success: false,
        message: "Invalid date range. Allowed values: 7d, 28d, 90d, all."
      });
    }

    const rawVideoId =
      typeof req.query.videoId === "string" && req.query.videoId.trim()
        ? req.query.videoId.trim()
        : null;

    if (rawVideoId && !mongoose.Types.ObjectId.isValid(rawVideoId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid video ID format."
      });
    }

    const ownerObjectId = new mongoose.Types.ObjectId(rawUserId);

    // 1. Verify creator exists & fetch all creator videos (bounded up to 100 for selector/breakdown)
    const [channelUser, allCreatorVideos, currentSubscribers] = await Promise.all([
      User.findById(ownerObjectId)
        .select("_id username avatar channelDescription createdAt")
        .lean(),
      Video.find({ owner: ownerObjectId })
        .sort({ views: -1, createdAt: -1 })
        .select("_id title thumbnailUrl duration views category videoType createdAt")
        .lean(),
      Subscription.countDocuments({ channel: ownerObjectId })
    ]);

    if (!channelUser) {
      return res.status(404).json({
        success: false,
        message: "Channel account not found."
      });
    }

    // 2. If a single video is requested, validate existence and strict ownership
    let selectedVideoDoc = null;
    if (rawVideoId) {
      selectedVideoDoc = allCreatorVideos.find(
        (v) => v._id.toString() === rawVideoId
      );
      if (!selectedVideoDoc) {
        const existsElsewhere = await Video.findById(rawVideoId)
          .select("_id owner")
          .lean();
        if (!existsElsewhere) {
          return res.status(404).json({
            success: false,
            message: "Video not found."
          });
        }
        return res.status(403).json({
          success: false,
          message: "You do not have permission to view analytics for this video."
        });
      }
    }

    // 3. Determine date window boundaries (UTC midnight)
    const now = new Date();
    const todayUtcStart = startOfUtcDay(now);
    const rangeDays = VALID_ANALYTICS_RANGES[rawRange];
    const startDate =
      rangeDays !== null
        ? new Date(todayUtcStart.getTime() - (rangeDays - 1) * 24 * 60 * 60 * 1000)
        : null;

    const allVideoIds = allCreatorVideos.map((v) => v._id);
    const scopeVideoIds = selectedVideoDoc
      ? [selectedVideoDoc._id]
      : allVideoIds;

    // 4. Lifetime totals across creator's entire channel
    const lifetimeTotalViews = allCreatorVideos.reduce(
      (sum, v) => sum + (v.views || 0),
      0
    );

    const [
      lifetimeLikes,
      lifetimeComments,
      lifetimeTrackedViews,
      enrichedAllVideos
    ] =
      allVideoIds.length > 0
        ? await Promise.all([
            Like.countDocuments({ video: { $in: allVideoIds } }),
            Comment.countDocuments({ video: { $in: allVideoIds } }),
            ViewEvent.countDocuments({ channel: ownerObjectId }),
            enrichVideosWithCounts(allCreatorVideos.slice(0, 50))
          ])
        : [0, 0, 0, []];

    // 5. Scoped (Channel or Selected Video) aggregations for the selected date range
    const dateFilter = (field) =>
      startDate ? { [field]: { $gte: startDate, $lte: now } } : {};

    let rangeTrackedViews = 0;
    let rangeWatchHistoryEvents = 0;
    let rangeLikes = 0;
    let rangeComments = 0;
    let activeSubscribersJoined = 0;
    let viewDailyAgg = [];
    let watchHistoryDailyAgg = [];
    let likeDailyAgg = [];
    let commentDailyAgg = [];
    let rangeVideoViewsAgg = [];
    let rangeVideoLikesAgg = [];
    let rangeVideoCommentsAgg = [];
    let scopeTrackedViewsLifetime = 0;
    let earliestViewEventDoc = null;

    const subPromise = Subscription.countDocuments({
      channel: ownerObjectId,
      ...dateFilter("createdAt")
    });

    if (scopeVideoIds.length > 0) {
      [
        activeSubscribersJoined,
        scopeTrackedViewsLifetime,
        earliestViewEventDoc,
        viewDailyAgg,
        watchHistoryDailyAgg,
        likeDailyAgg,
        commentDailyAgg,
        rangeVideoViewsAgg,
        rangeVideoLikesAgg,
        rangeVideoCommentsAgg
      ] = await Promise.all([
        subPromise,
        ViewEvent.countDocuments({ video: { $in: scopeVideoIds } }),
        ViewEvent.findOne({ video: { $in: scopeVideoIds } })
          .sort({ viewedAt: 1 })
          .select("viewedAt")
          .lean(),
        ViewEvent.aggregate([
          {
            $match: {
              video: { $in: scopeVideoIds },
              ...dateFilter("viewedAt")
            }
          },
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m-%d", date: "$viewedAt" } },
              count: { $sum: 1 }
            }
          },
          { $sort: { _id: 1 } }
        ]),
        WatchHistory.aggregate([
          {
            $match: {
              video: { $in: scopeVideoIds },
              ...dateFilter("watchedAt")
            }
          },
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m-%d", date: "$watchedAt" } },
              count: { $sum: 1 }
            }
          },
          { $sort: { _id: 1 } }
        ]),
        Like.aggregate([
          {
            $match: {
              video: { $in: scopeVideoIds },
              ...dateFilter("createdAt")
            }
          },
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
              count: { $sum: 1 }
            }
          },
          { $sort: { _id: 1 } }
        ]),
        Comment.aggregate([
          {
            $match: {
              video: { $in: scopeVideoIds },
              ...dateFilter("createdAt")
            }
          },
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
              count: { $sum: 1 }
            }
          },
          { $sort: { _id: 1 } }
        ]),
        ViewEvent.aggregate([
          {
            $match: {
              video: { $in: scopeVideoIds },
              ...dateFilter("viewedAt")
            }
          },
          { $group: { _id: "$video", count: { $sum: 1 } } }
        ]),
        Like.aggregate([
          {
            $match: {
              video: { $in: scopeVideoIds },
              ...dateFilter("createdAt")
            }
          },
          { $group: { _id: "$video", count: { $sum: 1 } } }
        ]),
        Comment.aggregate([
          {
            $match: {
              video: { $in: scopeVideoIds },
              ...dateFilter("createdAt")
            }
          },
          { $group: { _id: "$video", count: { $sum: 1 } } }
        ])
      ]);

      rangeTrackedViews = viewDailyAgg.reduce((s, r) => s + r.count, 0);
      rangeWatchHistoryEvents = watchHistoryDailyAgg.reduce((s, r) => s + r.count, 0);
      rangeLikes = likeDailyAgg.reduce((s, r) => s + r.count, 0);
      rangeComments = commentDailyAgg.reduce((s, r) => s + r.count, 0);
    } else {
      activeSubscribersJoined = await subPromise;
    }

    // 6. Build complete UTC day-bucket timeline (never fabricating historical values)
    const toDailyMap = (rows) => {
      const m = new Map();
      for (const row of rows) {
        if (row && row._id) m.set(row._id, row.count || 0);
      }
      return m;
    };

    const viewMap = toDailyMap(viewDailyAgg);
    const watchMap = toDailyMap(watchHistoryDailyAgg);
    const likeMap = toDailyMap(likeDailyAgg);
    const commentMap = toDailyMap(commentDailyAgg);

    let timelineStart = startDate;
    if (!timelineStart) {
      // For "all", start from earliest real recorded activity or earliest creator video (capped at 90 days max empty backfill for readability)
      const candidates = [];
      for (const key of [
        ...viewMap.keys(),
        ...watchMap.keys(),
        ...likeMap.keys(),
        ...commentMap.keys()
      ]) {
        candidates.push(new Date(`${key}T00:00:00.000Z`));
      }
      if (selectedVideoDoc?.createdAt) {
        candidates.push(startOfUtcDay(new Date(selectedVideoDoc.createdAt)));
      } else if (allCreatorVideos.length > 0) {
        const earliestVideoTime = Math.min(
          ...allCreatorVideos.map((v) => new Date(v.createdAt).getTime())
        );
        candidates.push(startOfUtcDay(new Date(earliestVideoTime)));
      }

      const defaultMinStart = new Date(
        todayUtcStart.getTime() - 27 * 24 * 60 * 60 * 1000
      );
      const earliestCandidate =
        candidates.length > 0
          ? new Date(Math.min(...candidates.map((d) => d.getTime())))
          : defaultMinStart;
      const ninetyDaysBack = new Date(
        todayUtcStart.getTime() - 89 * 24 * 60 * 60 * 1000
      );
      timelineStart =
        earliestCandidate < ninetyDaysBack ? ninetyDaysBack : earliestCandidate;
      if (timelineStart > todayUtcStart) {
        timelineStart = todayUtcStart;
      }
    }

    const timeline = [];
    const cursor = new Date(timelineStart.getTime());
    let guard = 0;
    while (cursor <= todayUtcStart && guard < 366) {
      const dayKey = toUtcDayString(cursor);
      timeline.push({
        date: dayKey,
        trackedViews: viewMap.get(dayKey) || 0,
        watchEvents: watchMap.get(dayKey) || 0,
        likes: likeMap.get(dayKey) || 0,
        comments: commentMap.get(dayKey) || 0
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      guard++;
    }

    // 7. Attach range-specific counts to creator video breakdown
    const rangeViewByVideo = new Map(
      rangeVideoViewsAgg.map((r) => [r._id.toString(), r.count])
    );
    const rangeLikeByVideo = new Map(
      rangeVideoLikesAgg.map((r) => [r._id.toString(), r.count])
    );
    const rangeCommentByVideo = new Map(
      rangeVideoCommentsAgg.map((r) => [r._id.toString(), r.count])
    );

    const videoBreakdown = enrichedAllVideos.map((v) => {
      const idStr = v._id.toString();
      return {
        _id: v._id,
        title: v.title,
        thumbnailUrl: v.thumbnailUrl,
        duration: v.duration || 0,
        category: v.category || "All",
        videoType: v.videoType === "short" ? "short" : "normal",
        createdAt: v.createdAt,
        views: v.views || 0,
        likesCount: v.likesCount || 0,
        commentsCount: v.commentsCount || 0,
        rangeTrackedViews: rangeViewByVideo.get(idStr) || 0,
        rangeLikes: rangeLikeByVideo.get(idStr) || 0,
        rangeComments: rangeCommentByVideo.get(idStr) || 0
      };
    });

    const topVideos = videoBreakdown.slice(0, 5);
    const recentVideos = [...videoBreakdown]
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
      .slice(0, 5);

    let selectedVideo = null;
    if (selectedVideoDoc) {
      const matched = videoBreakdown.find(
        (v) => v._id.toString() === selectedVideoDoc._id.toString()
      );
      selectedVideo = {
        _id: selectedVideoDoc._id,
        title: selectedVideoDoc.title,
        thumbnailUrl: selectedVideoDoc.thumbnailUrl,
        duration: selectedVideoDoc.duration || 0,
        category: selectedVideoDoc.category || "All",
        videoType: selectedVideoDoc.videoType === "short" ? "short" : "normal",
        createdAt: selectedVideoDoc.createdAt,
        lifetime: {
          views: selectedVideoDoc.views || 0,
          likesCount: matched ? matched.likesCount : 0,
          commentsCount: matched ? matched.commentsCount : 0,
          trackedViews: scopeTrackedViewsLifetime
        },
        rangeMetrics: {
          trackedViews: rangeTrackedViews,
          watchHistoryEvents: rangeWatchHistoryEvents,
          likes: rangeLikes,
          comments: rangeComments
        }
      };
    }

    const scopeLifetimeViews = selectedVideoDoc
      ? selectedVideoDoc.views || 0
      : lifetimeTotalViews;

    const untrackedHistoricalViews = Math.max(
      0,
      scopeLifetimeViews - scopeTrackedViewsLifetime
    );

    return res.status(200).json({
      success: true,
      range: rawRange,
      scope: selectedVideo ? "video" : "channel",
      channel: {
        _id: channelUser._id,
        username: channelUser.username,
        avatar: channelUser.avatar,
        createdAt: channelUser.createdAt
      },
      lifetime: {
        totalVideos: allCreatorVideos.length,
        totalViews: lifetimeTotalViews,
        totalLikes: lifetimeLikes,
        totalComments: lifetimeComments,
        currentSubscribers,
        trackedViewsTotal: lifetimeTrackedViews
      },
      rangeMetrics: {
        startDate: startDate ? startDate.toISOString() : null,
        endDate: now.toISOString(),
        trackedViews: rangeTrackedViews,
        watchHistoryEvents: rangeWatchHistoryEvents,
        likes: rangeLikes,
        comments: rangeComments,
        activeSubscribersJoined
      },
      timeline,
      topVideos,
      recentVideos,
      videos: videoBreakdown,
      selectedVideo,
      dataNotes: {
        hasTrackedViews: scopeTrackedViewsLifetime > 0,
        trackedViewsTotalInScope: scopeTrackedViewsLifetime,
        earliestTrackedViewAt: earliestViewEventDoc
          ? earliestViewEventDoc.viewedAt
          : null,
        untrackedHistoricalViews,
        viewTrackingNote:
          untrackedHistoricalViews > 0
            ? `${untrackedHistoricalViews.toLocaleString()} lifetime views occurred before daily ViewEvent tracking started and are not distributed onto past dates.`
            : "All lifetime views in this scope have timestamped ViewEvent records.",
        watchHistoryNote:
          "WatchHistory records represent unique authenticated watch events (deduplicated per user and clearable by viewers), not total anonymous views.",
        subscriberHistoryAvailable: false,
        subscriberHistoryNote:
          "Current subscriber count is exact. Historical net subscriber growth is unavailable because unsubscribes delete subscription records rather than logging churn timestamps."
      }
    });
  } catch (error) {
    console.error("Studio Analytics Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while loading Creator Studio analytics."
    });
  }
};

/**
 * @desc    List & filter comments across the authenticated creator's uploaded videos
 * @route   GET /api/studio/comments?search=&videoId=&type=all|top-level|replies&range=all|7d|28d|90d&sort=newest|oldest&page=1&limit=12
 * @access  Private (Requires JWT)
 */
const getStudioComments = async (req, res) => {
  try {
    const rawUserId = req.user && req.user._id ? req.user._id.toString() : null;
    if (!rawUserId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required to manage Creator Studio comments."
      });
    }

    if (!mongoose.Types.ObjectId.isValid(rawUserId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID format."
      });
    }

    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: "Database connection unavailable. Please try again shortly."
      });
    }

    const {
      search = "",
      videoId = "",
      type = "all",
      range = "all",
      sort = "newest",
      page = "1",
      limit = "12"
    } = req.query;

    const cleanType = typeof type === "string" && type.trim() ? type.trim().toLowerCase() : "all";
    if (!["all", "top-level", "replies"].includes(cleanType)) {
      return res.status(400).json({
        success: false,
        message: "Invalid comment type filter. Allowed values: all, top-level, replies."
      });
    }

    const cleanRange = typeof range === "string" && range.trim() ? range.trim().toLowerCase() : "all";
    if (!Object.prototype.hasOwnProperty.call(VALID_ANALYTICS_RANGES, cleanRange)) {
      return res.status(400).json({
        success: false,
        message: "Invalid date range. Allowed values: all, 7d, 28d, 90d."
      });
    }

    const cleanSort = typeof sort === "string" && sort.trim() ? sort.trim().toLowerCase() : "newest";
    if (!["newest", "oldest"].includes(cleanSort)) {
      return res.status(400).json({
        success: false,
        message: "Invalid sort order. Allowed values: newest, oldest."
      });
    }

    const cleanVideoId = typeof videoId === "string" && videoId.trim() ? videoId.trim() : "";
    if (cleanVideoId && !mongoose.Types.ObjectId.isValid(cleanVideoId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid video ID format."
      });
    }

    const parsedPage = Number.parseInt(String(page), 10);
    const parsedLimit = Number.parseInt(String(limit), 10);
    const pageNum = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
    const limitNum = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(50, parsedLimit) : 12;

    const ownerObjectId = new mongoose.Types.ObjectId(rawUserId);

    // 1. Fetch creator profile and creator's own videos
    const [channelUser, creatorVideos] = await Promise.all([
      User.findById(ownerObjectId)
        .select("_id username avatar createdAt")
        .lean(),
      Video.find({ owner: ownerObjectId })
        .sort({ createdAt: -1 })
        .select("_id title thumbnailUrl createdAt")
        .lean()
    ]);

    if (!channelUser) {
      return res.status(404).json({
        success: false,
        message: "Channel account not found."
      });
    }

    // 2. If filtering by videoId, verify that the video exists AND belongs to the authenticated creator
    if (cleanVideoId) {
      const ownsVideo = creatorVideos.some((v) => v._id.toString() === cleanVideoId);
      if (!ownsVideo) {
        const videoDoc = await Video.findById(cleanVideoId).select("_id owner").lean();
        if (!videoDoc) {
          return res.status(404).json({
            success: false,
            message: "Video not found."
          });
        }
        return res.status(403).json({
          success: false,
          message: "You do not have permission to view comments on another creator's video."
        });
      }
    }

    const creatorVideoIds = creatorVideos.map((v) => v._id);

    if (creatorVideoIds.length === 0) {
      return res.status(200).json({
        success: true,
        count: 0,
        totalCount: 0,
        page: pageNum,
        limit: limitNum,
        totalPages: 1,
        hasMore: false,
        channel: channelUser,
        videos: [],
        comments: []
      });
    }

    // 3. Build comment query strictly restricted to the authenticated creator's videos
    const query = {
      video: cleanVideoId ? new mongoose.Types.ObjectId(cleanVideoId) : { $in: creatorVideoIds }
    };

    if (typeof search === "string" && search.trim()) {
      const regex = new RegExp(escapeRegex(search.trim()), "i");
      query.text = { $regex: regex };
    }

    if (cleanType === "top-level") {
      query.parentComment = null;
    } else if (cleanType === "replies") {
      query.parentComment = { $ne: null };
    }

    const rangeDays = VALID_ANALYTICS_RANGES[cleanRange];
    if (rangeDays !== null) {
      const now = new Date();
      const todayUtcStart = startOfUtcDay(now);
      const startDate = new Date(
        todayUtcStart.getTime() - (rangeDays - 1) * 24 * 60 * 60 * 1000
      );
      query.createdAt = { $gte: startDate, $lte: now };
    }

    const sortStage = cleanSort === "oldest" ? { createdAt: 1 } : { createdAt: -1 };
    const skip = (pageNum - 1) * limitNum;

    const [totalCount, commentDocs, perVideoCommentCounts] = await Promise.all([
      Comment.countDocuments(query),
      Comment.find(query)
        .sort(sortStage)
        .skip(skip)
        .limit(limitNum)
        .populate("user", "_id username displayName avatar")
        .populate("video", "_id title thumbnailUrl videoType")
        .populate({
          path: "parentComment",
          select: "_id text user createdAt",
          populate: { path: "user", select: "_id username avatar" }
        })
        .lean(),
      Comment.aggregate([
        { $match: { video: { $in: creatorVideoIds } } },
        { $group: { _id: "$video", count: { $sum: 1 } } }
      ])
    ]);

    // 4. Attach reply counts for top-level comments on the current page
    const topLevelIds = commentDocs
      .filter((c) => !c.parentComment)
      .map((c) => c._id);

    const replyCountRows =
      topLevelIds.length > 0
        ? await Comment.aggregate([
            { $match: { parentComment: { $in: topLevelIds } } },
            { $group: { _id: "$parentComment", count: { $sum: 1 } } }
          ])
        : [];

    const replyCountMap = new Map(
      replyCountRows.map((row) => [row._id.toString(), row.count])
    );

    const countByVideoMap = new Map(
      perVideoCommentCounts.map((row) => [row._id.toString(), row.count])
    );

    const formattedComments = commentDocs.map((c) => {
      const commenter = c.user
        ? {
            _id: c.user._id,
            username: c.user.username,
            avatar: c.user.avatar
          }
        : {
            _id: null,
            username: "Deleted User",
            avatar: ""
          };

      return {
        _id: c._id,
        text: c.text,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        isReply: Boolean(c.parentComment),
        isCreatorComment: commenter._id ? commenter._id.toString() === rawUserId : false,
        repliesCount: c.parentComment ? 0 : replyCountMap.get(c._id.toString()) || 0,
        user: commenter,
        video: c.video
          ? {
              _id: c.video._id,
              title: c.video.title,
              thumbnailUrl: c.video.thumbnailUrl,
              videoType: c.video.videoType === "short" ? "short" : "normal"
            }
          : null,
        parentComment: c.parentComment
          ? {
              _id: c.parentComment._id,
              text: c.parentComment.text,
              createdAt: c.parentComment.createdAt,
              user: c.parentComment.user
                ? {
                    _id: c.parentComment.user._id,
                    username: c.parentComment.user.username,
                    avatar: c.parentComment.user.avatar
                  }
                : null
            }
          : null
      };
    });

    const totalPages = Math.max(1, Math.ceil(totalCount / limitNum));

    const videosWithCounts = creatorVideos.map((v) => ({
      _id: v._id,
      title: v.title,
      thumbnailUrl: v.thumbnailUrl,
      commentCount: countByVideoMap.get(v._id.toString()) || 0
    }));

    return res.status(200).json({
      success: true,
      count: formattedComments.length,
      totalCount,
      page: pageNum,
      limit: limitNum,
      totalPages,
      hasMore: pageNum < totalPages,
      channel: channelUser,
      videos: videosWithCounts,
      comments: formattedComments
    });
  } catch (error) {
    console.error("Studio Comments List Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while loading Creator Studio comments."
    });
  }
};

/**
 * @desc    Reply to a comment on one of the authenticated creator's videos
 * @route   POST /api/studio/comments/:commentId/reply
 * @access  Private (Video Owner Only)
 */
const replyToStudioComment = async (req, res) => {
  try {
    const rawUserId = req.user && req.user._id ? req.user._id.toString() : null;
    if (!rawUserId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required to reply to comments."
      });
    }

    const { commentId } = req.params;
    const { text } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(commentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid comment ID format."
      });
    }

    if (typeof text !== "string" || !text.trim()) {
      return res.status(400).json({
        success: false,
        message: "Reply text cannot be empty."
      });
    }

    const trimmedText = text.trim();
    if (trimmedText.length > 1000) {
      return res.status(400).json({
        success: false,
        message: "Reply text cannot exceed 1000 characters."
      });
    }

    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: "Database connection unavailable. Please try again shortly."
      });
    }

    const targetComment = await Comment.findById(commentId);
    if (!targetComment) {
      return res.status(404).json({
        success: false,
        message: "Target comment not found."
      });
    }

    const video = await Video.findById(targetComment.video)
      .select("_id title thumbnailUrl owner")
      .lean();

    if (!video) {
      return res.status(404).json({
        success: false,
        message: "Parent video not found."
      });
    }

    if (video.owner.toString() !== rawUserId) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to reply to comments on another creator's video."
      });
    }

    // Flatten replies under root parent comment consistently with public commentController
    const rootParentId = targetComment.parentComment || targetComment._id;

    const newReply = await Comment.create({
      user: rawUserId,
      video: video._id,
      text: trimmedText,
      parentComment: rootParentId
    });

    await newReply.populate("user", "_id username displayName avatar");

    // Trigger reply notification using existing notification helper
    createCommentReplyNotification(newReply, targetComment, req.user).catch((err) => {
      console.warn("Studio comment reply notification failed:", err.message);
    });

    const parentDoc =
      rootParentId.toString() === targetComment._id.toString()
        ? await Comment.findById(targetComment._id)
            .populate("user", "_id username displayName avatar")
            .select("_id text user createdAt")
            .lean()
        : await Comment.findById(rootParentId)
            .populate("user", "_id username displayName avatar")
            .select("_id text user createdAt")
            .lean();

    return res.status(201).json({
      success: true,
      message: "Reply posted successfully.",
      reply: {
        _id: newReply._id,
        text: newReply.text,
        createdAt: newReply.createdAt,
        updatedAt: newReply.updatedAt,
        isReply: true,
        isCreatorComment: true,
        repliesCount: 0,
        user: {
          _id: newReply.user._id,
          username: newReply.user.username,
          avatar: newReply.user.avatar
        },
        video: {
          _id: video._id,
          title: video.title,
          thumbnailUrl: video.thumbnailUrl
        },
        parentComment: parentDoc
          ? {
              _id: parentDoc._id,
              text: parentDoc.text,
              createdAt: parentDoc.createdAt,
              user: parentDoc.user
                ? {
                    _id: parentDoc.user._id,
                    username: parentDoc.user.username,
                    avatar: parentDoc.user.avatar
                  }
                : null
            }
          : null
      }
    });
  } catch (error) {
    console.error("Studio Reply Comment Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while posting reply."
    });
  }
};

/**
 * @desc    Delete a comment (and its replies if parent) on a creator-owned video
 * @route   DELETE /api/studio/comments/:commentId
 * @access  Private (Video Owner Only)
 */
const deleteStudioComment = async (req, res) => {
  try {
    const rawUserId = req.user && req.user._id ? req.user._id.toString() : null;
    if (!rawUserId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required to delete comments."
      });
    }

    const { commentId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(commentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid comment ID format."
      });
    }

    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: "Database connection unavailable. Please try again shortly."
      });
    }

    const comment = await Comment.findById(commentId);
    if (!comment) {
      return res.status(404).json({
        success: false,
        message: "Comment not found."
      });
    }

    const video = await Video.findById(comment.video).select("_id owner").lean();
    if (!video) {
      return res.status(404).json({
        success: false,
        message: "Parent video not found."
      });
    }

    if (video.owner.toString() !== rawUserId) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to delete comments on another creator's video."
      });
    }

    // Cascade delete replies if this comment has children (consistent with commentController.deleteComment)
    const replyDocs = await Comment.find({ parentComment: comment._id })
      .select("_id")
      .lean();
    const deletedIds = [comment._id, ...replyDocs.map((r) => r._id)];

    await Promise.all([
      Comment.deleteMany({ parentComment: comment._id }),
      Comment.findByIdAndDelete(comment._id),
      Notification.deleteMany({ comment: { $in: deletedIds } })
    ]);

    return res.status(200).json({
      success: true,
      message:
        replyDocs.length > 0
          ? `Comment and ${replyDocs.length} ${replyDocs.length === 1 ? "reply" : "replies"} deleted successfully.`
          : "Comment deleted successfully.",
      deletedCommentId: commentId,
      deletedRepliesCount: replyDocs.length,
      totalRemovedCount: deletedIds.length
    });
  } catch (error) {
    console.error("Studio Delete Comment Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while deleting comment."
    });
  }
};

module.exports = {
  getStudioDashboard,
  getStudioVideos,
  updateStudioVideo,
  deleteStudioVideo,
  getStudioAnalytics,
  getStudioComments,
  replyToStudioComment,
  deleteStudioComment
};

