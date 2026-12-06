const crypto = require("crypto");
const { Readable } = require("stream");
const mongoose = require("mongoose");
const User = require("../models/User");
const Video = require("../models/Video");
const DownloadRecord = require("../models/DownloadRecord");
const {
  PLAN_LIMITS,
  resolveEffectivePlan,
  getUtcDayKey,
  getUtcMonthKey,
  getQuotaSummary,
  reserveQuotaAtomic,
  releaseDownloadReservation,
  completeDownloadReservation,
  findRecentCompletedDownload,
  createDownloadToken,
  verifyDownloadToken,
  parseClientContext
} = require("../utils/downloadQuotaService");
const { hasPlanAccess } = require("../utils/subscriptionConfig");

const sanitizeFilename = (title) => {
  const base = String(title || "clipoza-video")
    .replace(/[^a-zA-Z0-9._-\s]/g, "")
    .trim()
    .replace(/\s+/g, "_")
    .slice(0, 80);
  return `${base || "clipoza_video"}.mp4`;
};

const probeRemoteVideo = async (videoUrl) => {
  if (!videoUrl || typeof videoUrl !== "string") {
    return { available: false, reason: "Video source URL is missing." };
  }
  let parsed;
  try {
    parsed = new URL(videoUrl);
    if (!["http:", "https:"].includes(parsed.protocol)) {
      return { available: false, reason: "Unsupported video source protocol." };
    }
  } catch {
    return { available: false, reason: "Invalid video source URL." };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    let res = await fetch(parsed.toString(), { method: "HEAD", signal: controller.signal });
    if (res.status === 405 || res.status === 501) {
      res = await fetch(parsed.toString(), {
        method: "GET",
        headers: { Range: "bytes=0-0" },
        signal: controller.signal
      });
    }
    if (!res.ok) {
      return { available: false, reason: `Storage returned HTTP ${res.status}.` };
    }
    const contentRange = res.headers.get("content-range");
    let fileSizeBytes = Number(res.headers.get("content-length") || 0) || 0;
    if (contentRange && /\/(\d+)$/.test(contentRange)) {
      fileSizeBytes = Number(contentRange.match(/\/(\d+)$/)[1]) || fileSizeBytes;
    }
    return {
      available: true,
      fileSizeBytes: Math.max(0, fileSizeBytes),
      contentType: res.headers.get("content-type") || "video/mp4"
    };
  } catch (err) {
    return {
      available: false,
      reason: err?.name === "AbortError" ? "Storage availability check timed out." : "Video file is unreachable."
    };
  } finally {
    clearTimeout(timer);
  }
};

const detectSuspiciousFlags = async (userId, clientCtx, planInfo, isDuplicateReuse = false) => {
  const flags = [];
  if (planInfo.expiredPaidSubscription) {
    flags.push("EXPIRED_PAID_PLAN_FALLBACK");
  }
  if (isDuplicateReuse) {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recentDupes = await DownloadRecord.countDocuments({
      user: userId,
      status: "duplicate_reuse",
      createdAt: { $gte: oneHourAgo }
    });
    if (recentDupes >= 3) flags.push("DUPLICATE_BURST");
  }
  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recentFailures = await DownloadRecord.countDocuments({
    user: userId,
    status: "failed",
    createdAt: { $gte: oneDayAgo }
  });
  if (recentFailures >= 3) flags.push("HIGH_FAILURE_RATE");

  const distinctIps = await DownloadRecord.distinct("ipAddress", {
    user: userId,
    createdAt: { $gte: oneDayAgo }
  });
  if (distinctIps.length >= 4 && !distinctIps.includes(clientCtx.ipAddress)) {
    flags.push("MULTI_IP_ANOMALY");
  }
  return flags;
};

/**
 * @desc    Get authoritative subscription download plans catalog (and current user's active plan if logged in)
 * @route   GET /api/downloads/plans
 * @access  Public (Optional JWT)
 */
const getDownloadPlans = async (req, res) => {
  try {
    let currentQuota = null;
    if (req.user && req.user._id) {
      const user = await User.findById(req.user._id).lean();
      if (user) {
        currentQuota = await getQuotaSummary(user);
      }
    }
    return res.status(200).json({
      success: true,
      paymentIntegrationAvailable: false,
      plans: Object.values(PLAN_LIMITS),
      currentQuota
    });
  } catch (error) {
    console.error("Get Download Plans Error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to fetch subscription plans." });
  }
};

/**
 * @desc    Get current user's subscription download quota & plan info
 * @route   GET /api/downloads/quota
 * @access  Private
 */
const getDownloadQuota = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).lean();
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }
    const quota = await getQuotaSummary(user);
    return res.status(200).json({
      success: true,
      quota,
      enforceRegisteredDevices: Boolean(user.enforceRegisteredDevices),
      registeredDevicesCount: Array.isArray(user.registeredDevices) ? user.registeredDevices.length : 0
    });
  } catch (error) {
    console.error("Get Download Quota Error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to fetch download quota." });
  }
};

/**
 * @desc    Get authenticated user's own download history
 * @route   GET /api/downloads/history
 * @access  Private
 */
const getDownloadHistory = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(String(req.query?.page || "1"), 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(String(req.query?.limit || "20"), 10) || 20));
    const skip = (page - 1) * limit;

    const user = await User.findById(req.user._id).lean();
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    const [records, totalCount, quota] = await Promise.all([
      DownloadRecord.find({ user: req.user._id })
        .populate("video", "title thumbnailUrl duration videoType")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .select("-auditEvents")
        .lean(),
      DownloadRecord.countDocuments({ user: req.user._id }),
      getQuotaSummary(user)
    ]);

    return res.status(200).json({
      success: true,
      downloads: records,
      totalCount,
      page,
      totalPages: Math.max(1, Math.ceil(totalCount / limit)),
      quota
    });
  } catch (error) {
    console.error("Get Download History Error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to fetch download history." });
  }
};

/**
 * @desc    Request & reserve a secure video download
 * @route   POST /api/downloads/request/:videoId
 * @access  Private
 */
const requestVideoDownload = async (req, res) => {
  const { videoId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(videoId)) {
    return res.status(400).json({ success: false, message: "Invalid video ID format." });
  }

  try {
    const user = await User.findById(req.user._id).lean();
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    const clientCtx = parseClientContext(req);
    const now = new Date();

    // Optional registered-device restriction (disabled by default)
    if (user.enforceRegisteredDevices) {
      const allowed = Array.isArray(user.registeredDevices)
        ? user.registeredDevices.some((d) => d.deviceId === clientCtx.deviceFingerprint)
        : false;
      if (!allowed) {
        return res.status(403).json({
          success: false,
          code: "DEVICE_NOT_REGISTERED",
          message: "This device is not in your registered download devices list."
        });
      }
    }

    const video = await Video.findById(videoId)
      .select("_id title videoUrl thumbnailUrl videoType requiredPlan owner")
      .lean();
    if (!video || !video.videoUrl) {
      return res.status(404).json({
        success: false,
        code: "VIDEO_UNAVAILABLE",
        message: "Video not found or is unavailable for download."
      });
    }

    const requiredPlan = ["free", "bronze", "silver", "gold"].includes(video.requiredPlan)
      ? video.requiredPlan
      : "free";
    const isOwnerOrAdmin =
      (video.owner && String(video.owner) === String(user._id)) || user.role === "admin";
    if (!isOwnerOrAdmin && requiredPlan !== "free") {
      const effective = resolveEffectivePlan(user, now);
      if (!hasPlanAccess(effective.effectivePlan, requiredPlan)) {
        return res.status(403).json({
          success: false,
          code: "PREMIUM_CONTENT_LOCKED",
          requiredPlan,
          currentPlan: effective.effectivePlan,
          message: `Downloading this content requires a ${requiredPlan.toUpperCase()} membership.`
        });
      }
    }

    const rawIdemKey = String(req.headers["idempotency-key"] || req.body?.idempotencyKey || "").trim();
    const idempotencyKey = rawIdemKey ? rawIdemKey.slice(0, 128) : null;

    // 1. Idempotency check: repeated refreshes or clicks reuse the existing record safely
    if (idempotencyKey) {
      const existing = await DownloadRecord.findOne({ user: user._id, idempotencyKey }).lean();
      if (existing) {
        if (existing.video.toString() !== video._id.toString()) {
          return res.status(409).json({
            success: false,
            code: "IDEMPOTENCY_KEY_CONFLICT",
            message: "Idempotency key already used for a different video."
          });
        }
        const token = createDownloadToken({
          downloadId: existing.downloadId,
          userId: user._id,
          videoId: video._id
        });
        const quota = await getQuotaSummary(user, now);
        return res.status(200).json({
          success: true,
          idempotentReuse: true,
          downloadId: existing.downloadId,
          status: existing.status,
          fileSizeBytes: existing.fileSizeBytes,
          streamUrl: `/api/downloads/${existing.downloadId}/stream?token=${encodeURIComponent(token)}`,
          quota
        });
      }
    }

    // 2. Verify storage file existence & authoritative file size before reserving quota
    const probe = await probeRemoteVideo(video.videoUrl);
    if (!probe.available) {
      return res.status(404).json({
        success: false,
        code: "FILE_UNAVAILABLE",
        message: probe.reason || "Video file is currently unavailable from storage."
      });
    }

    // 3. Same user downloading the same video within 24 hours does NOT consume quota again
    const recentCompleted = await findRecentCompletedDownload(user._id, video._id, now);
    if (recentCompleted) {
      const quota = await getQuotaSummary(user, now);
      const dupId = crypto.randomUUID();
      const flags = await detectSuspiciousFlags(user._id, clientCtx, quota, true);

      try {
        await DownloadRecord.create({
          downloadId: dupId,
          user: user._id,
          video: video._id,
          planUsed: quota.effectivePlan,
          status: "duplicate_reuse",
          fileSizeBytes: probe.fileSizeBytes || recentCompleted.fileSizeBytes || 0,
          ipAddress: clientCtx.ipAddress,
          deviceType: clientCtx.deviceType,
          browser: clientCtx.browser,
          os: clientCtx.os,
          userAgent: clientCtx.userAgent,
          deviceFingerprint: clientCtx.deviceFingerprint,
          idempotencyKey,
          quotaConsumed: false,
          quotaDayKey: getUtcDayKey(now),
          quotaMonthKey: getUtcMonthKey(now),
          reservedAt: now,
          parentDownloadId: recentCompleted.downloadId,
          suspiciousFlags: flags,
          auditEvents: [
            {
              action: "DUPLICATE_24H_REUSE",
              at: now,
              details: `Reused completed download ${recentCompleted.downloadId} within 24h without consuming quota`
            }
          ]
        });
      } catch (dupErr) {
        if (dupErr?.code === 11000 && idempotencyKey) {
          const existing = await DownloadRecord.findOne({ user: user._id, idempotencyKey }).lean();
          if (existing) {
            const token = createDownloadToken({ downloadId: existing.downloadId, userId: user._id, videoId: video._id });
            return res.status(200).json({
              success: true,
              idempotentReuse: true,
              duplicateWithin24h: true,
              downloadId: existing.downloadId,
              status: existing.status,
              fileSizeBytes: existing.fileSizeBytes,
              streamUrl: `/api/downloads/${existing.downloadId}/stream?token=${encodeURIComponent(token)}`,
              quota
            });
          }
        }
        throw dupErr;
      }

      const token = createDownloadToken({ downloadId: dupId, userId: user._id, videoId: video._id });
      return res.status(200).json({
        success: true,
        duplicateWithin24h: true,
        quotaConsumed: false,
        downloadId: dupId,
        fileSizeBytes: probe.fileSizeBytes || recentCompleted.fileSizeBytes || 0,
        streamUrl: `/api/downloads/${dupId}/stream?token=${encodeURIComponent(token)}`,
        quota
      });
    }

    // 4. Atomically reserve daily + monthly quota slot
    const reservation = await reserveQuotaAtomic(user, now);
    if (!reservation.ok) {
      return res.status(reservation.status || 429).json({
        success: false,
        code: reservation.code,
        message: reservation.message,
        quota: reservation.quota
      });
    }

    const downloadId = crypto.randomUUID();
    const flags = await detectSuspiciousFlags(user._id, clientCtx, reservation.planInfo, false);

    try {
      await DownloadRecord.create({
        downloadId,
        user: user._id,
        video: video._id,
        planUsed: reservation.planInfo.effectivePlan,
        status: "reserved",
        fileSizeBytes: probe.fileSizeBytes,
        ipAddress: clientCtx.ipAddress,
        deviceType: clientCtx.deviceType,
        browser: clientCtx.browser,
        os: clientCtx.os,
        userAgent: clientCtx.userAgent,
        deviceFingerprint: clientCtx.deviceFingerprint,
        idempotencyKey,
        quotaConsumed: false,
        quotaDayKey: reservation.dayKey,
        quotaMonthKey: reservation.monthKey,
        reservedAt: now,
        suspiciousFlags: flags,
        auditEvents: [
          {
            action: "QUOTA_RESERVED",
            at: now,
            details: `Plan=${reservation.planInfo.effectivePlan}, size=${probe.fileSizeBytes}`
          }
        ]
      });
    } catch (createErr) {
      // Roll back reservation if record creation collided on concurrent idempotencyKey
      const quotaDayKey = reservation.dayKey;
      const quotaMonthKey = reservation.monthKey;
      const { releaseDownloadReservation: _unused } = require("../utils/downloadQuotaService");
      const DownloadQuotaUsage = require("../models/DownloadQuotaUsage");
      await Promise.all([
        DownloadQuotaUsage.findOneAndUpdate(
          { user: user._id, periodType: "daily", periodKey: quotaDayKey, usedCount: { $gt: 0 } },
          { $inc: { usedCount: -1 } }
        ),
        DownloadQuotaUsage.findOneAndUpdate(
          { user: user._id, periodType: "monthly", periodKey: quotaMonthKey, usedCount: { $gt: 0 } },
          { $inc: { usedCount: -1 } }
        )
      ]);
      if (createErr?.code === 11000 && idempotencyKey) {
        const existing = await DownloadRecord.findOne({ user: user._id, idempotencyKey }).lean();
        if (existing) {
          const token = createDownloadToken({ downloadId: existing.downloadId, userId: user._id, videoId: video._id });
          const quota = await getQuotaSummary(user, now);
          return res.status(200).json({
            success: true,
            idempotentReuse: true,
            downloadId: existing.downloadId,
            status: existing.status,
            fileSizeBytes: existing.fileSizeBytes,
            streamUrl: `/api/downloads/${existing.downloadId}/stream?token=${encodeURIComponent(token)}`,
            quota
          });
        }
      }
      throw createErr;
    }

    const token = createDownloadToken({ downloadId, userId: user._id, videoId: video._id });
    const quota = await getQuotaSummary(user, now);

    return res.status(201).json({
      success: true,
      downloadId,
      status: "reserved",
      fileSizeBytes: probe.fileSizeBytes,
      streamUrl: `/api/downloads/${downloadId}/stream?token=${encodeURIComponent(token)}`,
      quota
    });
  } catch (error) {
    console.error("Request Video Download Error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to initiate download." });
  }
};

/**
 * @desc    Securely stream reserved video download using short-lived signed token
 * @route   GET /api/downloads/:downloadId/stream?token=...
 * @access  Signed Token (bound to downloadId, userId, videoId)
 */
const streamVideoDownload = async (req, res) => {
  const { downloadId } = req.params;
  const token = String(req.query?.token || "");

  const verified = verifyDownloadToken(token);
  if (!verified.valid || verified.claims.did !== downloadId) {
    return res.status(401).json({
      success: false,
      code: "INVALID_DOWNLOAD_TOKEN",
      message: verified.reason || "Invalid or expired download token."
    });
  }

  let record;
  try {
    record = await DownloadRecord.findOne({ downloadId }).populate("video", "title videoUrl").lean();
    if (!record || !record.video || !record.video.videoUrl) {
      return res.status(404).json({ success: false, message: "Download record or video not found." });
    }

    if (
      record.user.toString() !== verified.claims.uid ||
      record.video._id.toString() !== verified.claims.vid
    ) {
      return res.status(403).json({ success: false, message: "Download token mismatch." });
    }

    if (record.status === "failed" || record.status === "cancelled") {
      return res.status(409).json({
        success: false,
        code: "DOWNLOAD_NOT_STREAMABLE",
        message: "This download failed or was cancelled. Please retry."
      });
    }

    const isDuplicateReuse = record.status === "duplicate_reuse";

    if (record.status === "reserved") {
      await DownloadRecord.findOneAndUpdate(
        { downloadId, status: "reserved" },
        {
          $set: { status: "streaming" },
          $push: { auditEvents: { action: "STREAM_STARTED", at: new Date(), details: "" } }
        }
      );
    }

    const upstream = await fetch(record.video.videoUrl);
    if (!upstream.ok || !upstream.body) {
      if (!isDuplicateReuse && !record.quotaConsumed) {
        await releaseDownloadReservation(downloadId, `Upstream storage returned HTTP ${upstream.status}`);
      }
      return res.status(502).json({
        success: false,
        code: "STREAM_SOURCE_FAILED",
        message: "Unable to stream video file from storage."
      });
    }

    const contentType = upstream.headers.get("content-type") || "video/mp4";
    const contentLength = upstream.headers.get("content-length");
    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", `attachment; filename="${sanitizeFilename(record.video.title)}"`);
    res.setHeader("Cache-Control", "private, no-store");
    if (contentLength) {
      res.setHeader("Content-Length", contentLength);
    }

    let bytesTransferred = 0;
    let streamDone = false;
    const nodeStream = Readable.fromWeb(upstream.body);

    const handleAbort = async (reason) => {
      if (streamDone) return;
      streamDone = true;
      nodeStream.destroy();
      if (!isDuplicateReuse && !record.quotaConsumed) {
        await releaseDownloadReservation(downloadId, reason).catch(() => {});
      }
    };

    req.on("close", () => {
      if (!res.writableFinished) {
        handleAbort("Client disconnected before download completed");
      }
    });

    nodeStream.on("data", (chunk) => {
      bytesTransferred += chunk.length;
    });

    nodeStream.on("error", async (err) => {
      await handleAbort(`Stream error: ${err.message}`);
      if (!res.headersSent) {
        res.status(502).json({ success: false, message: "Download stream interrupted." });
      } else {
        res.end();
      }
    });

    nodeStream.on("end", async () => {
      if (streamDone) return;
      streamDone = true;
      if (!isDuplicateReuse && !record.quotaConsumed) {
        await completeDownloadReservation(downloadId, bytesTransferred).catch(() => {});
      } else if (isDuplicateReuse) {
        await DownloadRecord.findOneAndUpdate(
          { downloadId },
          {
            $set: { completedAt: new Date(), bytesTransferred },
            $push: { auditEvents: { action: "DUPLICATE_STREAM_COMPLETED", at: new Date(), details: `${bytesTransferred} bytes` } }
          }
        ).catch(() => {});
      }
    });

    nodeStream.pipe(res);
  } catch (error) {
    console.error("Stream Video Download Error:", error.message);
    if (record && record.status !== "duplicate_reuse" && !record.quotaConsumed) {
      await releaseDownloadReservation(downloadId, error.message).catch(() => {});
    }
    if (!res.headersSent) {
      return res.status(500).json({ success: false, message: "Failed to stream video download." });
    }
  }
};

/**
 * @desc    Retry an eligible failed download
 * @route   POST /api/downloads/:downloadId/retry
 * @access  Private
 */
const retryFailedDownload = async (req, res) => {
  const { downloadId } = req.params;
  try {
    const user = await User.findById(req.user._id).lean();
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    const existing = await DownloadRecord.findOne({ downloadId, user: user._id });
    if (!existing) {
      return res.status(404).json({ success: false, message: "Download record not found." });
    }
    if (existing.status !== "failed") {
      return res.status(409).json({
        success: false,
        code: "RETRY_NOT_ELIGIBLE",
        message: `Only failed downloads can be retried (current status: ${existing.status}).`
      });
    }

    const video = await Video.findById(existing.video).select("_id title videoUrl").lean();
    if (!video || !video.videoUrl) {
      return res.status(404).json({ success: false, message: "Video is no longer available." });
    }

    const probe = await probeRemoteVideo(video.videoUrl);
    if (!probe.available) {
      return res.status(404).json({ success: false, message: probe.reason || "Video file unavailable." });
    }

    const now = new Date();
    const recentCompleted = await findRecentCompletedDownload(user._id, video._id, now);
    let planUsed = "free";
    let dayKey = getUtcDayKey(now);
    let monthKey = getUtcMonthKey(now);
    let nextStatus = "reserved";

    if (recentCompleted) {
      const summary = await getQuotaSummary(user, now);
      planUsed = summary.effectivePlan;
      nextStatus = "duplicate_reuse";
    } else {
      const reservation = await reserveQuotaAtomic(user, now);
      if (!reservation.ok) {
        return res.status(reservation.status || 429).json({
          success: false,
          code: reservation.code,
          message: reservation.message,
          quota: reservation.quota
        });
      }
      planUsed = reservation.planInfo.effectivePlan;
      dayKey = reservation.dayKey;
      monthKey = reservation.monthKey;
    }

    existing.status = nextStatus;
    existing.planUsed = planUsed;
    existing.fileSizeBytes = probe.fileSizeBytes || existing.fileSizeBytes;
    existing.quotaConsumed = false;
    existing.quotaDayKey = dayKey;
    existing.quotaMonthKey = monthKey;
    existing.reservedAt = now;
    existing.failedAt = null;
    existing.failureReason = "";
    existing.retryCount = (existing.retryCount || 0) + 1;
    existing.auditEvents.push({
      action: "DOWNLOAD_RETRIED",
      at: now,
      details: `Retry #${existing.retryCount} (${nextStatus})`
    });
    await existing.save();

    const token = createDownloadToken({
      downloadId: existing.downloadId,
      userId: user._id,
      videoId: video._id
    });
    const quota = await getQuotaSummary(user, now);

    return res.status(200).json({
      success: true,
      downloadId: existing.downloadId,
      status: existing.status,
      retryCount: existing.retryCount,
      fileSizeBytes: existing.fileSizeBytes,
      streamUrl: `/api/downloads/${existing.downloadId}/stream?token=${encodeURIComponent(token)}`,
      quota
    });
  } catch (error) {
    console.error("Retry Download Error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to retry download." });
  }
};

/**
 * @desc    Manage optional registered-device restriction (disabled by default)
 * @route   PATCH /api/downloads/devices
 * @access  Private
 */
const updateDeviceRestriction = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }
    const clientCtx = parseClientContext(req);
    const { enforceRegisteredDevices, registerCurrentDevice, removeDeviceId } = req.body || {};

    if (typeof enforceRegisteredDevices === "boolean") {
      user.enforceRegisteredDevices = enforceRegisteredDevices;
    }
    if (registerCurrentDevice) {
      const exists = user.registeredDevices.some((d) => d.deviceId === clientCtx.deviceFingerprint);
      if (!exists) {
        user.registeredDevices.push({
          deviceId: clientCtx.deviceFingerprint,
          label: `${clientCtx.browser} on ${clientCtx.os}`,
          registeredAt: new Date()
        });
      }
    }
    if (typeof removeDeviceId === "string" && removeDeviceId.trim()) {
      user.registeredDevices = user.registeredDevices.filter((d) => d.deviceId !== removeDeviceId.trim());
    }
    await user.save();

    return res.status(200).json({
      success: true,
      enforceRegisteredDevices: user.enforceRegisteredDevices,
      registeredDevices: user.registeredDevices
    });
  } catch (error) {
    console.error("Update Device Restriction Error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to update device settings." });
  }
};

/**
 * @desc    Admin audit view of all download records and suspicious activity
 * @route   GET /api/downloads/admin/audit
 * @access  Private (Admin only)
 */
const getAdminDownloadAudit = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(String(req.query?.page || "1"), 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(String(req.query?.limit || "25"), 10) || 25));
    const skip = (page - 1) * limit;
    const statusFilter = String(req.query?.status || "").trim();
    const suspiciousOnly = String(req.query?.suspiciousOnly || "") === "true";

    const query = {};
    if (statusFilter) query.status = statusFilter;
    if (suspiciousOnly) query["suspiciousFlags.0"] = { $exists: true };

    const [records, totalCount, suspiciousCount, failedCount, completedCount] = await Promise.all([
      DownloadRecord.find(query)
        .populate("user", "username displayName email subscriptionPlan subscriptionStatus")
        .populate("video", "title videoType")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      DownloadRecord.countDocuments(query),
      DownloadRecord.countDocuments({ "suspiciousFlags.0": { $exists: true } }),
      DownloadRecord.countDocuments({ status: "failed" }),
      DownloadRecord.countDocuments({ status: "completed" })
    ]);

    return res.status(200).json({
      success: true,
      records,
      totalCount,
      page,
      totalPages: Math.max(1, Math.ceil(totalCount / limit)),
      summary: {
        suspiciousCount,
        failedCount,
        completedCount
      }
    });
  } catch (error) {
    console.error("Admin Download Audit Error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to fetch admin download audit." });
  }
};

module.exports = {
  getDownloadPlans,
  getDownloadQuota,
  getDownloadHistory,
  requestVideoDownload,
  streamVideoDownload,
  retryFailedDownload,
  updateDeviceRestriction,
  getAdminDownloadAudit
};

