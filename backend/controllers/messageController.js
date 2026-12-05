const mongoose = require("mongoose");
const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const User = require("../models/User");
const {
  isUserOnline,
  emitToUser,
  emitToConversation
} = require("../socket/socketManager");

const DEFAULT_AVATAR_URL =
  "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80";

// Simple sliding-window rate limiter per user (max 30 messages / 15 seconds)
const RATE_LIMIT_WINDOW_MS = 15000;
const RATE_LIMIT_MAX_MESSAGES = 30;
const userMessageTimestamps = new Map();

function isRateLimited(userId) {
  const key = String(userId);
  const now = Date.now();
  const recent = (userMessageTimestamps.get(key) || []).filter(
    (ts) => now - ts < RATE_LIMIT_WINDOW_MS
  );
  if (recent.length >= RATE_LIMIT_MAX_MESSAGES) {
    userMessageTimestamps.set(key, recent);
    return true;
  }
  recent.push(now);
  userMessageTimestamps.set(key, recent);
  return false;
}

function buildParticipantsKey(userIdA, userIdB) {
  return [String(userIdA), String(userIdB)].sort().join("_");
}

function sanitizeMessageText(rawText) {
  if (typeof rawText !== "string") return "";
  // Strip unsafe ASCII control characters while preserving newlines and tabs
  return rawText.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "").trim();
}

function formatPublicUser(u) {
  if (!u) return null;
  return {
    _id: u._id,
    username: u.username,
    displayName: u.displayName || u.username,
    avatar: u.avatar || DEFAULT_AVATAR_URL
  };
}

function formatPublicMessage(msg) {
  return {
    _id: msg._id,
    conversation: msg.conversation,
    sender:
      typeof msg.sender === "object" && msg.sender?.username
        ? formatPublicUser(msg.sender)
        : msg.sender,
    recipient: msg.recipient,
    text: msg.text,
    clientMessageId: msg.clientMessageId || null,
    status: msg.status,
    deliveredAt: msg.deliveredAt || null,
    seenAt: msg.seenAt || null,
    createdAt: msg.createdAt,
    updatedAt: msg.updatedAt
  };
}

/**
 * @desc    List authenticated user's conversations with unread counts
 * @route   GET /api/messages/conversations
 * @access  Private (JWT)
 */
const getConversations = async (req, res) => {
  try {
    const userId = String(req.user._id);
    const search = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase().replace(/^@+/, "") : "";

    const conversations = await Conversation.find({ participants: userId })
      .sort({ lastMessageAt: -1, updatedAt: -1 })
      .populate("participants", "_id username displayName avatar")
      .lean();

    const convIds = conversations.map((c) => c._id);
    const unreadAgg = convIds.length
      ? await Message.aggregate([
          {
            $match: {
              conversation: { $in: convIds },
              recipient: new mongoose.Types.ObjectId(userId),
              status: { $ne: "seen" }
            }
          },
          { $group: { _id: "$conversation", count: { $sum: 1 } } }
        ])
      : [];

    const unreadMap = new Map(unreadAgg.map((row) => [String(row._id), row.count]));

    let formatted = conversations
      .map((conv) => {
        const other = (conv.participants || []).find((p) => String(p._id) !== userId);
        if (!other) return null;
        return {
          _id: conv._id,
          otherParticipant: formatPublicUser(other),
          lastMessage: conv.lastMessage?.text
            ? {
                messageId: conv.lastMessage.messageId || null,
                text: conv.lastMessage.text,
                sender: conv.lastMessage.sender || null,
                createdAt: conv.lastMessage.createdAt || conv.lastMessageAt
              }
            : null,
          lastMessageAt: conv.lastMessageAt || conv.updatedAt,
          unreadCount: unreadMap.get(String(conv._id)) || 0,
          createdAt: conv.createdAt,
          updatedAt: conv.updatedAt
        };
      })
      .filter(Boolean);

    if (search) {
      formatted = formatted.filter(
        (c) =>
          c.otherParticipant.username.toLowerCase().includes(search) ||
          c.otherParticipant.displayName.toLowerCase().includes(search)
      );
    }

    return res.status(200).json({
      success: true,
      conversations: formatted
    });
  } catch (error) {
    console.error("Get Conversations Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to load conversations."
    });
  }
};

/**
 * @desc    Find or create a 1-to-1 private conversation
 * @route   POST /api/messages/conversations
 * @access  Private (JWT)
 */
const getOrCreateConversation = async (req, res) => {
  try {
    const userId = String(req.user._id);
    const { recipientId, username } = req.body || {};

    let targetUser = null;
    if (recipientId) {
      if (!mongoose.Types.ObjectId.isValid(recipientId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid recipient ID format."
        });
      }
      targetUser = await User.findById(recipientId).select("_id username displayName avatar");
    } else if (typeof username === "string" && username.trim()) {
      const normalized = username.trim().replace(/^@+/, "").toLowerCase();
      targetUser = await User.findOne({ username: normalized }).select("_id username displayName avatar");
    } else {
      return res.status(400).json({
        success: false,
        message: "Please provide a recipientId or username."
      });
    }

    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: "Recipient user not found."
      });
    }

    if (String(targetUser._id) === userId) {
      return res.status(400).json({
        success: false,
        message: "You cannot start a direct message conversation with yourself."
      });
    }

    const participantsKey = buildParticipantsKey(userId, targetUser._id);
    let conversation = await Conversation.findOne({ participantsKey })
      .populate("participants", "_id username displayName avatar");

    let created = false;
    if (!conversation) {
      try {
        conversation = await Conversation.create({
          participants: [userId, targetUser._id],
          participantsKey,
          lastMessageAt: new Date()
        });
        await conversation.populate("participants", "_id username displayName avatar");
        created = true;
      } catch (err) {
        if (err && err.code === 11000) {
          conversation = await Conversation.findOne({ participantsKey })
            .populate("participants", "_id username displayName avatar");
        } else {
          throw err;
        }
      }
    }

    const unreadCount = await Message.countDocuments({
      conversation: conversation._id,
      recipient: userId,
      status: { $ne: "seen" }
    });

    const other = (conversation.participants || []).find((p) => String(p._id) !== userId) || targetUser;

    return res.status(created ? 201 : 200).json({
      success: true,
      conversation: {
        _id: conversation._id,
        otherParticipant: formatPublicUser(other),
        lastMessage: conversation.lastMessage?.text ? conversation.lastMessage : null,
        lastMessageAt: conversation.lastMessageAt || conversation.updatedAt,
        unreadCount,
        createdAt: conversation.createdAt,
        updatedAt: conversation.updatedAt
      }
    });
  } catch (error) {
    console.error("Get/Create Conversation Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to start conversation."
    });
  }
};

/**
 * @desc    Get paginated message history for a conversation
 * @route   GET /api/messages/conversations/:conversationId/messages
 * @access  Private (JWT, participant only)
 */
const getConversationMessages = async (req, res) => {
  try {
    const userId = String(req.user._id);
    const { conversationId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID format."
      });
    }

    const conversation = await Conversation.findById(conversationId)
      .populate("participants", "_id username displayName avatar")
      .lean();

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found."
      });
    }

    const isParticipant = (conversation.participants || []).some(
      (p) => String(p._id) === userId
    );
    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to access this conversation."
      });
    }

    const parsedPage = Math.max(1, parseInt(req.query.page, 10) || 1);
    const parsedLimit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 30));
    const skip = (parsedPage - 1) * parsedLimit;

    // Mark any 'sent' messages to this user as 'delivered' upon fetch
    const now = new Date();
    await Message.updateMany(
      {
        conversation: conversationId,
        recipient: userId,
        status: "sent"
      },
      {
        $set: { status: "delivered", deliveredAt: now }
      }
    );

    const [totalCount, rawMessages] = await Promise.all([
      Message.countDocuments({ conversation: conversationId }),
      Message.find({ conversation: conversationId })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parsedLimit)
        .populate("sender", "_id username displayName avatar")
        .lean()
    ]);

    const totalPages = Math.max(1, Math.ceil(totalCount / parsedLimit));
    // Return chronological order for display inside the chat window
    const messages = rawMessages.reverse().map(formatPublicMessage);

    return res.status(200).json({
      success: true,
      messages,
      pagination: {
        page: parsedPage,
        limit: parsedLimit,
        totalCount,
        totalPages,
        hasMore: parsedPage < totalPages
      }
    });
  } catch (error) {
    console.error("Get Conversation Messages Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to load messages."
    });
  }
};

/**
 * @desc    Send a text message in a conversation
 * @route   POST /api/messages/conversations/:conversationId/messages
 * @access  Private (JWT, participant only)
 */
const sendMessage = async (req, res) => {
  try {
    const userId = String(req.user._id);
    const { conversationId } = req.params;
    const { text, clientMessageId } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID format."
      });
    }

    if (isRateLimited(userId)) {
      return res.status(429).json({
        success: false,
        message: "You are sending messages too quickly. Please wait a moment."
      });
    }

    const sanitized = sanitizeMessageText(text);
    if (!sanitized) {
      return res.status(400).json({
        success: false,
        message: "Message text cannot be empty."
      });
    }

    if (sanitized.length > 2000) {
      return res.status(400).json({
        success: false,
        message: "Message cannot exceed 2000 characters."
      });
    }

    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found."
      });
    }

    const isParticipant = conversation.participants.some((p) => String(p) === userId);
    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to send messages in this conversation."
      });
    }

    const recipientId = conversation.participants.find((p) => String(p) !== userId);
    const cleanClientId =
      typeof clientMessageId === "string" && clientMessageId.trim()
        ? clientMessageId.trim().slice(0, 100)
        : undefined;

    // Deduplicate if client retries with the same clientMessageId
    if (cleanClientId) {
      const existingMsg = await Message.findOne({
        conversation: conversationId,
        sender: userId,
        clientMessageId: cleanClientId
      }).populate("sender", "_id username displayName avatar");

      if (existingMsg) {
        return res.status(200).json({
          success: true,
          deduplicated: true,
          message: formatPublicMessage(existingMsg)
        });
      }
    }

    const recipientOnline = isUserOnline(recipientId);
    const now = new Date();

    let createdMessage;
    try {
      createdMessage = await Message.create({
        conversation: conversationId,
        sender: userId,
        recipient: recipientId,
        text: sanitized,
        ...(cleanClientId ? { clientMessageId: cleanClientId } : {}),
        status: recipientOnline ? "delivered" : "sent",
        deliveredAt: recipientOnline ? now : null
      });
    } catch (err) {
      if (err && err.code === 11000 && cleanClientId) {
        const dup = await Message.findOne({
          conversation: conversationId,
          sender: userId,
          clientMessageId: cleanClientId
        }).populate("sender", "_id username displayName avatar");
        if (dup) {
          return res.status(200).json({
            success: true,
            deduplicated: true,
            message: formatPublicMessage(dup)
          });
        }
      }
      throw err;
    }

    await createdMessage.populate("sender", "_id username displayName avatar");

    conversation.lastMessage = {
      messageId: createdMessage._id,
      text: sanitized,
      sender: userId,
      createdAt: createdMessage.createdAt
    };
    conversation.lastMessageAt = createdMessage.createdAt;
    await conversation.save();

    const formatted = formatPublicMessage(createdMessage);

    // Emit real-time events to conversation room + both participants' user rooms
    emitToConversation(conversationId, "message:new", formatted);
    emitToUser(recipientId, "message:new", formatted);
    emitToUser(userId, "conversation:updated", {
      conversationId: String(conversation._id),
      lastMessage: conversation.lastMessage,
      lastMessageAt: conversation.lastMessageAt
    });
    emitToUser(recipientId, "conversation:updated", {
      conversationId: String(conversation._id),
      lastMessage: conversation.lastMessage,
      lastMessageAt: conversation.lastMessageAt
    });

    return res.status(201).json({
      success: true,
      message: formatted
    });
  } catch (error) {
    console.error("Send Message Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to send message."
    });
  }
};

/**
 * @desc    Mark all incoming messages in a conversation as seen
 * @route   PATCH /api/messages/conversations/:conversationId/read
 * @access  Private (JWT, participant only)
 */
const markConversationAsRead = async (req, res) => {
  try {
    const userId = String(req.user._id);
    const { conversationId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID format."
      });
    }

    const conversation = await Conversation.findById(conversationId).lean();
    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found."
      });
    }

    const isParticipant = (conversation.participants || []).some(
      (p) => String(p) === userId
    );
    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to mark this conversation as read."
      });
    }

    const now = new Date();
    const updateRes = await Message.updateMany(
      {
        conversation: conversationId,
        recipient: userId,
        status: { $ne: "seen" }
      },
      {
        $set: {
          status: "seen",
          seenAt: now
        }
      }
    );

    const otherParticipantId = (conversation.participants || []).find(
      (p) => String(p) !== userId
    );

    if (updateRes.modifiedCount > 0) {
      const receiptPayload = {
        conversationId: String(conversationId),
        seenBy: userId,
        seenAt: now.toISOString()
      };
      emitToConversation(conversationId, "messages:seen", receiptPayload);
      if (otherParticipantId) {
        emitToUser(otherParticipantId, "messages:seen", receiptPayload);
      }
      emitToUser(userId, "unread:refresh", { conversationId: String(conversationId) });
    }

    return res.status(200).json({
      success: true,
      markedCount: updateRes.modifiedCount || 0
    });
  } catch (error) {
    console.error("Mark Conversation Read Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to mark messages as read."
    });
  }
};

/**
 * @desc    Get total unread direct message count for authenticated user
 * @route   GET /api/messages/unread-count
 * @access  Private (JWT)
 */
const getUnreadCount = async (req, res) => {
  try {
    const userId = String(req.user._id);
    const unreadCount = await Message.countDocuments({
      recipient: userId,
      status: { $ne: "seen" }
    });

    return res.status(200).json({
      success: true,
      unreadCount
    });
  } catch (error) {
    console.error("Get Unread DM Count Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch unread message count."
    });
  }
};

module.exports = {
  getConversations,
  getOrCreateConversation,
  getConversationMessages,
  sendMessage,
  markConversationAsRead,
  getUnreadCount
};

