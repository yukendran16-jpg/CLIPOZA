const crypto = require("crypto");

const getRazorpayCredentials = () => {
  const keyId = String(process.env.RAZORPAY_KEY_ID || "").trim();
  const keySecret = String(process.env.RAZORPAY_KEY_SECRET || "").trim();
  const webhookSecret = String(process.env.RAZORPAY_WEBHOOK_SECRET || "").trim();

  // Enforce TEST MODE ONLY — strictly require rzp_test_ prefix and reject live keys
  const isLiveKey = keyId.startsWith("rzp_live_");
  const isTestKey = keyId.startsWith("rzp_test_");
  const configured = Boolean(isTestKey && keySecret && !isLiveKey);

  return {
    configured,
    testModeOnly: isTestKey && !isLiveKey,
    keyId: configured ? keyId : null,
    keySecret: configured ? keySecret : null,
    webhookSecret: webhookSecret || null
  };
};

const createRazorpayOrder = async ({ amountPaise, currency = "INR", receipt, notes = {} }) => {
  const creds = getRazorpayCredentials();
  if (!creds.configured) {
    const err = new Error(
      "Razorpay test credentials (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured."
    );
    err.code = "RAZORPAY_NOT_CONFIGURED";
    err.status = 503;
    throw err;
  }

  const authHeader = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString("base64");
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: `Basic ${authHeader}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency,
      receipt: String(receipt).slice(0, 40),
      notes
    })
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.id) {
    const err = new Error(data?.error?.description || "Failed to create Razorpay order.");
    err.code = "RAZORPAY_ORDER_FAILED";
    err.status = 502;
    throw err;
  }
  return data;
};

const fetchRazorpayPayment = async (paymentId) => {
  const creds = getRazorpayCredentials();
  if (!creds.configured) {
    const err = new Error("Razorpay test credentials are not configured.");
    err.code = "RAZORPAY_NOT_CONFIGURED";
    err.status = 503;
    throw err;
  }

  const authHeader = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString("base64");
  const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    method: "GET",
    headers: {
      Authorization: `Basic ${authHeader}`
    }
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.id) {
    const err = new Error(data?.error?.description || "Unable to verify payment with Razorpay.");
    err.code = "RAZORPAY_PAYMENT_FETCH_FAILED";
    err.status = 502;
    throw err;
  }
  return data;
};

const verifyRazorpayPaymentSignature = ({ orderId, paymentId, signature }) => {
  const creds = getRazorpayCredentials();
  if (!creds.configured || !orderId || !paymentId || !signature) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", creds.keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  const sigBuf = Buffer.from(String(signature), "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  return sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
};

const verifyRazorpayWebhookSignature = ({ rawBody, signature }) => {
  const creds = getRazorpayCredentials();
  if (!creds.webhookSecret || !rawBody || !signature) {
    return false;
  }

  const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : String(rawBody);
  const expected = crypto
    .createHmac("sha256", creds.webhookSecret)
    .update(bodyStr)
    .digest("hex");

  const sigBuf = Buffer.from(String(signature), "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  return sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
};

module.exports = {
  getRazorpayCredentials,
  createRazorpayOrder,
  fetchRazorpayPayment,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature
};

