const mongoose = require("mongoose");
const Subscription = require("../models/Subscription");
const User = require("../models/User");
const Video = require("../models/Video");

/**
 * @desc    Get subscriber count and authenticated user's subscription status for a channel
 * @route   GET /api/subscriptions/:channelId
 * @access  Public (Optional JWT)
 */
const getSubscriptionStatus = async (req, res) => {
  const { channelId } = req.params;
  const userId = req.user && req.user._id;

  // 1. Validate channelId format
  if (!mongoose.Types.ObjectId.isValid(channelId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid channel ID format."
    });
  }

  try {
    // 2. Verify channel/creator exists
    const channelUser = await User.findById(channelId).select("_id username");
    if (!channelUser) {
      return res.status(404).json({
        success: false,
        message: "Channel not found."
      });
    }

    // 3. Count total subscribers
    const subscriberCount = await Subscription.countDocuments({ channel: channelId });

    // 4. Check whether authenticated caller is subscribed
    let isSubscribed = false;
    if (userId) {
      const userSub = await Subscription.findOne({
        subscriber: userId,
        channel: channelId
      });
      isSubscribed = Boolean(userSub);
    }

    return res.status(200).json({
      success: true,
      subscriberCount,
      isSubscribed
    });
  } catch (error) {
    console.error("Get Subscription Status Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while fetching subscription status."
    });
  }
};

/**
 * @desc    Subscribe to a creator channel
 * @route   POST /api/subscriptions/:channelId
 * @access  Private (Requires JWT)
 */
const subscribe = async (req, res) => {
  const { channelId } = req.params;
  const userId = req.user && req.user._id;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required to subscribe."
    });
  }

  // 1. Validate channelId format
  if (!mongoose.Types.ObjectId.isValid(channelId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid channel ID format."
    });
  }

  // 2. Prevent self-subscription
  if (userId.toString() === channelId.toString()) {
    return res.status(400).json({
      success: false,
      message: "You cannot subscribe to your own channel."
    });
  }

  try {
    // 3. Verify channel exists
    const channelUser = await User.findById(channelId);
    if (!channelUser) {
      return res.status(404).json({
        success: false,
        message: "Channel not found."
      });
    }

    // 4. Check for existing subscription
    const existing = await Subscription.findOne({
      subscriber: userId,
      channel: channelId
    });

    if (existing) {
      const subscriberCount = await Subscription.countDocuments({ channel: channelId });
      return res.status(400).json({
        success: false,
        isSubscribed: true,
        subscriberCount,
        message: "You are already subscribed to this channel."
      });
    }

    // 5. Create subscription record (handling duplicate key code 11000 defensively)
    try {
      await Subscription.create({
        subscriber: userId,
        channel: channelId
      });
    } catch (createErr) {
      if (createErr.code !== 11000) {
        throw createErr;
      }
    }

    // 6. Calculate updated subscriber count and synchronize User model
    const subscriberCount = await Subscription.countDocuments({ channel: channelId });
    await User.findByIdAndUpdate(channelId, { subscribersCount: subscriberCount });

    return res.status(200).json({
      success: true,
      isSubscribed: true,
      subscriberCount,
      message: "Subscribed successfully."
    });
  } catch (error) {
    console.error("Subscribe Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while subscribing."
    });
  }
};

/**
 * @desc    Unsubscribe from a creator channel
 * @route   DELETE /api/subscriptions/:channelId
 * @access  Private (Requires JWT)
 */
const unsubscribe = async (req, res) => {
  const { channelId } = req.params;
  const userId = req.user && req.user._id;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required to unsubscribe."
    });
  }

  // 1. Validate channelId format
  if (!mongoose.Types.ObjectId.isValid(channelId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid channel ID format."
    });
  }

  // 2. Prevent self-unsubscription
  if (userId.toString() === channelId.toString()) {
    return res.status(400).json({
      success: false,
      message: "You cannot unsubscribe from your own channel."
    });
  }

  try {
    // 3. Verify channel exists
    const channelUser = await User.findById(channelId);
    if (!channelUser) {
      return res.status(404).json({
        success: false,
        message: "Channel not found."
      });
    }

    // 4. Find and delete subscription record
    const existing = await Subscription.findOne({
      subscriber: userId,
      channel: channelId
    });

    if (!existing) {
      const subscriberCount = await Subscription.countDocuments({ channel: channelId });
      return res.status(400).json({
        success: false,
        isSubscribed: false,
        subscriberCount,
        message: "You are not subscribed to this channel."
      });
    }

    await Subscription.findByIdAndDelete(existing._id);

    // 5. Calculate updated subscriber count and synchronize User model
    const subscriberCount = await Subscription.countDocuments({ channel: channelId });
    await User.findByIdAndUpdate(channelId, { subscribersCount: subscriberCount });

    return res.status(200).json({
      success: true,
      isSubscribed: false,
      subscriberCount,
      message: "Unsubscribed successfully."
    });
  } catch (error) {
    console.error("Unsubscribe Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while unsubscribing."
    });
  }
};

/**
 * @desc    Get all channels followed by the authenticated user
 * @route   GET /api/subscriptions/channels
 * @access  Private (Requires JWT)
 */
const getSubscribedChannels = async (req, res) => {
  try {
    const userId = req.user && req.user._id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required to retrieve subscribed channels."
      });
    }

    const subscriptions = await Subscription.find({ subscriber: userId })
      .sort({ createdAt: -1 })
      .populate({
        path: "channel",
        select: "_id username displayName avatar channelDescription subscribersCount"
      });

    // Filter out deleted channels safely
    const validChannels = subscriptions
      .filter((sub) => sub.channel !== null && sub.channel !== undefined)
      .map((sub) => {
        const ch = sub.channel.toObject ? sub.channel.toObject() : sub.channel;
        return {
          ...ch,
          subscribedAt: sub.createdAt
        };
      });

    return res.status(200).json({
      success: true,
      count: validChannels.length,
      channels: validChannels
    });
  } catch (error) {
    console.error("Get Subscribed Channels Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while fetching subscribed channels."
    });
  }
};

/**
 * @desc    Get videos uploaded by channels the authenticated user subscribes to
 * @route   GET /api/subscriptions/feed
 * @access  Private (Requires JWT)
 */
const getSubscriptionsFeed = async (req, res) => {
  try {
    const userId = req.user && req.user._id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required to view subscription feed."
      });
    }

    // 1. Retrieve all channel IDs subscribed to by user
    const subscriptions = await Subscription.find({ subscriber: userId }).select("channel");
    const channelIds = subscriptions
      .map((sub) => sub.channel)
      .filter((ch) => ch !== null && ch !== undefined);

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    // Optional channel filter
    const { channelId } = req.query;
    if (typeof channelId === "string" && channelId.trim() && channelId !== "all") {
      if (!mongoose.Types.ObjectId.isValid(channelId.trim())) {
        return res.status(400).json({
          success: false,
          message: "Invalid channel ID format."
        });
      }
      const isFollowed = channelIds.some((id) => id.toString() === channelId.trim());
      if (!isFollowed) {
        return res.status(200).json({
          success: true,
          count: 0,
          totalCount: 0,
          page,
          limit,
          totalPages: 0,
          hasMore: false,
          videos: []
        });
      }
    }

    // If user subscribes to 0 channels, return clean empty list
    if (channelIds.length === 0) {
      return res.status(200).json({
        success: true,
        count: 0,
        totalCount: 0,
        page,
        limit,
        totalPages: 0,
        hasMore: false,
        videos: []
      });
    }

    const feedQuery =
      typeof channelId === "string" && channelId.trim() && channelId !== "all"
        ? { owner: channelId.trim() }
        : { owner: { $in: channelIds } };

    // 2. Fetch paginated videos uploaded by followed channels, newest first
    const [videos, totalCount] = await Promise.all([
      Video.find(feedQuery)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate({
          path: "owner",
          select: "username displayName avatar subscribersCount"
        }),
      Video.countDocuments(feedQuery)
    ]);

    const totalPages = Math.ceil(totalCount / limit);
    const hasMore = skip + videos.length < totalCount;

    return res.status(200).json({
      success: true,
      count: videos.length,
      totalCount,
      page,
      limit,
      totalPages,
      hasMore,
      videos
    });
  } catch (error) {
    console.error("Get Subscriptions Feed Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while fetching subscriptions feed."
    });
  }
};

module.exports = {
  getSubscriptionStatus,
  subscribe,
  unsubscribe,
  getSubscribedChannels,
  getSubscriptionsFeed
};

