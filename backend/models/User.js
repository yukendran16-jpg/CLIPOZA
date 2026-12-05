const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, "Username is required"],
      unique: true,
      trim: true,
      lowercase: true,
      minLength: [3, "Username must be at least 3 characters long"],
      maxLength: [30, "Username cannot exceed 30 characters"],
      match: [
        /^(?!.*\.\.)(?!\.)[a-z0-9._]{3,30}(?<!\.)$/,
        "Username can only contain letters, numbers, underscores, and periods"
      ],
      index: true
    },
    displayName: {
      type: String,
      trim: true,
      maxLength: [50, "Display name cannot exceed 50 characters"],
      default: ""
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      trim: true,
      lowercase: true,
      match: [
        /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/,
        "Please provide a valid email address"
      ],
      index: true
    },
    password: {
      type: String,
      required: [
        function () {
          return this.authProvider !== "google";
        },
        "Password is required"
      ],
      minLength: [6, "Password must be at least 6 characters long"]
    },
    authProvider: {
      type: String,
      enum: ["local", "google"],
      default: "local"
    },
    googleId: {
      type: String,
      unique: true,
      sparse: true,
      index: true
    },
    avatar: {
      type: String,
      default: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80"
    },
    channelDescription: {
      type: String,
      default: "",
      maxLength: [1000, "Channel description cannot exceed 1000 characters"]
    },
    subscribersCount: {
      type: Number,
      default: 0,
      min: [0, "Subscribers count cannot be negative"]
    },
    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user",
      index: true
    },
    location: {
      type: String,
      trim: true,
      maxLength: [80, "Location cannot exceed 80 characters"],
      default: ""
    },
    preferredLanguage: {
      type: String,
      trim: true,
      lowercase: true,
      maxLength: [10, "Preferred language code cannot exceed 10 characters"],
      default: "en"
    },
    subscriptionPlan: {
      type: String,
      enum: ["free", "bronze", "silver", "gold"],
      default: "free",
      index: true
    },
    subscriptionStatus: {
      type: String,
      enum: ["active", "expired", "cancelled"],
      default: "active"
    },
    subscriptionExpiresAt: {
      type: Date,
      default: null
    },
    enforceRegisteredDevices: {
      type: Boolean,
      default: false
    },
    registeredDevices: {
      type: [
        {
          deviceId: { type: String, required: true, trim: true },
          label: { type: String, default: "", trim: true },
          registeredAt: { type: Date, default: Date.now }
        }
      ],
      default: []
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("User", userSchema);

