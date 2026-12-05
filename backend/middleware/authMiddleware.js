const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/User");

/**
 * Extract and validate Bearer token string from Authorization header
 */
const extractBearerToken = (req) => {
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer ")
  ) {
    const rawToken = req.headers.authorization.split(" ")[1];
    if (
      rawToken &&
      typeof rawToken === "string" &&
      rawToken.trim() &&
      rawToken !== "null" &&
      rawToken !== "undefined"
    ) {
      return rawToken.trim();
    }
  }
  return null;
};

/**
 * Authentication Middleware
 * Protects private routes by verifying JWT in the Authorization header.
 */
const protect = async (req, res, next) => {
  const token = extractBearerToken(req);

  // 1. Missing or malformed placeholder token
  if (!token) {
    return res.status(401).json({
      success: false,
      code: "NO_TOKEN",
      message: "Access denied. No authentication token provided."
    });
  }

  // 2. Verify JWT signature & expiration independently from DB lookup
  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({
        success: false,
        code: "TOKEN_EXPIRED",
        message: "Your session has expired. Please log in again."
      });
    }

    return res.status(401).json({
      success: false,
      code: "INVALID_TOKEN",
      message: "Invalid token. Authorization denied."
    });
  }

  if (!decoded || !decoded.id || !mongoose.Types.ObjectId.isValid(decoded.id)) {
    return res.status(401).json({
      success: false,
      code: "INVALID_TOKEN",
      message: "Invalid token. Authorization denied."
    });
  }

  // 3. Do NOT return 401 when MongoDB is disconnected — return 503 so valid client sessions aren't wiped
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      success: false,
      code: "DB_UNAVAILABLE",
      message: "Database connection unavailable. Please try again shortly."
    });
  }

  // 4. Fetch user without password
  try {
    const user = await User.findById(decoded.id).select("-password");

    if (!user) {
      return res.status(401).json({
        success: false,
        code: "USER_NOT_FOUND",
        message: "User belonging to this token no longer exists."
      });
    }

    req.user = user;
    next();
  } catch (dbError) {
    console.error("Auth Middleware DB Error:", dbError.message);
    return res.status(503).json({
      success: false,
      code: "DB_ERROR",
      message: "Database error occurred while verifying your session."
    });
  }
};

/**
 * Optional Authentication Middleware
 * Checks for a Bearer token if present. If present and valid, attaches req.user.
 * If absent, expired, or invalid, continues execution with req.user = null without throwing a 401 error.
 */
const optionalProtect = async (req, res, next) => {
  const token = extractBearerToken(req);

  if (!token) {
    req.user = null;
    return next();
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (
      !decoded ||
      !decoded.id ||
      !mongoose.Types.ObjectId.isValid(decoded.id) ||
      mongoose.connection.readyState !== 1
    ) {
      req.user = null;
      return next();
    }

    const user = await User.findById(decoded.id).select("-password");
    req.user = user || null;
  } catch (error) {
    // If token is invalid or expired, continue as guest
    req.user = null;
  }

  return next();
};

/**
 * Administrator Role Middleware
 * Must be placed after protect(). Verifies req.user.role === "admin".
 */
const requireAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      code: "NO_TOKEN",
      message: "Authentication required."
    });
  }

  if (req.user.role !== "admin") {
    return res.status(403).json({
      success: false,
      code: "ADMIN_REQUIRED",
      message: "Administrator permissions are required for this action."
    });
  }

  return next();
};

module.exports = {
  protect,
  optionalProtect,
  requireAdmin
};

