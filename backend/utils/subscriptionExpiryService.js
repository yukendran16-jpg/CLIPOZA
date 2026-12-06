const User = require("../models/User");
const SubscriptionRecord = require("../models/SubscriptionRecord");
const { sendExpiryEmail } = require("./emailService");

/**
 * Apply expiry transition for a single user + SubscriptionRecord idempotently.
 * Preserves all videos, watch history, comments, playlists, downloads, and channel subscriptions.
 */
const processExpiredSubscriptionForUser = async (userId, now = new Date()) => {
  const user = await User.findById(userId);
  if (!user) return null;

  const subRecord = await SubscriptionRecord.findOne({ user: userId });
  const effectiveExpiry = subRecord?.expiryDate || user.subscriptionExpiresAt;
  const isPaidUser = user.subscriptionPlan && user.subscriptionPlan !== "free";
  const isExpired = Boolean(
    effectiveExpiry && new Date(effectiveExpiry).getTime() <= now.getTime()
  );

  if (!isPaidUser || !isExpired) {
    return { expired: false, user, subRecord };
  }

  const previousPlan = user.subscriptionPlan;
  const targetPlan = subRecord?.pendingDowngradePlan || "free";

  user.subscriptionPlan = targetPlan;
  user.subscriptionStatus = targetPlan === "free" ? "active" : "active";
  user.subscriptionExpiresAt = targetPlan === "free" ? null : subRecord?.expiryDate || null;
  await user.save();

  if (subRecord) {
    subRecord.previousPlan = previousPlan;
    subRecord.plan = targetPlan;
    subRecord.status = targetPlan === "free" ? "expired" : "active";
    subRecord.pendingDowngradePlan = null;
    subRecord.pendingDowngradeEffectiveAt = null;
    subRecord.history.push({
      action: targetPlan === "free" ? "SUBSCRIPTION_EXPIRED" : "SCHEDULED_DOWNGRADE_APPLIED",
      fromPlan: previousPlan,
      toPlan: targetPlan,
      at: now,
      note:
        targetPlan === "free"
          ? "Paid membership expired; reverted to Free plan."
          : `Scheduled downgrade to ${targetPlan} applied on expiry.`
    });
    await subRecord.save();
  }

  if (targetPlan === "free") {
    sendExpiryEmail({ user, previousPlan, isReminder: false }).catch(() => {});
  }

  return { expired: true, previousPlan, newPlan: targetPlan, user, subRecord };
};

/**
 * Scheduled & startup-recovery expiry sweep.
 * Safely catches up any subscriptions that expired while the server was offline.
 */
const expireStaleSubscriptions = async (now = new Date()) => {
  const expiredUsers = await User.find({
    subscriptionPlan: { $in: ["bronze", "silver", "gold"] },
    subscriptionExpiresAt: { $ne: null, $lte: now }
  })
    .select("_id")
    .lean();

  let processedCount = 0;
  for (const u of expiredUsers) {
    const res = await processExpiredSubscriptionForUser(u._id, now).catch(() => null);
    if (res?.expired) processedCount++;
  }
  return { processedCount };
};

let expiryIntervalHandle = null;

const startSubscriptionExpiryScheduler = (intervalMs = 15 * 60 * 1000) => {
  if (expiryIntervalHandle) return expiryIntervalHandle;
  // Immediate startup catch-up
  expireStaleSubscriptions().catch((err) => {
    console.warn("Initial subscription expiry sweep failed:", err.message);
  });
  expiryIntervalHandle = setInterval(() => {
    expireStaleSubscriptions().catch((err) => {
      console.warn("Scheduled subscription expiry sweep failed:", err.message);
    });
  }, intervalMs);
  if (typeof expiryIntervalHandle.unref === "function") {
    expiryIntervalHandle.unref();
  }
  return expiryIntervalHandle;
};

module.exports = {
  processExpiredSubscriptionForUser,
  expireStaleSubscriptions,
  startSubscriptionExpiryScheduler
};

