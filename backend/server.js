// 1. Load environment variables before any other module is imported
const path = require("path");
const dotenv = require("dotenv");
dotenv.config({ path: path.join(__dirname, ".env") });
dotenv.config();

const http = require("http");
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const connectDB = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const videoRoutes = require("./routes/videoRoutes");
const likeRoutes = require("./routes/likeRoutes");
const commentRoutes = require("./routes/commentRoutes");
const subscriptionRoutes = require("./routes/subscriptionRoutes");
const watchHistoryRoutes = require("./routes/watchHistoryRoutes");
const playlistRoutes = require("./routes/playlistRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const studioRoutes = require("./routes/studioRoutes");
const messageRoutes = require("./routes/messageRoutes");
const moderationRoutes = require("./routes/moderationRoutes");
const downloadRoutes = require("./routes/downloadRoutes");
const { initSocket } = require("./socket/socketManager");
const { getTranslationDiagnostics } = require("./utils/translationService");
const { getRateLimiterDiagnostics } = require("./utils/commentModerationUtils");

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());

// Helper function to map Mongoose connection states to readable text
const getDbStatus = () => {
  const states = {
    0: "Disconnected",
    1: "Connected",
    2: "Connecting",
    3: "Disconnecting"
  };
  return states[mongoose.connection.readyState] || "Unknown";
};

// Health check endpoint (includes safe non-secret service diagnostics)
app.get("/api/health", async (req, res) => {
  const isDbConnected = mongoose.connection.readyState === 1;
  const rateLimiter = await getRateLimiterDiagnostics().catch(() => ({
    backend: "memory-fallback",
    redisConfigured: false,
    redisHealthy: false
  }));

  res.status(isDbConnected ? 200 : 503).json({
    status: isDbConnected ? "OK" : "Service Unavailable",
    message: "YouTube Clone Backend API Health Check",
    database: {
      status: getDbStatus(),
      readyState: mongoose.connection.readyState
    },
    services: {
      translation: getTranslationDiagnostics(),
      moderation: rateLimiter
    },
    uptime: `${Math.floor(process.uptime())} seconds`,
    timestamp: new Date().toISOString()
  });
});

// Authentication routes
app.use("/api/auth", authRoutes);

// Video routes
app.use("/api/videos", videoRoutes);

// Like routes
app.use("/api/likes", likeRoutes);

// Comment routes
app.use("/api/comments", commentRoutes);

// Subscription routes
app.use("/api/subscriptions", subscriptionRoutes);

// Watch History routes
app.use("/api/history", watchHistoryRoutes);

// Playlist routes
app.use("/api/playlists", playlistRoutes);

// Notification routes
app.use("/api/notifications", notificationRoutes);

// Creator Studio routes
app.use("/api/studio", studioRoutes);

// Direct Messaging routes
app.use("/api/messages", messageRoutes);

// Administrator Moderation routes
app.use("/api/moderation", moderationRoutes);

// Subscription-Based Video Download Management routes
app.use("/api/downloads", downloadRoutes);

// Root welcome route
app.get("/", (req, res) => {
  res.send("YouTube Clone Backend API is running!");
});

// Return structured JSON for malformed JSON bodies or unexpected uncaught middleware errors
app.use((err, req, res, next) => {
  if (err && err.type === "entity.parse.failed") {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON payload."
    });
  }
  console.error("Unhandled Express Error:", err?.message || err);
  return res.status(err?.status || 500).json({
    success: false,
    message: err?.message || "Internal server error."
  });
});

// Default to PORT 5000 if not specified in environment
const PORT = process.env.PORT || 5000;

// Start Express + Socket.IO server and connect to MongoDB Atlas with auto-retry
const server = http.createServer(app);
initSocket(server, process.env.CLIENT_ORIGIN || "*");

const startServer = async () => {
  server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });

  const tryConnect = async () => {
    try {
      await connectDB();
    } catch (error) {
      console.log("[MongoDB] Connection pending Atlas IP whitelist. Auto-retrying in 10s...");
      setTimeout(tryConnect, 10000);
    }
  };

  tryConnect();
};

startServer();

