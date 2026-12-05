const crypto = require("crypto");
const DownloadQuotaUsage = require("../models/DownloadQuotaUsage");
const DownloadRecord = require("../models/DownloadRecord");

const PLAN_LIMITS = Object.freeze({
  free: Object.freeze({ plan: "free", label: "Free", dailyLimit: 1, monthlyLimit: 30 }),
  bronze: Object.freeze({ plan: "bronze", label: "Bronze", dailyLimit: 3, monthlyLimit: 60 }),
  silver: Object.freeze({ plan: "silver", label: "Silver", dailyLimit: 5, monthlyLimit: 150 }),
  gold: Object.freeze({ plan: "gold", label: "Gold", dailyLimit: 10, monthlyLimit: 300 })
});

const DUPLICATE_WINDOW_MS = 24 * 60 * 60 * 1000;
const DOWNLOAD_TOKEN_TTL_SECONDS = 300; // 5 minutes

const getUtcDayKey = (date = new Date()) => {
  const d = date instanceof Date ? date : new Date(date);
  return d.toISOString().slice(0, 10); // YYYY-MM-DD in UTC
};

const getUtcMonthKey = (date = new Date()) => {
  const d = date instanceof Date ? date : new Date(date);
  return d.toISOString().slice(0, 7); // YYYY-MM in UTC
};

const getNextUtcMidnightIso = (date = new Date()) => {
  const d = date instanceof Date ? date : new Date(date);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0)).toISOString();
};

const getNextUtcMonthStartIso = (date = new Date()) => {
  const d = date instanceof Date ? date : new Date(date);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1, 0, 0, 0, 0)).toISOString();
};

const resolveEffectivePlan = (user, now = new Date()) => {
  const rawPlan = String(user?.subscriptionPlan || "free").trim().toLowerCase();
  const configuredPlan = PLAN_LIMITS[rawPlan] ? rawPlan : "free";
  const status = String(user?.subscriptionStatus || "active").trim().toLowerCase();
  const expiresAt = user?.subscriptionExpiresAt ? new Date(user.subscriptionExpiresAt) : null;

  const isPaid = configuredPlan !== "free";
  const isExpiredByDate = Boolean(expiresAt && Number.isFinite(expiresAt.getTime()) && expiresAt.getTime() <= now.getTime());
  const isInactiveStatus = status !== "active";

  const expiredPaidSubscription = isPaid && (isExpiredByDate || isInactiveStatus);
  const effectivePlan = expiredPaidSubscription ? "free" : configuredPlan;
  const limits = PLAN_LIMITS[effectivePlan];

  return {
    effectivePlan,
    configuredPlan,
    subscriptionStatus: expiredPaidSubscription ? "expired" : status,
    subscriptionExpiresAt: expiresAt ? expiresAt.toISOString() : null,
    expiredPaidSubscription,
    dailyLimit: limits.dailyLimit,
    monthlyLimit: limits.monthlyLimit,
    planLabel: limits.label
  };
};

const ensureUsageDoc = async (userId, periodType, periodKey) => {
  try {
    return await DownloadQuotaUsage.findOneAndUpdate(
      { user: userId, periodType, periodKey },
      { $setOnInsert: { user: userId, periodType, periodKey, usedCount: 0 } },
      { upsert: true, returnDocument: "after" }
    );
  } catch (err) {
    if (err && err.code === 11000) {
      return DownloadQuotaUsage.findOne({ user: userId, periodType, periodKey });
    }
    throw err;
  }
};

const getQuotaSummary = async (user, now = new Date()) => {
  const planInfo = resolveEffectivePlan(user, now);
  const dayKey = getUtcDayKey(now);
  const monthKey = getUtcMonthKey(now);

  const [dailyDoc, monthlyDoc] = await Promise.all([
    DownloadQuotaUsage.findOne({ user: user._id, periodType: "daily", periodKey: dayKey }).lean(),
    DownloadQuotaUsage.findOne({ user: user._id, periodType: "monthly", periodKey: monthKey }).lean()
  ]);

  const dailyUsed = Math.max(0, Number(dailyDoc?.usedCount || 0));
  const monthlyUsed = Math.max(0, Number(monthlyDoc?.usedCount || 0));

  return {
    ...planInfo,
    dayKey,
    monthKey,
    dailyUsed,
    monthlyUsed,
    dailyRemaining: Math.max(0, planInfo.dailyLimit - dailyUsed),
    monthlyRemaining: Math.max(0, planInfo.monthlyLimit - monthlyUsed),
    dailyResetsAt: getNextUtcMidnightIso(now),
    monthlyResetsAt: getNextUtcMonthStartIso(now)
  };
};

/**
 * Atomically reserves 1 daily + 1 monthly quota slot using conditional $inc.
 * Prevents race conditions and simultaneous multi-device bypasses.
 */
const reserveQuotaAtomic = async (user, now = new Date()) => {
  const planInfo = resolveEffectivePlan(user, now);
  const dayKey = getUtcDayKey(now);
  const monthKey = getUtcMonthKey(now);

  await Promise.all([
    ensureUsageDoc(user._id, "daily", dayKey),
    ensureUsageDoc(user._id, "monthly", monthKey)
  ]);

  const dailyUpdated = await DownloadQuotaUsage.findOneAndUpdate(
    {
      user: user._id,
      periodType: "daily",
      periodKey: dayKey,
      usedCount: { $lt: planInfo.dailyLimit }
    },
    { $inc: { usedCount: 1 } },
    { returnDocument: "after" }
  );

  if (!dailyUpdated) {
    const summary = await getQuotaSummary(user, now);
    return {
      ok: false,
      code: "DAILY_QUOTA_EXHAUSTED",
      status: 429,
      message: planInfo.expiredPaidSubscription
        ? `Your ${planInfo.configuredPlan} subscription has expired. Free plan daily limit (${planInfo.dailyLimit}/day) reached.`
        : `Daily download limit (${planInfo.dailyLimit}/day for ${planInfo.planLabel} plan) reached. Resets at 00:00 UTC.`,
      quota: summary
    };
  }

  const monthlyUpdated = await DownloadQuotaUsage.findOneAndUpdate(
    {
      user: user._id,
      periodType: "monthly",
      periodKey: monthKey,
      usedCount: { $lt: planInfo.monthlyLimit }
    },
    { $inc: { usedCount: 1 } },
    { returnDocument: "after" }
  );

  if (!monthlyUpdated) {
    // Roll back daily slot safely
    await DownloadQuotaUsage.findOneAndUpdate(
      { user: user._id, periodType: "daily", periodKey: dayKey, usedCount: { $gt: 0 } },
      { $inc: { usedCount: -1 } }
    );
    const summary = await getQuotaSummary(user, now);
    return {
      ok: false,
      code: "MONTHLY_QUOTA_EXHAUSTED",
      status: 429,
      message: planInfo.expiredPaidSubscription
        ? `Your ${planInfo.configuredPlan} subscription has expired. Free plan monthly limit (${planInfo.monthlyLimit}/month) reached.`
        : `Monthly download limit (${planInfo.monthlyLimit}/month for ${planInfo.planLabel} plan) reached. Resets on the 1st at 00:00 UTC.`,
      quota: summary
    };
  }

  return {
    ok: true,
    planInfo,
    dayKey,
    monthKey,
    dailyUsed: dailyUpdated.usedCount,
    monthlyUsed: monthlyUpdated.usedCount,
    dailyRemaining: Math.max(0, planInfo.dailyLimit - dailyUpdated.usedCount),
    monthlyRemaining: Math.max(0, planInfo.monthlyLimit - monthlyUpdated.usedCount)
  };
};

const decrementUsageCounters = async (userId, dayKey, monthKey) => {
  await Promise.all([
    DownloadQuotaUsage.findOneAndUpdate(
      { user: userId, periodType: "daily", periodKey: dayKey, usedCount: { $gt: 0 } },
      { $inc: { usedCount: -1 } }
    ),
    DownloadQuotaUsage.findOneAndUpdate(
      { user: userId, periodType: "monthly", periodKey: monthKey, usedCount: { $gt: 0 } },
      { $inc: { usedCount: -1 } }
    )
  ]);
};

const releaseDownloadReservation = async (downloadId, reason = "Transfer interrupted", targetStatus = "failed") => {
  const now = new Date();
  const safeStatus = targetStatus === "cancelled" ? "cancelled" : "failed";

  // Atomically claim the uncompleted reservation so it can never be double-released
  const released = await DownloadRecord.findOneAndUpdate(
    {
      downloadId,
      status: { $in: ["reserved", "streaming"] },
      quotaConsumed: false
    },
    {
      $set: {
        status: safeStatus,
        failedAt: now,
        failureReason: String(reason || "Transfer interrupted").slice(0, 300)
      },
      $push: {
        auditEvents: {
          action: safeStatus === "cancelled" ? "RESERVATION_CANCELLED" : "RESERVATION_RELEASED",
          at: now,
          details: String(reason || "").slice(0, 300)
        }
      }
    },
    { returnDocument: "after" }
  );

  if (!released) {
    return null;
  }

  await decrementUsageCounters(released.user, released.quotaDayKey, released.quotaMonthKey);
  return released;
};

const completeDownloadReservation = async (downloadId, bytesTransferred = 0) => {
  const now = new Date();
  return DownloadRecord.findOneAndUpdate(
    {
      downloadId,
      status: { $in: ["reserved", "streaming"] }
    },
    {
      $set: {
        status: "completed",
        quotaConsumed: true,
        completedAt: now,
        bytesTransferred: Math.max(0, Number(bytesTransferred) || 0)
      },
      $push: {
        auditEvents: {
          action: "DOWNLOAD_COMPLETED",
          at: now,
          details: `Transferred ${Math.max(0, Number(bytesTransferred) || 0)} bytes`
        }
      }
    },
    { returnDocument: "after" }
  );
};

const findRecentCompletedDownload = async (userId, videoId, now = new Date()) => {
  const cutoff = new Date(now.getTime() - DUPLICATE_WINDOW_MS);
  return DownloadRecord.findOne({
    user: userId,
    video: videoId,
    status: "completed",
    completedAt: { $gte: cutoff }
  })
    .sort({ completedAt: -1 })
    .lean();
};

const getSigningSecret = () => {
  const secret = (process.env.DOWNLOAD_TOKEN_SECRET || process.env.JWT_SECRET || "").trim();
  if (!secret) {
    throw new Error("DOWNLOAD_TOKEN_SECRET or JWT_SECRET must be configured.");
  }
  return secret;
};

const createDownloadToken = ({ downloadId, userId, videoId, ttlSeconds = DOWNLOAD_TOKEN_TTL_SECONDS }) => {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = Buffer.from(
    JSON.stringify({
      did: String(downloadId),
      uid: String(userId),
      vid: String(videoId),
      exp
    })
  ).toString("base64url");

  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");

  return `${payload}.${sig}`;
};

const verifyDownloadToken = (token) => {
  if (!token || typeof token !== "string" || !token.includes(".")) {
    return { valid: false, reason: "Malformed download token." };
  }
  const [payload, sig] = token.split(".");
  if (!payload || !sig) {
    return { valid: false, reason: "Incomplete download token." };
  }

  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { valid: false, reason: "Invalid download token signature." };
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!parsed.did || !parsed.uid || !parsed.vid || !parsed.exp) {
      return { valid: false, reason: "Invalid download token claims." };
    }
    if (Math.floor(Date.now() / 1000) > Number(parsed.exp)) {
      return { valid: false, reason: "Download token has expired." };
    }
    return { valid: true, claims: parsed };
  } catch {
    return { valid: false, reason: "Unparseable download token." };
  }
};

const parseClientContext = (req) => {
  const forwarded = req?.headers?.["x-forwarded-for"];
  const rawIp = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === "string"
    ? forwarded.split(",")[0].trim()
    : req?.ip || req?.socket?.remoteAddress || "unknown";
  const ipAddress = String(rawIp || "unknown").slice(0, 64);
  const ua = String(req?.headers?.["user-agent"] || "").slice(0, 300);

  let deviceType = "Desktop";
  if (/mobile|iphone|android.*mobile/i.test(ua)) deviceType = "Mobile";
  else if (/ipad|tablet|android(?!.*mobile)/i.test(ua)) deviceType = "Tablet";
  else if (/bot|crawler|curl|node|undici/i.test(ua)) deviceType = "API Client";

  let browser = "Unknown";
  if (/edg\//i.test(ua)) browser = "Edge";
  else if (/chrome\//i.test(ua) && !/edg\//i.test(ua)) browser = "Chrome";
  else if (/firefox\//i.test(ua)) browser = "Firefox";
  else if (/safari\//i.test(ua) && !/chrome\//i.test(ua)) browser = "Safari";
  else if (/curl|node|undici/i.test(ua)) browser = "CLI/Script";

  let os = "Unknown";
  if (/windows/i.test(ua)) os = "Windows";
  else if (/mac os x|macintosh/i.test(ua)) os = "macOS";
  else if (/android/i.test(ua)) os = "Android";
  else if (/iphone|ipad|ios/i.test(ua)) os = "iOS";
  else if (/linux/i.test(ua)) os = "Linux";

  const rawDeviceId = String(req?.headers?.["x-device-id"] || "").trim();
  const deviceFingerprint = rawDeviceId
    ? rawDeviceId.slice(0, 64)
    : crypto.createHash("sha256").update(`${deviceType}|${browser}|${os}`).digest("hex").slice(0, 16);

  return { ipAddress, deviceType, browser, os, userAgent: ua, deviceFingerprint };
};

module.exports = {
  PLAN_LIMITS,
  DUPLICATE_WINDOW_MS,
  DOWNLOAD_TOKEN_TTL_SECONDS,
  getUtcDayKey,
  getUtcMonthKey,
  getNextUtcMidnightIso,
  getNextUtcMonthStartIso,
  resolveEffectivePlan,
  getQuotaSummary,
  reserveQuotaAtomic,
  releaseDownloadReservation,
  completeDownloadReservation,
  findRecentCompletedDownload,
  createDownloadToken,
  verifyDownloadToken,
  parseClientContext
};

