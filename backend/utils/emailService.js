/**
 * Configurable Email Notification Service.
 * Reuses SMTP configuration when present (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_FROM).
 * Never fakes email delivery when no real provider is configured.
 */

const isEmailConfigured = () => {
  return Boolean(
    process.env.SMTP_HOST &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASS &&
      (process.env.EMAIL_FROM || process.env.SMTP_USER)
  );
};

const getSupportEmail = () =>
  (process.env.SUPPORT_EMAIL || "support@clipoza.local").trim();

const sendEmailNotification = async ({ to, subject, text, html }) => {
  if (!to || typeof to !== "string") {
    return { sent: false, skipped: true, reason: "MISSING_RECIPIENT" };
  }

  if (!isEmailConfigured()) {
    return {
      sent: false,
      skipped: true,
      configured: false,
      reason: "EMAIL_NOT_CONFIGURED"
    };
  }

  // Optional dynamic require of nodemailer if installed in environment
  let nodemailer;
  try {
    nodemailer = require("nodemailer");
  } catch {
    return {
      sent: false,
      skipped: true,
      configured: false,
      reason: "NODEMAILER_NOT_INSTALLED"
    };
  }

  try {
    const port = Number(process.env.SMTP_PORT || 587) || 587;
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });

    const info = await transporter.sendMail({
      from: process.env.EMAIL_FROM || process.env.SMTP_USER,
      to,
      subject,
      text,
      html
    });

    return { sent: true, messageId: info?.messageId || null };
  } catch (err) {
    console.warn("Email notification delivery error:", err.message);
    return { sent: false, skipped: false, error: err.message };
  }
};

const sendPaymentSuccessEmail = async ({ user, payment, subscription, invoiceUrl }) => {
  const support = getSupportEmail();
  const startStr = subscription.startDate ? new Date(subscription.startDate).toISOString() : "N/A";
  const expStr = subscription.expiryDate ? new Date(subscription.expiryDate).toISOString() : "N/A";
  return sendEmailNotification({
    to: user.email,
    subject: `CLIPOZA Payment Receipt & ${payment.planName} Plan Activation (${payment.invoiceNumber})`,
    text: [
      `Hello ${user.displayName || user.username},`,
      `Your CLIPOZA ${payment.planName} (${payment.billingDuration}) payment succeeded.`,
      `Invoice: ${payment.invoiceNumber}`,
      `Amount Paid: ${payment.amountInr} ${payment.currency}`,
      `Payment ID: ${payment.razorpayPaymentId}`,
      `Order ID: ${payment.razorpayOrderId}`,
      `Start Date: ${startStr}`,
      `Expiry Date: ${expStr}`,
      `Manual renewal is available before expiry. Invoice: ${invoiceUrl}`,
      `Support: ${support}`
    ].join("\n")
  });
};

const sendPaymentFailureEmail = async ({ user, payment }) => {
  return sendEmailNotification({
    to: user.email,
    subject: `CLIPOZA Payment Failed (${payment.planName} Plan)`,
    text: `Hello ${user.displayName || user.username}, your payment for order ${payment.razorpayOrderId} failed (${payment.failureReason || "Transaction incomplete"}). No membership charge was activated. Support: ${getSupportEmail()}`
  });
};

const sendCancellationEmail = async ({ user, subscription }) => {
  const expStr = subscription.expiryDate ? new Date(subscription.expiryDate).toISOString() : "End of period";
  return sendEmailNotification({
    to: user.email,
    subject: "CLIPOZA Subscription Renewal Cancelled",
    text: `Hello ${user.displayName || user.username}, renewal for your ${subscription.plan} membership has been cancelled. Your benefits remain active until ${expStr}. Support: ${getSupportEmail()}`
  });
};

const sendExpiryEmail = async ({ user, previousPlan, isReminder = false }) => {
  return sendEmailNotification({
    to: user.email,
    subject: isReminder
      ? `CLIPOZA ${previousPlan} Subscription Expiring Soon`
      : `CLIPOZA ${previousPlan} Subscription Expired`,
    text: isReminder
      ? `Hello ${user.displayName || user.username}, your ${previousPlan} membership will expire soon. Renew manually from /subscription to keep paid benefits.`
      : `Hello ${user.displayName || user.username}, your ${previousPlan} membership has expired and your account has been moved to the Free plan. All your videos, history, playlists, and downloads remain intact.`
  });
};

module.exports = {
  isEmailConfigured,
  getSupportEmail,
  sendEmailNotification,
  sendPaymentSuccessEmail,
  sendPaymentFailureEmail,
  sendCancellationEmail,
  sendExpiryEmail
};

