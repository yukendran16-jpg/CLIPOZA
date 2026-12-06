const mongoose = require("mongoose");
const User = require("../models/User");
const PaymentRecord = require("../models/PaymentRecord");
const SubscriptionRecord = require("../models/SubscriptionRecord");
const DownloadQuotaUsage = require("../models/DownloadQuotaUsage");
const WatchTimeUsage = require("../models/WatchTimeUsage");
const {
  PLAN_RANK,
  BILLING_DURATIONS,
  getSubscriptionCatalog,
  getPlanConfig,
  getPlanDurationPriceInr
} = require("../utils/subscriptionConfig");
const {
  resolveEffectivePlan,
  getUtcDayKey,
  getNextUtcMidnightIso
} = require("../utils/downloadQuotaService");
const {
  getRazorpayCredentials,
  createRazorpayOrder,
  fetchRazorpayPayment,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature
} = require("../utils/razorpayService");
const {
  generateInvoiceNumber,
  renderInvoiceHtml
} = require("../utils/invoiceService");
const {
  isEmailConfigured,
  sendPaymentSuccessEmail,
  sendPaymentFailureEmail,
  sendCancellationEmail
} = require("../utils/emailService");
const { processExpiredSubscriptionForUser } = require("../utils/subscriptionExpiryService");

const addDays = (baseDate, days) => {
  const d = new Date(baseDate.getTime());
  d.setUTCDate(d.getUTCDate() + days);
  return d;
};

/**
 * Shared idempotent activation helper used by both `/verify` and `/webhook`.
 */
const activatePaidMembershipHelper = async ({
  user,
  payment,
  razorpayPaymentId,
  razorpaySignature = null,
  verifiedVia = "checkout_verify",
  now = new Date()
}) => {
  if (payment.status === "paid") {
    const existingSub = payment.subscription
      ? await SubscriptionRecord.findById(payment.subscription)
      : await SubscriptionRecord.findOne({ user: user._id });
    return { alreadyActivated: true, payment, subscription: existingSub, user };
  }

  // Duplicate payment_id guard across different orders
  if (razorpayPaymentId) {
    const duplicatePayment = await PaymentRecord.findOne({
      razorpayPaymentId,
      _id: { $ne: payment._id }
    });
    if (duplicatePayment) {
      const err = new Error("Duplicate Razorpay payment ID detected.");
      err.statusCode = 409;
      err.code = "DUPLICATE_PAYMENT_ID";
      throw err;
    }
  }

  const durationCfg = BILLING_DURATIONS[payment.billingDuration] || BILLING_DURATIONS.monthly;
  const previousPlan = user.subscriptionPlan || "free";
  const currentExpiry = user.subscriptionExpiresAt ? new Date(user.subscriptionExpiresAt) : null;
  const hasActiveSamePlan =
    previousPlan === payment.planId &&
    currentExpiry &&
    Number.isFinite(currentExpiry.getTime()) &&
    currentExpiry.getTime() > now.getTime();

  // Renewals extend from current expiry; new upgrades start from now
  const startDate = hasActiveSamePlan ? currentExpiry : now;
  const expiryDate = addDays(startDate, durationCfg.days);

  const invoiceNumber = payment.invoiceNumber || generateInvoiceNumber(now);
  payment.status = "paid";
  payment.razorpayPaymentId = razorpayPaymentId;
  payment.signatureVerified = Boolean(razorpaySignature || verifiedVia === "webhook");
  payment.paidAt = now;
  payment.invoiceNumber = invoiceNumber;
  payment.failureReason = "";
  if (verifiedVia === "webhook" && !payment.webhookEventsProcessed.includes("payment.captured")) {
    payment.webhookEventsProcessed.push("payment.captured");
  }
  await payment.save();

  user.subscriptionPlan = payment.planId;
  user.subscriptionStatus = "active";
  user.subscriptionExpiresAt = expiryDate;
  await user.save();

  let subRecord = await SubscriptionRecord.findOne({ user: user._id });
  const action = hasActiveSamePlan
    ? "SUBSCRIPTION_RENEWED"
    : PLAN_RANK[payment.planId] > PLAN_RANK[previousPlan]
    ? "SUBSCRIPTION_UPGRADED"
    : "SUBSCRIPTION_ACTIVATED";

  if (!subRecord) {
    subRecord = new SubscriptionRecord({
      user: user._id,
      plan: payment.planId,
      previousPlan,
      billingDuration: payment.billingDuration,
      status: "active",
      startDate: now,
      expiryDate,
      history: [
        {
          action,
          fromPlan: previousPlan,
          toPlan: payment.planId,
          at: now,
          paymentRecord: payment._id,
          note: `Activated ${payment.planName} (${payment.billingDuration}) via Razorpay Test Mode.`
        }
      ]
    });
  } else {
    subRecord.previousPlan = previousPlan;
    subRecord.plan = payment.planId;
    subRecord.billingDuration = payment.billingDuration;
    subRecord.status = "active";
    if (!hasActiveSamePlan) {
      subRecord.startDate = now;
    }
    subRecord.expiryDate = expiryDate;
    subRecord.pendingDowngradePlan = null;
    subRecord.pendingDowngradeEffectiveAt = null;
    subRecord.cancellation = { cancelledAt: null, reason: "", effectiveAt: null };
    subRecord.history.push({
      action,
      fromPlan: previousPlan,
      toPlan: payment.planId,
      at: now,
      paymentRecord: payment._id,
      note: `${hasActiveSamePlan ? "Renewed" : "Activated"} ${payment.planName} (${payment.billingDuration}) via Razorpay Test Mode.`
    });
  }
  await subRecord.save();

  const invoiceUrl = `/api/membership/invoices/${encodeURIComponent(invoiceNumber)}/download`;
  sendPaymentSuccessEmail({ user, payment, subscription: subRecord, invoiceUrl }).catch(() => {});

  return {
    alreadyActivated: false,
    payment,
    subscription: subRecord,
    user,
    invoiceUrl
  };
};

// GET /api/membership/plans
exports.getPlans = async (req, res) => {
  try {
    const catalog = getSubscriptionCatalog();
    const creds = getRazorpayCredentials();

    let currentPlan = "free";
    let subscriptionStatus = "active";
    let subscriptionExpiresAt = null;
    if (req.user) {
      await processExpiredSubscriptionForUser(req.user._id);
      const freshUser = await User.findById(req.user._id).select(
        "subscriptionPlan subscriptionStatus subscriptionExpiresAt"
      );
      const effective = resolveEffectivePlan(freshUser || req.user);
      currentPlan = effective.effectivePlan;
      subscriptionStatus = effective.subscriptionStatus;
      subscriptionExpiresAt = effective.subscriptionExpiresAt;
    }

    return res.status(200).json({
      plans: Object.values(catalog),
      durations: Object.values(BILLING_DURATIONS),
      gateway: {
        provider: "razorpay",
        mode: "test",
        configured: Boolean(creds.configured),
        keyId: creds.configured ? creds.keyId : null
      },
      currentMembership: req.user
        ? {
            plan: currentPlan,
            status: subscriptionStatus,
            expiresAt: subscriptionExpiresAt
          }
        : null
    });
  } catch (err) {
    console.error("getPlans error:", err);
    return res.status(500).json({ message: "Failed to load subscription plans." });
  }
};

// GET /api/membership/dashboard
exports.getDashboard = async (req, res) => {
  try {
    const now = new Date();
    await processExpiredSubscriptionForUser(req.user._id, now);
    const user = await User.findById(req.user._id).select(
      "username displayName email role subscriptionPlan subscriptionStatus subscriptionExpiresAt"
    );
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    const effective = resolveEffectivePlan(user, now);
    const planCfg = getPlanConfig(effective.effectivePlan);
    const dayKey = getUtcDayKey(now);

    const [subRecord, downloadUsage, watchUsage, payments] = await Promise.all([
      SubscriptionRecord.findOne({ user: user._id }).lean(),
      DownloadQuotaUsage.findOne({ user: user._id, dayKey }).lean(),
      WatchTimeUsage.findOne({ user: user._id, dayKey }).lean(),
      PaymentRecord.find({ user: user._id }).sort({ createdAt: -1 }).limit(25).lean()
    ]);

    const downloadsUsedToday = downloadUsage?.count || 0;
    const downloadsRemainingToday = planCfg.entitlements.isDownloadUnlimited
      ? null
      : Math.max(0, (planCfg.entitlements.dailyDownloadLimit || 0) - downloadsUsedToday);

    const watchSecondsToday = watchUsage?.secondsWatched || 0;
    const watchMinutesUsedToday = Math.floor(watchSecondsToday / 60);
    const dailyWatchLimitMinutes = planCfg.entitlements.dailyWatchMinutesLimit;
    const watchMinutesRemainingToday =
      dailyWatchLimitMinutes === null
        ? null
        : Math.max(0, dailyWatchLimitMinutes - watchMinutesUsedToday);

    const expiresAtMs = effective.subscriptionExpiresAt
      ? new Date(effective.subscriptionExpiresAt).getTime()
      : null;
    const remainingDays =
      expiresAtMs && expiresAtMs > now.getTime()
        ? Math.ceil((expiresAtMs - now.getTime()) / (24 * 60 * 60 * 1000))
        : 0;

    const creds = getRazorpayCredentials();

    return res.status(200).json({
      membership: {
        plan: effective.effectivePlan,
        configuredPlan: effective.configuredPlan,
        label: planCfg.label,
        status: subRecord?.status || effective.subscriptionStatus,
        startDate: subRecord?.startDate || null,
        expiryDate: effective.subscriptionExpiresAt,
        renewalDate:
          subRecord?.status === "active" && effective.effectivePlan !== "free"
            ? effective.subscriptionExpiresAt
            : null,
        remainingDays,
        billingDuration: subRecord?.billingDuration || "monthly",
        pendingDowngradePlan: subRecord?.pendingDowngradePlan || null,
        pendingDowngradeEffectiveAt: subRecord?.pendingDowngradeEffectiveAt || null,
        cancelledAt: subRecord?.cancellation?.cancelledAt || null
      },
      entitlements: planCfg.entitlements,
      usage: {
        dayKey,
        nextResetAt: getNextUtcMidnightIso(now),
        downloadsUsedToday,
        dailyDownloadLimit: planCfg.entitlements.dailyDownloadLimit,
        downloadsRemainingToday,
        isDownloadUnlimited: planCfg.entitlements.isDownloadUnlimited,
        watchSecondsToday,
        watchMinutesUsedToday,
        dailyWatchMinutesLimit: dailyWatchLimitMinutes,
        watchMinutesRemainingToday,
        isWatchUnlimited: planCfg.entitlements.isWatchUnlimited
      },
      billingHistory: payments.map((p) => ({
        id: p._id,
        orderId: p.razorpayOrderId,
        paymentId: p.razorpayPaymentId || null,
        plan: p.planId,
        billingDuration: p.billingDuration,
        amountInr: p.amountInr,
        currency: p.currency,
        status: p.status,
        invoiceNumber: p.invoiceNumber || null,
        invoiceUrl: p.invoiceNumber
          ? `/api/membership/invoices/${encodeURIComponent(p.invoiceNumber)}/download`
          : null,
        failureReason: p.failureReason || null,
        paidAt: p.paidAt || null,
        createdAt: p.createdAt
      })),
      diagnostics: {
        gatewayConfigured: Boolean(creds.configured),
        gatewayMode: "test",
        emailConfigured: isEmailConfigured()
      }
    });
  } catch (err) {
    console.error("getDashboard error:", err);
    return res.status(500).json({ message: "Failed to load subscription dashboard." });
  }
};

// POST /api/membership/orders
exports.createOrder = async (req, res) => {
  try {
    const plan = String(req.body?.plan || "").trim().toLowerCase();
    const billingDuration = String(req.body?.billingDuration || "monthly")
      .trim()
      .toLowerCase();
    const idempotencyKey = String(
      req.body?.idempotencyKey || req.headers["x-idempotency-key"] || ""
    ).trim();

    if (!["bronze", "silver", "gold"].includes(plan)) {
      return res.status(400).json({
        code: "INVALID_PLAN",
        message: "Only Bronze, Silver, and Gold paid plans support checkout orders."
      });
    }
    if (!BILLING_DURATIONS[billingDuration]) {
      return res.status(400).json({
        code: "INVALID_BILLING_DURATION",
        message: "Billing duration must be monthly, quarterly, or yearly."
      });
    }

    const priceInr = getPlanDurationPriceInr(plan, billingDuration);
    if (priceInr === null || priceInr <= 0) {
      return res.status(400).json({
        code: "DURATION_PRICE_UNCONFIRMED",
        message: `Pricing for ${plan} (${billingDuration}) is not configured yet.`
      });
    }

    const creds = getRazorpayCredentials();
    if (!creds.configured) {
      return res.status(503).json({
        code: "RAZORPAY_NOT_CONFIGURED",
        message: "Razorpay Test Mode credentials are not configured on the backend."
      });
    }

    const now = new Date();
    await processExpiredSubscriptionForUser(req.user._id, now);
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    const effective = resolveEffectivePlan(user, now);
    if (PLAN_RANK[plan] < PLAN_RANK[effective.effectivePlan]) {
      return res.status(400).json({
        code: "USE_SCHEDULED_DOWNGRADE",
        message: `You are currently on ${effective.effectivePlan}. Use scheduled downgrade to switch to ${plan} at expiry.`
      });
    }

    if (idempotencyKey) {
      const existing = await PaymentRecord.findOne({
        user: user._id,
        idempotencyKey
      });
      if (existing) {
        if (existing.status === "paid") {
          return res.status(409).json({
            code: "ORDER_ALREADY_PAID",
            message: "This checkout request has already been completed."
          });
        }
        if (existing.status === "created") {
          return res.status(200).json({
            reused: true,
            orderId: existing.razorpayOrderId,
            amountPaise: existing.amountPaise,
            amountInr: existing.amountInr,
            currency: existing.currency,
            keyId: creds.keyId,
            plan: existing.planId,
            billingDuration: existing.billingDuration,
            prefill: {
              name: user.displayName || user.username,
              email: user.email
            }
          });
        }
      }
    }

    const amountPaise = Math.round(priceInr * 100);
    const receipt = `clipoza_${String(user._id).slice(-8)}_${Date.now()}`;
    const order = await createRazorpayOrder({
      amountPaise,
      currency: "INR",
      receipt,
      notes: {
        userId: String(user._id),
        plan,
        billingDuration
      }
    });

    const isRenewal = effective.effectivePlan === plan;
    const isUpgrade = PLAN_RANK[plan] > PLAN_RANK[effective.effectivePlan];
    const planCfg = getPlanConfig(plan);
    const actionType = isRenewal ? "renewal" : isUpgrade ? "upgrade" : "new";

    await PaymentRecord.create({
      user: user._id,
      planId: plan,
      planName: planCfg.label,
      billingDuration,
      actionType,
      amountInr: priceInr,
      amountPaise,
      currency: "INR",
      status: "created",
      razorpayOrderId: order.id,
      idempotencyKey: idempotencyKey || null
    });

    return res.status(201).json({
      reused: false,
      orderId: order.id,
      amountPaise,
      amountInr: priceInr,
      currency: "INR",
      keyId: creds.keyId,
      plan,
      billingDuration,
      isRenewal,
      isUpgrade,
      prefill: {
        name: user.displayName || user.username,
        email: user.email
      }
    });
  } catch (err) {
    console.error("createOrder error:", err);
    return res.status(err.statusCode || 500).json({
      code: err.code || "ORDER_CREATION_FAILED",
      message: err.message || "Failed to create Razorpay Test Mode order."
    });
  }
};

// POST /api/membership/verify
exports.verifyPayment = async (req, res) => {
  try {
    const orderId = String(req.body?.razorpay_order_id || "").trim();
    const paymentId = String(req.body?.razorpay_payment_id || "").trim();
    const signature = String(req.body?.razorpay_signature || "").trim();

    if (!orderId || !paymentId || !signature) {
      return res.status(400).json({
        code: "MISSING_PAYMENT_FIELDS",
        message: "razorpay_order_id, razorpay_payment_id, and razorpay_signature are required."
      });
    }

    const payment = await PaymentRecord.findOne({ razorpayOrderId: orderId });
    if (!payment) {
      return res.status(404).json({
        code: "PAYMENT_ORDER_NOT_FOUND",
        message: "Payment order record was not found."
      });
    }

    if (String(payment.user) !== String(req.user._id)) {
      return res.status(403).json({
        code: "FORBIDDEN_ORDER_ACCESS",
        message: "You do not own this payment order."
      });
    }

    if (payment.status === "paid") {
      return res.status(200).json({
        verified: true,
        alreadyVerified: true,
        plan: payment.planId,
        invoiceNumber: payment.invoiceNumber,
        invoiceUrl: payment.invoiceNumber
          ? `/api/membership/invoices/${encodeURIComponent(payment.invoiceNumber)}/download`
          : null
      });
    }

    const signatureValid = verifyRazorpayPaymentSignature({
      orderId,
      paymentId,
      signature
    });

    if (!signatureValid) {
      payment.status = "failed";
      payment.failureReason = "Invalid Razorpay payment signature.";
      await payment.save();
      const user = await User.findById(req.user._id);
      if (user) {
        sendPaymentFailureEmail({ user, payment }).catch(() => {});
      }
      return res.status(400).json({
        code: "INVALID_PAYMENT_SIGNATURE",
        message: "Payment signature verification failed."
      });
    }

    // Authoritative server-to-server check with Razorpay Test API
    const rpPayment = await fetchRazorpayPayment(paymentId);
    const amountMatches = Number(rpPayment?.amount) === Number(payment.amountPaise);
    const currencyMatches = String(rpPayment?.currency || "").toUpperCase() === "INR";
    const orderMatches = String(rpPayment?.order_id || "") === orderId;
    const statusOk = ["captured", "authorized"].includes(
      String(rpPayment?.status || "").toLowerCase()
    );

    if (!amountMatches || !currencyMatches || !orderMatches || !statusOk) {
      payment.status = "failed";
      payment.razorpayPaymentId = paymentId;
      payment.failureReason = `Razorpay payment verification mismatch (status=${rpPayment?.status}, amount=${rpPayment?.amount}, currency=${rpPayment?.currency}).`;
      await payment.save();
      const user = await User.findById(req.user._id);
      if (user) {
        sendPaymentFailureEmail({ user, payment }).catch(() => {});
      }
      return res.status(400).json({
        code: "PAYMENT_AMOUNT_OR_STATUS_MISMATCH",
        message: "Payment amount, currency, or status could not be verified."
      });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    const result = await activatePaidMembershipHelper({
      user,
      payment,
      razorpayPaymentId: paymentId,
      razorpaySignature: signature,
      verifiedVia: "checkout_verify"
    });

    return res.status(200).json({
      verified: true,
      alreadyVerified: result.alreadyActivated,
      plan: result.user.subscriptionPlan,
      status: result.user.subscriptionStatus,
      expiresAt: result.user.subscriptionExpiresAt,
      invoiceNumber: result.payment.invoiceNumber,
      invoiceUrl: result.invoiceUrl
    });
  } catch (err) {
    console.error("verifyPayment error:", err);
    return res.status(err.statusCode || 500).json({
      code: err.code || "PAYMENT_VERIFICATION_ERROR",
      message: err.message || "Failed to verify Razorpay payment."
    });
  }
};

// POST /api/membership/payment-status
exports.recordPaymentStatus = async (req, res) => {
  try {
    const orderId = String(req.body?.razorpay_order_id || "").trim();
    const status = String(req.body?.status || "").trim().toLowerCase();
    const reason = String(req.body?.reason || "").trim().slice(0, 300);

    if (!orderId || !["failed", "cancelled"].includes(status)) {
      return res.status(400).json({
        message: "razorpay_order_id and status ('failed' or 'cancelled') are required."
      });
    }

    const payment = await PaymentRecord.findOne({ razorpayOrderId: orderId });
    if (!payment) {
      return res.status(404).json({ message: "Payment order not found." });
    }
    if (String(payment.user) !== String(req.user._id)) {
      return res.status(403).json({ message: "Forbidden." });
    }
    if (payment.status === "paid") {
      return res.status(409).json({ message: "Order is already paid." });
    }

    payment.status = status;
    payment.failureReason =
      reason || (status === "cancelled" ? "User dismissed Razorpay checkout." : "Payment failed.");
    await payment.save();

    if (status === "failed") {
      const user = await User.findById(req.user._id);
      if (user) {
        sendPaymentFailureEmail({ user, payment }).catch(() => {});
      }
    }

    return res.status(200).json({
      updated: true,
      orderId,
      status: payment.status
    });
  } catch (err) {
    console.error("recordPaymentStatus error:", err);
    return res.status(500).json({ message: "Failed to update payment status." });
  }
};

// POST /api/membership/webhook
exports.handleWebhook = async (req, res) => {
  try {
    const signature = String(req.headers["x-razorpay-signature"] || "").trim();
    const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));

    const valid = verifyRazorpayWebhookSignature({ rawBody, signature });
    if (!valid) {
      return res.status(401).json({
        code: "INVALID_WEBHOOK_SIGNATURE",
        message: "Invalid Razorpay webhook signature."
      });
    }

    const event = String(req.body?.event || "");
    const paymentEntity = req.body?.payload?.payment?.entity;
    const orderEntity = req.body?.payload?.order?.entity;
    const orderId = paymentEntity?.order_id || orderEntity?.id;

    if (!orderId) {
      return res.status(200).json({ received: true, ignored: "No order ID in payload." });
    }

    const payment = await PaymentRecord.findOne({ razorpayOrderId: orderId });
    if (!payment) {
      return res.status(200).json({ received: true, ignored: "Unknown order ID." });
    }

    if (event === "payment.captured" || event === "order.paid") {
      if (payment.status === "paid") {
        return res.status(200).json({ received: true, idempotent: true });
      }
      if (
        paymentEntity &&
        (Number(paymentEntity.amount) !== Number(payment.amountPaise) ||
          String(paymentEntity.currency || "").toUpperCase() !== "INR")
      ) {
        return res.status(400).json({
          code: "WEBHOOK_AMOUNT_MISMATCH",
          message: "Webhook payment amount or currency mismatch."
        });
      }
      const user = await User.findById(payment.user);
      if (user) {
        await activatePaidMembershipHelper({
          user,
          payment,
          razorpayPaymentId: paymentEntity?.id || `webhook_${orderId}`,
          verifiedVia: "webhook"
        });
      }
      return res.status(200).json({ received: true, activated: true });
    }

    if (event === "payment.failed" && payment.status === "created") {
      payment.status = "failed";
      payment.razorpayPaymentId = paymentEntity?.id || payment.razorpayPaymentId;
      payment.failureReason =
        paymentEntity?.error_description || "Payment failed notification received via webhook.";
      await payment.save();
      const user = await User.findById(payment.user);
      if (user) {
        sendPaymentFailureEmail({ user, payment }).catch(() => {});
      }
      return res.status(200).json({ received: true, markedFailed: true });
    }

    return res.status(200).json({ received: true });
  } catch (err) {
    console.error("handleWebhook error:", err);
    return res.status(err.statusCode || 500).json({ message: "Webhook processing error." });
  }
};

// POST /api/membership/downgrade
exports.scheduleDowngrade = async (req, res) => {
  try {
    const targetPlan = String(req.body?.targetPlan || "").trim().toLowerCase();
    if (!["free", "bronze", "silver"].includes(targetPlan)) {
      return res.status(400).json({ message: "Invalid targetPlan for downgrade." });
    }

    const now = new Date();
    await processExpiredSubscriptionForUser(req.user._id, now);
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: "User not found." });

    const effective = resolveEffectivePlan(user, now);
    if (effective.effectivePlan === "free") {
      return res.status(400).json({
        message: "You are already on the Free plan."
      });
    }
    if (PLAN_RANK[targetPlan] >= PLAN_RANK[effective.effectivePlan]) {
      return res.status(400).json({
        message: `Target plan ${targetPlan} must be lower than your current ${effective.effectivePlan} plan.`
      });
    }

    let subRecord = await SubscriptionRecord.findOne({ user: user._id });
    if (!subRecord) {
      subRecord = new SubscriptionRecord({
        user: user._id,
        plan: effective.effectivePlan,
        billingDuration: "monthly",
        status: user.subscriptionStatus || "active",
        startDate: now,
        expiryDate: user.subscriptionExpiresAt
      });
    }

    subRecord.pendingDowngradePlan = targetPlan;
    subRecord.pendingDowngradeEffectiveAt = user.subscriptionExpiresAt;
    subRecord.history.push({
      action: "DOWNGRADE_SCHEDULED",
      fromPlan: effective.effectivePlan,
      toPlan: targetPlan,
      at: now,
      note: `Scheduled downgrade to ${targetPlan} at period expiry.`
    });
    await subRecord.save();

    return res.status(200).json({
      scheduled: true,
      currentPlan: effective.effectivePlan,
      pendingDowngradePlan: targetPlan,
      effectiveAt: user.subscriptionExpiresAt
    });
  } catch (err) {
    console.error("scheduleDowngrade error:", err);
    return res.status(500).json({ message: "Failed to schedule plan downgrade." });
  }
};

// POST /api/membership/cancel
exports.cancelSubscription = async (req, res) => {
  try {
    const reason = String(req.body?.reason || "User requested cancellation").trim().slice(0, 300);
    const now = new Date();
    await processExpiredSubscriptionForUser(req.user._id, now);
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: "User not found." });

    const effective = resolveEffectivePlan(user, now);
    if (effective.effectivePlan === "free") {
      return res.status(400).json({
        message: "Free plan does not require cancellation."
      });
    }

    user.subscriptionStatus = "cancelled";
    await user.save();

    let subRecord = await SubscriptionRecord.findOne({ user: user._id });
    if (!subRecord) {
      subRecord = new SubscriptionRecord({
        user: user._id,
        plan: effective.effectivePlan,
        billingDuration: "monthly",
        status: "cancelled",
        startDate: now,
        expiryDate: user.subscriptionExpiresAt
      });
    }
    subRecord.status = "cancelled";
    subRecord.pendingDowngradePlan = "free";
    subRecord.pendingDowngradeEffectiveAt = user.subscriptionExpiresAt;
    subRecord.cancellation = {
      cancelledAt: now,
      reason,
      effectiveAt: user.subscriptionExpiresAt
    };
    subRecord.history.push({
      action: "SUBSCRIPTION_CANCELLED",
      fromPlan: effective.effectivePlan,
      toPlan: "free",
      at: now,
      note: `Cancelled by user; paid validity retained until ${
        user.subscriptionExpiresAt ? new Date(user.subscriptionExpiresAt).toISOString() : "expiry"
      }.`
    });
    await subRecord.save();

    sendCancellationEmail({ user, subscription: subRecord }).catch(() => {});

    return res.status(200).json({
      cancelled: true,
      plan: effective.effectivePlan,
      status: "cancelled",
      validUntil: user.subscriptionExpiresAt
    });
  } catch (err) {
    console.error("cancelSubscription error:", err);
    return res.status(500).json({ message: "Failed to cancel subscription." });
  }
};

// GET /api/membership/invoices/:invoiceNumber/download
exports.downloadInvoice = async (req, res) => {
  try {
    const invoiceNumber = String(req.params.invoiceNumber || "").trim();
    const payment = await PaymentRecord.findOne({ invoiceNumber }).lean();
    if (!payment || payment.status !== "paid") {
      return res.status(404).json({ message: "Invoice not found." });
    }

    const isOwner = String(payment.user) === String(req.user._id);
    const isAdmin = req.user.role === "admin";
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: "You do not have permission to access this invoice." });
    }

    const [user, subscription] = await Promise.all([
      User.findById(payment.user).select("username displayName email").lean(),
      SubscriptionRecord.findOne({ user: payment.user }).lean()
    ]);

    const html = renderInvoiceHtml({ payment, subscription, user });
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    if (req.query.preview !== "1") {
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="CLIPOZA-Invoice-${invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, "")}.html"`
      );
    }
    return res.status(200).send(html);
  } catch (err) {
    console.error("downloadInvoice error:", err);
    return res.status(500).json({ message: "Failed to generate invoice." });
  }
};

// GET /api/membership/admin/overview
exports.getAdminOverview = async (req, res) => {
  try {
    const statusFilter = String(req.query.status || "").trim().toLowerCase();
    const planFilter = String(req.query.plan || "").trim().toLowerCase();
    const paymentQuery = {};
    if (["created", "paid", "failed", "cancelled"].includes(statusFilter)) {
      paymentQuery.status = statusFilter;
    }
    if (["bronze", "silver", "gold"].includes(planFilter)) {
      paymentQuery.planId = planFilter;
    }

    const [planCounts, paidSummary, recentPayments, activeSubscriptions] = await Promise.all([
      User.aggregate([
        {
          $group: {
            _id: { plan: "$subscriptionPlan", status: "$subscriptionStatus" },
            count: { $sum: 1 }
          }
        }
      ]),
      PaymentRecord.aggregate([
        { $match: { status: "paid" } },
        {
          $group: {
            _id: null,
            totalInr: { $sum: "$amountInr" },
            count: { $sum: 1 }
          }
        }
      ]),
      PaymentRecord.find(paymentQuery)
        .sort({ createdAt: -1 })
        .limit(50)
        .populate("user", "username displayName email")
        .lean(),
      SubscriptionRecord.find()
        .sort({ updatedAt: -1 })
        .limit(50)
        .populate("user", "username displayName email subscriptionPlan subscriptionStatus")
        .lean()
    ]);

    return res.status(200).json({
      summary: {
        planDistribution: planCounts,
        totalPaidRevenueInr: paidSummary[0]?.totalInr || 0,
        totalPaidTransactions: paidSummary[0]?.count || 0,
        gatewayMode: "test",
        gatewayConfigured: Boolean(getRazorpayCredentials().configured),
        emailConfigured: isEmailConfigured()
      },
      payments: recentPayments.map((p) => ({
        id: p._id,
        user: p.user,
        orderId: p.razorpayOrderId,
        paymentId: p.razorpayPaymentId || null,
        plan: p.planId,
        billingDuration: p.billingDuration,
        amountInr: p.amountInr,
        status: p.status,
        verifiedVia: p.signatureVerified ? "verified" : null,
        invoiceNumber: p.invoiceNumber || null,
        invoiceUrl: p.invoiceNumber
          ? `/api/membership/invoices/${encodeURIComponent(p.invoiceNumber)}/download`
          : null,
        failureReason: p.failureReason || null,
        paidAt: p.paidAt || null,
        createdAt: p.createdAt
      })),
      subscriptions: activeSubscriptions
    });
  } catch (err) {
    console.error("getAdminOverview error:", err);
    return res.status(500).json({ message: "Failed to load admin subscription overview." });
  }
};
