const express = require("express");
const router = express.Router();
const {
  getSubscriptionStatus,
  subscribe,
  unsubscribe,
  getSubscribedChannels,
  getSubscriptionsFeed
} = require("../controllers/subscriptionController");
const { protect, optionalProtect } = require("../middleware/authMiddleware");

// Protected endpoints for Subscriptions Hub & Feed (Must precede /:channelId param route)
router.get("/channels", protect, getSubscribedChannels);
router.get("/feed", protect, getSubscriptionsFeed);

// Public route to get creator's subscriber count and user's subscription status (optional auth)
router.get("/:channelId", optionalProtect, getSubscriptionStatus);

// Protected routes (JWT required)
router.post("/:channelId", protect, subscribe);
router.delete("/:channelId", protect, unsubscribe);

module.exports = router;

