const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { OAuth2Client } = require("google-auth-library");
const User = require("../models/User");
const Subscription = require("../models/Subscription");
const {
  normalizeUsername,
  validateUsername,
  validateDisplayName,
  generateUniqueUsername
} = require("../utils/usernameUtils");

const googleOAuthClient = new OAuth2Client();

const DEFAULT_AVATAR_URL =
  "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80";

/**
 * Generate JSON Web Token
 * @param {string} id - User MongoDB ObjectId
 * @returns {string} Signed JWT
 */
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d"
  });
};

/**
 * Map MongoDB E11000 duplicate-key errors to user-friendly 400 responses.
 */
const getDuplicateKeyMessage = (error) => {
  if (!error || error.code !== 11000) return null;
  const keyPattern = error.keyPattern || {};
  const msg = String(error.message || "");
  if (keyPattern.username || msg.includes("username")) {
    return "Username is already taken. Please choose another.";
  }
  if (keyPattern.email || msg.includes("email")) {
    return "An account with this email already exists.";
  }
  return "An account with these details already exists.";
};

/**
 * @desc    Register a new user
 * @route   POST /api/auth/register
 * @access  Public
 */
const register = async (req, res) => {
  try {
    const { username, displayName, email, password } = req.body || {};

    // 1. Input presence & type validation
    if (
      typeof username !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      !username.trim() ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide username, email, and password."
      });
    }

    const usernameCheck = validateUsername(username);
    if (!usernameCheck.valid) {
      return res.status(400).json({
        success: false,
        message: usernameCheck.message
      });
    }

    const trimmedUsername = usernameCheck.username;
    const displayNameCheck = validateDisplayName(displayName, trimmedUsername);
    if (!displayNameCheck.valid) {
      return res.status(400).json({
        success: false,
        message: displayNameCheck.message
      });
    }

    const trimmedEmail = email.trim().toLowerCase();

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailRegex.test(trimmedEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address."
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters long."
      });
    }

    // 3. Check for existing username or email in database
    console.log("[Auth Diagnostic] Register Stage 1: Checking for existing user in MongoDB...");
    const existingUser = await User.findOne({
      $or: [{ email: trimmedEmail }, { username: trimmedUsername }]
    });

    if (existingUser) {
      if (existingUser.email === trimmedEmail) {
        return res.status(400).json({
          success: false,
          message: "An account with this email already exists."
        });
      }
      if (existingUser.username === trimmedUsername) {
        return res.status(400).json({
          success: false,
          message: "Username is already taken. Please choose another."
        });
      }
    }

    // 4. Hash password with bcryptjs
    console.log("[Auth Diagnostic] Register Stage 2: Hashing password with bcrypt...");
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // 5. Create user in MongoDB
    console.log("[Auth Diagnostic] Register Stage 3: Saving user to MongoDB...");
    const newUser = await User.create({
      username: trimmedUsername,
      displayName: displayNameCheck.displayName,
      email: trimmedEmail,
      password: hashedPassword
    });

    // 6. Generate JWT token
    console.log("[Auth Diagnostic] Register Stage 4: Generating JWT token...");
    const token = generateToken(newUser._id);
    console.log("[Auth Diagnostic] Register Complete: Success.");

    // 7. Send response (omitting password hash)
    return res.status(201).json({
      success: true,
      message: "User registered successfully.",
      token,
      user: {
        _id: newUser._id,
        username: newUser.username,
        displayName: newUser.displayName || newUser.username,
        email: newUser.email,
        avatar: newUser.avatar,
        channelDescription: newUser.channelDescription,
        subscribersCount: newUser.subscribersCount,
        createdAt: newUser.createdAt
      }
    });
  } catch (error) {
    const dupMsg = getDuplicateKeyMessage(error);
    if (dupMsg) {
      return res.status(400).json({
        success: false,
        message: dupMsg
      });
    }
    console.error("[Auth Diagnostic] Register Error:", error.message);
    if (error.message.includes("SSL") || error.message.includes("tlsv1 alert internal error")) {
      console.error(
        "[Auth Diagnostic Alert] MongoDB Atlas SSL/TLS Handshake Rejected. Check if your current IP is whitelisted in Atlas Network Access."
      );
    }
    return res.status(500).json({
      success: false,
      message: "Server error occurred during registration. Please try again later."
    });
  }
};

/**
 * @desc    Login existing user
 * @route   POST /api/auth/login
 * @access  Public
 */
const login = async (req, res) => {
  try {
    const { email, identifier, password } = req.body || {};
    const rawIdentifier = typeof identifier === "string" ? identifier : email;

    // 1. Validation
    if (
      typeof rawIdentifier !== "string" ||
      typeof password !== "string" ||
      !rawIdentifier.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide both email/username and password."
      });
    }

    const trimmedIdentifier = rawIdentifier.trim().toLowerCase();
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedIdentifier);
    const normalizedHandle = normalizeUsername(trimmedIdentifier.replace(/^@+/, ""));

    // 2. Database lookup
    console.log("[Auth Diagnostic] Login Stage 1: Looking up user in MongoDB Atlas...");
    if (mongoose.connection.readyState !== 1) {
      console.warn(`[Auth Diagnostic] Warning: MongoDB readyState is ${mongoose.connection.readyState} (0=disconnected, 1=connected, 2=connecting)`);
    }

    const user = await User.findOne(
      isEmail ? { email: trimmedIdentifier } : { username: normalizedHandle }
    );
    if (!user) {
      console.log("[Auth Diagnostic] Login Stage 1: Query completed. User not found.");
      return res.status(401).json({
        success: false,
        message: "Invalid email or password."
      });
    }

    if (!user.password) {
      return res.status(401).json({
        success: false,
        message: "This account uses Google Sign-In. Please continue with Google."
      });
    }

    console.log("[Auth Diagnostic] Login Stage 1: User found. Stage 2: Comparing password with bcrypt...");

    // 3. Compare passwords with bcrypt
    const isPasswordMatch = await bcrypt.compare(password, user.password);
    if (!isPasswordMatch) {
      console.log("[Auth Diagnostic] Login Stage 2: Password comparison finished (invalid password).");
      return res.status(401).json({
        success: false,
        message: "Invalid email or password."
      });
    }

    console.log("[Auth Diagnostic] Login Stage 2: Password verified. Stage 3: Generating JWT token...");

    // 4. Generate JWT token
    const token = generateToken(user._id);
    console.log("[Auth Diagnostic] Login Stage 3: JWT token generated successfully.");

    // 5. Send response (omitting password hash)
    return res.status(200).json({
      success: true,
      message: "Logged in successfully.",
      token,
      user: {
        _id: user._id,
        username: user.username,
        displayName: user.displayName || user.username,
        email: user.email,
        avatar: user.avatar,
        channelDescription: user.channelDescription,
        subscribersCount: user.subscribersCount,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    console.error("[Auth Diagnostic] Login Failure:", error.message);
    if (error.message.includes("SSL") || error.message.includes("tlsv1 alert internal error")) {
      console.error(
        "[Auth Diagnostic Alert] MongoDB Atlas SSL/TLS Handshake Rejected (SSL alert 80). This occurs when the current public IP is not in MongoDB Atlas Network Access. Add your IP in the Atlas dashboard."
      );
    }
    return res.status(500).json({
      success: false,
      message: "Server error occurred during login. Please try again later."
    });
  }
};

/**
 * @desc    Get currently authenticated user profile
 * @route   GET /api/auth/me
 * @access  Private (Requires JWT)
 */
const getMe = async (req, res) => {
  try {
    return res.status(200).json({
      success: true,
      user: req.user
    });
  } catch (error) {
    console.error("GetMe Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while fetching user profile."
    });
  }
};

/**
 * @desc    Get channel profile details by ID
 * @route   GET /api/auth/channel/:id
 * @access  Public
 */
const getChannelProfile = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid channel ID format."
      });
    }

    const channelUser = await User.findById(id).select("-password -email");
    if (!channelUser) {
      return res.status(404).json({
        success: false,
        message: "Channel not found."
      });
    }

    // Always retrieve authoritative live subscriber count from Subscription collection
    const subscriberCount = await Subscription.countDocuments({ channel: id });

    return res.status(200).json({
      success: true,
      channel: {
        _id: channelUser._id,
        username: channelUser.username,
        displayName: channelUser.displayName || channelUser.username,
        avatar: channelUser.avatar,
        channelDescription: channelUser.channelDescription || "",
        location: channelUser.location || "",
        subscribersCount: subscriberCount,
        createdAt: channelUser.createdAt
      }
    });
  } catch (error) {
    console.error("Get Channel Profile Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while fetching channel profile."
    });
  }
};

/**
 * @desc    Update authenticated user's profile and channel customization
 * @route   PUT /api/auth/profile
 * @access  Private (Requires JWT)
 */
const updateProfile = async (req, res) => {
  try {
    const userId = req.user && req.user._id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required."
      });
    }

    const {
      username,
      displayName,
      avatar,
      channelDescription,
      location,
      preferredLanguage
    } = req.body || {};

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    // 0. Validate and update displayName
    if (displayName !== undefined) {
      const displayNameCheck = validateDisplayName(displayName, user.username);
      if (!displayNameCheck.valid) {
        return res.status(400).json({
          success: false,
          message: displayNameCheck.message
        });
      }
      user.displayName = displayNameCheck.displayName;
    }

    // 1. Validate and update avatar URL (empty string resets to default avatar)
    if (avatar !== undefined) {
      if (typeof avatar !== "string") {
        return res.status(400).json({
          success: false,
          message: "Avatar must be a valid URL string."
        });
      }

      const trimmedAvatar = avatar.trim();
      if (trimmedAvatar.length > 1000) {
        return res.status(400).json({
          success: false,
          message: "Avatar URL cannot exceed 1000 characters."
        });
      }

      if (trimmedAvatar) {
        const urlRegex = /^https?:\/\/.+/i;
        if (!urlRegex.test(trimmedAvatar)) {
          return res.status(400).json({
            success: false,
            message: "Avatar must be a valid HTTP or HTTPS URL."
          });
        }
        user.avatar = trimmedAvatar;
      } else {
        user.avatar = DEFAULT_AVATAR_URL;
      }
    }

    // 2. Validate and update channelDescription
    if (channelDescription !== undefined) {
      if (typeof channelDescription !== "string") {
        return res.status(400).json({
          success: false,
          message: "Channel description must be a string."
        });
      }

      const trimmedDesc = channelDescription.trim();
      if (trimmedDesc.length > 1000) {
        return res.status(400).json({
          success: false,
          message: "Channel description cannot exceed 1000 characters."
        });
      }

      user.channelDescription = trimmedDesc;
    }

    // 3. Optional: Validate and update username
    if (username !== undefined) {
      const usernameCheck = validateUsername(username);
      if (!usernameCheck.valid) {
        return res.status(400).json({
          success: false,
          message: usernameCheck.message
        });
      }

      const trimmedUsername = usernameCheck.username;
      if (trimmedUsername !== user.username) {
        const existingUser = await User.findOne({
          username: trimmedUsername,
          _id: { $ne: userId }
        });

        if (existingUser) {
          return res.status(400).json({
            success: false,
            message: "Username is already taken. Please choose another."
          });
        }

        user.username = trimmedUsername;
      }
    }

    // 4. Optional: Validate and update location (never invent location)
    if (location !== undefined) {
      if (typeof location !== "string") {
        return res.status(400).json({
          success: false,
          message: "Location must be a string."
        });
      }
      const trimmedLocation = location.trim();
      if (trimmedLocation.length > 80) {
        return res.status(400).json({
          success: false,
          message: "Location cannot exceed 80 characters."
        });
      }
      user.location = trimmedLocation;
    }

    // 5. Optional: Validate and update preferredLanguage
    if (preferredLanguage !== undefined) {
      if (typeof preferredLanguage !== "string") {
        return res.status(400).json({
          success: false,
          message: "Preferred language must be a valid language code."
        });
      }
      const cleanLang = preferredLanguage.trim().toLowerCase();
      if (cleanLang.length < 2 || cleanLang.length > 10 || !/^[a-z-]+$/.test(cleanLang)) {
        return res.status(400).json({
          success: false,
          message: "Invalid preferred language code."
        });
      }
      user.preferredLanguage = cleanLang;
    }

    await user.save();

    // Retrieve live subscriber count
    const subscriberCount = await Subscription.countDocuments({ channel: user._id });

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      user: {
        _id: user._id,
        username: user.username,
        displayName: user.displayName || user.username,
        email: user.email,
        avatar: user.avatar,
        channelDescription: user.channelDescription || "",
        location: user.location || "",
        preferredLanguage: user.preferredLanguage || "en",
        role: user.role || "user",
        subscribersCount: subscriberCount,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    const dupMsg = getDuplicateKeyMessage(error);
    if (dupMsg) {
      return res.status(400).json({
        success: false,
        message: dupMsg
      });
    }
    console.error("Update Profile Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while updating profile."
    });
  }
};

/**
 * @desc    Search public user profiles by @username or displayName
 * @route   GET /api/auth/users/search?q=...
 * @access  Public
 */
const searchUsers = async (req, res) => {
  try {
    const rawQuery = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const cleaned = rawQuery.replace(/^@+/, "");

    if (!cleaned) {
      return res.status(200).json({
        success: true,
        users: []
      });
    }

    const escaped = cleaned.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");

    const users = await User.find({
      $or: [{ username: regex }, { displayName: regex }]
    })
      .select("_id username displayName avatar channelDescription subscribersCount")
      .sort({ subscribersCount: -1, createdAt: -1 })
      .limit(20)
      .lean();

    const sanitized = users.map((u) => ({
      _id: u._id,
      username: u.username,
      displayName: u.displayName || u.username,
      avatar: u.avatar || DEFAULT_AVATAR_URL,
      channelDescription: u.channelDescription || "",
      subscribersCount: u.subscribersCount || 0
    }));

    return res.status(200).json({
      success: true,
      users: sanitized
    });
  } catch (error) {
    console.error("Search Users Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred while searching users."
    });
  }
};

/**
 * Verify a Google ID token using Google's official OAuth2Client.
 * @param {string} idToken
 * @param {string} audience
 */
const verifyGoogleIdToken = async (idToken, audience) => {
  const ticket = await googleOAuthClient.verifyIdToken({
    idToken,
    audience
  });
  return ticket.getPayload();
};

/**
 * @desc    Authenticate or register a user via Google Identity Services ID token
 * @route   POST /api/auth/google
 * @access  Public
 */
const googleAuth = async (req, res) => {
  try {
    const { credential } = req.body || {};

    if (typeof credential !== "string" || !credential.trim()) {
      return res.status(400).json({
        success: false,
        message: "Google ID token credential is required."
      });
    }

    const googleClientId = process.env.GOOGLE_CLIENT_ID;
    if (!googleClientId || !googleClientId.trim()) {
      return res.status(503).json({
        success: false,
        message: "Google Sign-In is not configured on the server."
      });
    }

    let payload;
    try {
      payload = await module.exports.verifyGoogleIdToken(
        credential.trim(),
        googleClientId.trim()
      );
    } catch (verifyErr) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired Google credential."
      });
    }

    if (!payload || !payload.sub || !payload.email) {
      return res.status(401).json({
        success: false,
        message: "Google token payload is missing required identity fields."
      });
    }

    if (payload.email_verified !== true) {
      return res.status(401).json({
        success: false,
        message: "Your Google email address must be verified before signing in."
      });
    }

    // Validate audience explicitly as an extra safeguard
    if (payload.aud !== googleClientId.trim()) {
      return res.status(401).json({
        success: false,
        message: "Google token audience mismatch."
      });
    }

    const googleSub = String(payload.sub).trim();
    const verifiedEmail = String(payload.email).trim().toLowerCase();
    const googleName =
      typeof payload.name === "string" ? payload.name.trim().slice(0, 50) : "";
    const googlePicture =
      typeof payload.picture === "string" && /^https?:\/\/.+/i.test(payload.picture.trim())
        ? payload.picture.trim().slice(0, 1000)
        : "";

    // Find existing user by Google sub OR verified email (prevent duplicate accounts)
    let user = await User.findOne({
      $or: [{ googleId: googleSub }, { email: verifiedEmail }]
    });

    let isNewUser = false;

    if (user) {
      // Do not allow linking if this email is already bound to a different Google account
      if (user.googleId && user.googleId !== googleSub) {
        return res.status(409).json({
          success: false,
          message: "This email is already linked to another Google account."
        });
      }

      // Safely link googleId without overwriting existing password, username, or authProvider
      let changed = false;
      if (!user.googleId) {
        user.googleId = googleSub;
        changed = true;
      }
      if ((!user.displayName || !user.displayName.trim()) && googleName) {
        user.displayName = googleName;
        changed = true;
      }
      if ((!user.avatar || user.avatar === DEFAULT_AVATAR_URL) && googlePicture) {
        user.avatar = googlePicture;
        changed = true;
      }
      if (changed) {
        await user.save();
      }
    } else {
      isNewUser = true;
      const seed = googleName || verifiedEmail.split("@")[0];
      const uniqueUsername = await generateUniqueUsername(seed, User);

      user = await User.create({
        username: uniqueUsername,
        displayName: googleName || uniqueUsername,
        email: verifiedEmail,
        authProvider: "google",
        googleId: googleSub,
        ...(googlePicture ? { avatar: googlePicture } : {})
      });
    }

    const token = generateToken(user._id);

    return res.status(isNewUser ? 201 : 200).json({
      success: true,
      isNewUser,
      message: isNewUser
        ? "Account created with Google successfully."
        : "Signed in with Google successfully.",
      token,
      user: {
        _id: user._id,
        username: user.username,
        displayName: user.displayName || user.username,
        email: user.email,
        avatar: user.avatar,
        channelDescription: user.channelDescription || "",
        subscribersCount: user.subscribersCount || 0,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    const dupMsg = getDuplicateKeyMessage(error);
    if (dupMsg) {
      return res.status(409).json({
        success: false,
        message: dupMsg
      });
    }
    console.error("Google Auth Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error occurred during Google authentication."
    });
  }
};

module.exports = {
  register,
  login,
  googleAuth,
  verifyGoogleIdToken,
  getMe,
  getChannelProfile,
  updateProfile,
  searchUsers
};
