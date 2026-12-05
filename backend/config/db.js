const mongoose = require("mongoose");
const dns = require("dns");

// Fallback to Google Public DNS to avoid Windows querySrv ECONNREFUSED with MongoDB Atlas
try {
  dns.setServers(["8.8.8.8", "8.8.4.4"]);
} catch (dnsErr) {
  // If unable to override DNS servers, continue with system defaults
}

// Ensure lifecycle listeners are registered only once
let isListenersRegistered = false;

/**
 * Connect to MongoDB Atlas using Mongoose
 */
const connectDB = async () => {
  // 1. Prevent duplicate connections if already connected
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  const mongoURI = process.env.MONGODB_URI;

  if (!mongoURI) {
    console.error("MongoDB Connection Error: MONGODB_URI is not defined in environment variables.");
    process.exit(1);
  }

  // 2. Register lifecycle event listeners
  if (!isListenersRegistered) {
    mongoose.connection.on("connected", () => {
      console.log("[MongoDB] Connection state: Connected.");
    });

    mongoose.connection.on("disconnected", () => {
      console.warn("[MongoDB] Connection state: Disconnected.");
    });

    mongoose.connection.on("error", (err) => {
      console.error("[MongoDB] Connection error event:", err.message);
      if (err.message.includes("SSL") || err.message.includes("tlsv1 alert internal error")) {
        console.error(
          "[MongoDB Diagnosis] TLS Handshake Rejected (SSL alert 80). MongoDB Atlas blocks connections when your current IP is not in Network Access. Please verify IP whitelist in the Atlas dashboard."
        );
      }
    });

    isListenersRegistered = true;
  }

  // 3. Connect with robust timeout and pool options
  try {
    const conn = await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: 8000,
      socketTimeoutMS: 45000,
      maxPoolSize: 10
    });
    console.log(`MongoDB Connected Successfully: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    console.error(`MongoDB Connection Error: ${error.message}`);
    if (error.message.includes("SSL") || error.message.includes("tlsv1 alert internal error")) {
      console.error(
        "[MongoDB Diagnosis] TLS Handshake Rejected (SSL alert 80). MongoDB Atlas refused the TLS handshake. Check Atlas Network Access to verify your current public IP is allowed (or allow 0.0.0.0/0 for development)."
      );
    }
    throw error;
  }
};

module.exports = connectDB;
