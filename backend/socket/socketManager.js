const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/User");
const Conversation = require("../models/Conversation");

let ioInstance = null;
// Map<userId, Set<socketId>>
const onlineUsers = new Map();

function isUserOnline(userId) {
  const set = onlineUsers.get(String(userId));
  return Boolean(set && set.size > 0);
}

function getIO() {
  return ioInstance;
}

function emitToUser(userId, event, payload) {
  if (!ioInstance || !userId) return;
  ioInstance.to(`user:${String(userId)}`).emit(event, payload);
}

function emitToConversation(conversationId, event, payload) {
  if (!ioInstance || !conversationId) return;
  ioInstance.to(`conv:${String(conversationId)}`).emit(event, payload);
}

function extractSocketToken(socket) {
  const authToken = socket.handshake?.auth?.token;
  if (typeof authToken === "string" && authToken.trim()) {
    return authToken.replace(/^Bearer\s+/i, "").trim();
  }
  const headerAuth = socket.handshake?.headers?.authorization;
  if (typeof headerAuth === "string" && headerAuth.startsWith("Bearer ")) {
    return headerAuth.slice(7).trim();
  }
  return null;
}

function initSocket(httpServer, corsOrigins) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: corsOrigins || "*",
      methods: ["GET", "POST", "PATCH"],
      credentials: true
    }
  });

  // Authenticate every socket handshake with existing JWT_SECRET
  ioInstance.use(async (socket, next) => {
    try {
      const token = extractSocketToken(socket);
      if (!token || token === "null" || token === "undefined") {
        return next(new Error("Authentication required."));
      }

      let decoded;
      try {
        decoded = jwt.verify(token, process.env.JWT_SECRET);
      } catch {
        return next(new Error("Invalid or expired authentication token."));
      }

      if (!decoded?.id || !mongoose.Types.ObjectId.isValid(decoded.id)) {
        return next(new Error("Invalid authentication token."));
      }

      if (mongoose.connection.readyState !== 1) {
        return next(new Error("Database unavailable."));
      }

      const user = await User.findById(decoded.id).select("_id username displayName avatar");
      if (!user) {
        return next(new Error("User not found."));
      }

      socket.user = {
        _id: String(user._id),
        username: user.username,
        displayName: user.displayName || user.username,
        avatar: user.avatar
      };
      return next();
    } catch (err) {
      return next(new Error("Socket authentication failed."));
    }
  });

  ioInstance.on("connection", (socket) => {
    const userId = socket.user._id;

    if (!onlineUsers.has(userId)) {
      onlineUsers.set(userId, new Set());
    }
    onlineUsers.get(userId).add(socket.id);
    socket.join(`user:${userId}`);

    // Join a specific conversation room ONLY if user is a participant
    socket.on("conversation:join", async (conversationId, ack) => {
      try {
        if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) {
          if (typeof ack === "function") ack({ success: false, message: "Invalid conversation ID." });
          return;
        }

        const conv = await Conversation.findById(conversationId).select("participants").lean();
        if (!conv) {
          if (typeof ack === "function") ack({ success: false, message: "Conversation not found." });
          return;
        }

        const isParticipant = conv.participants.some((p) => String(p) === userId);
        if (!isParticipant) {
          if (typeof ack === "function") ack({ success: false, message: "Access denied to this conversation." });
          return;
        }

        socket.join(`conv:${String(conversationId)}`);
        if (typeof ack === "function") ack({ success: true });
      } catch (err) {
        if (typeof ack === "function") ack({ success: false, message: "Failed to join conversation." });
      }
    });

    socket.on("conversation:leave", (conversationId) => {
      if (conversationId) {
        socket.leave(`conv:${String(conversationId)}`);
      }
    });

    socket.on("disconnect", () => {
      const set = onlineUsers.get(userId);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) {
          onlineUsers.delete(userId);
        }
      }
    });
  });

  return ioInstance;
}

module.exports = {
  initSocket,
  getIO,
  isUserOnline,
  emitToUser,
  emitToConversation
};

