const crypto = require("crypto");
const { Redis } = require("@upstash/redis");

/**
 * CLIPOZA Comment Anti-Spam, Abuse Protection, Upstash Redis Shared Rate Limiting,
 * Cloudflare Turnstile Verification & Relevance Scoring Utilities
 */

const COMMENT_EDIT_WINDOW_MINUTES = Math.max(
  1,
  Number.parseInt(process.env.COMMENT_EDIT_WINDOW_MINUTES || "15", 10) || 15
);
const COMMENT_DELETE_WINDOW_MINUTES = Math.max(
  1,
  Number.parseInt(process.env.COMMENT_DELETE_WINDOW_MINUTES || "60", 10) || 60
);

const RATE_WINDOW_MS = Math.max(
  1000,
  Number.parseInt(process.env.COMMENT_RATE_LIMIT_WINDOW_MS || "60000", 10) || 60000
);
const USER_RATE_MAX = Math.max(
  1,
  Number.parseInt(process.env.COMMENT_RATE_LIMIT_MAX || "6", 10) || 6
);
const IP_RATE_MAX = Math.max(
  2,
  Number.parseInt(process.env.COMMENT_IP_RATE_LIMIT_MAX || "15", 10) || 15
);
const CAPTCHA_SUSPICION_THRESHOLD = Math.max(
  1,
  Number.parseInt(process.env.COMMENT_CAPTCHA_THRESHOLD || "3", 10) || 3
);
const SUSPICION_WINDOW_MS = 10 * 60 * 1000;
const CAPTCHA_REPLAY_TTL_MS = 5 * 60 * 1000;

// Controlled in-memory fallback sliding windows
const userPostTimestamps = new Map();
const ipPostTimestamps = new Map();
const suspicionTimestamps = new Map();
const usedCaptchaTokens = new Map();

let redisClientOverride = undefined;
let cachedRedisClient = null;
let cachedRedisKeySig = "";

const hashIdentifier = (prefix, raw) => {
  const secretSalt = process.env.JWT_SECRET || "clipoza-rl";
  const digest = crypto
    .createHmac("sha256", secretSalt)
    .update(`${prefix}:${String(raw || "unknown")}`)
    .digest("hex")
    .slice(0, 24);
  return `clipoza:rl:${prefix}:${digest}`;
};

const getRedisClient = () => {
  if (redisClientOverride !== undefined) {
    return redisClientOverride;
  }
  const url = (process.env.UPSTASH_REDIS_REST_URL || "").trim();
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || "").trim();
  if (!url || !token) return null;

  const sig = `${url}|${token.length}`;
  if (!cachedRedisClient || cachedRedisKeySig !== sig) {
    cachedRedisClient = new Redis({ url, token });
    cachedRedisKeySig = sig;
  }
  return cachedRedisClient;
};

const setRedisClientForTest = (client) => {
  redisClientOverride = client;
};

const getCaptchaProviderConfig = () => {
  const provider = (process.env.CAPTCHA_PROVIDER || "none").trim().toLowerCase() || "none";
  if (provider === "turnstile") {
    return {
      provider,
      configured: Boolean((process.env.TURNSTILE_SECRET_KEY || "").trim())
    };
  }
  if (provider === "recaptcha") {
    return {
      provider,
      configured: Boolean((process.env.RECAPTCHA_SECRET_KEY || "").trim())
    };
  }
  return { provider, configured: false };
};

const getRateLimiterDiagnostics = async () => {
  const url = (process.env.UPSTASH_REDIS_REST_URL || "").trim();
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || "").trim();
  const redisConfigured = Boolean(url && token);
  let redisHealthy = false;

  const client = getRedisClient();
  if (client) {
    try {
      const pong = await client.ping();
      redisHealthy = pong === "PONG" || pong === true || Boolean(pong);
    } catch {
      redisHealthy = false;
    }
  }

  const captcha = getCaptchaProviderConfig();
  return {
    backend: redisHealthy ? "upstash-redis" : "memory-fallback",
    redisConfigured,
    redisHealthy,
    captchaProvider: captcha.provider,
    captchaConfigured: captcha.configured,
    editWindowMinutes: COMMENT_EDIT_WINDOW_MINUTES,
    deleteWindowMinutes: COMMENT_DELETE_WINDOW_MINUTES
  };
};

const normalizeForModeration = (text) => {
  if (!text || typeof text !== "string") return "";
  return text
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
};

const foldLatinLeetspeak = (text) =>
  text
    .toLowerCase()
    .replace(/[@4]/g, "a")
    .replace(/[0]/g, "o")
    .replace(/[1!|]/g, "i")
    .replace(/[3]/g, "e")
    .replace(/[$5]/g, "s")
    .replace(/[7]/g, "t");

const PROFANITY_REGEXES = [
  /\b(fuck|fucker|fucking|motherfucker|shit|bullshit|bitch|asshole|bastard|dickhead|cunt|slut|whore|faggot|nigger|retard)\b/i,
  /\b(kill\s+yourself|kys)\b/i,
  /\b(madarchod|bhenchod|chutiya|gandu|harami|randi)\b/i,
  /\b(thevdiya|otha|punda|poolu|sunni)\b/i
];

const UNSAFE_URL_PATTERNS = [
  /javascript:/i,
  /data:text\/html/i,
  /vbscript:/i,
  /https?:\/\/(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?/i,
  /\b(?:bit\.ly|tinyurl\.com|goo\.gl|t\.co|ow\.ly|is\.gd)\/\S+/i,
  /https?:\/\/\S*(?:free-nitro|claim-prize|airdrop-claim|phish|malware|stealer)\S*/i,
  /https?:\/\/[^/\s]+\.(?:tk|ml|ga|cf|gq)(?:\/|\b)/i
];

const extractUrls = (text) => {
  const matches = text.match(/(?:https?:\/\/|www\.|javascript:|data:|vbscript:)[^\s]+/gi);
  return matches || [];
};

const extractMentions = (text) => {
  if (!text || typeof text !== "string") return [];
  const matches = text.match(/(?:^|\s)@([a-zA-Z0-9._]{3,30})\b/g) || [];
  const set = new Set();
  for (const raw of matches) {
    const clean = raw.trim().replace(/^@/, "").toLowerCase();
    if (clean && !clean.startsWith(".") && !clean.endsWith(".") && !clean.includes("..")) {
      set.add(clean);
    }
  }
  return Array.from(set).slice(0, 10);
};

const checkSpamAndAbuse = (rawText) => {
  const normalized = normalizeForModeration(rawText);
  if (!normalized) {
    return { ok: false, code: "EMPTY_COMMENT", message: "Comment text cannot be empty." };
  }

  if (!/[\p{L}\p{N}]/u.test(normalized)) {
    return {
      ok: false,
      code: "SYMBOL_OR_EMOJI_ONLY",
      message: "Comments must include meaningful text, not only emojis or symbols."
    };
  }

  if (/([^\p{L}\p{N}\s])\1{5,}/u.test(normalized)) {
    return {
      ok: false,
      code: "SPECIAL_CHAR_SPAM",
      message: "Comment blocked due to excessive repeated special characters."
    };
  }

  if (/([a-zA-Z])\1{8,}/.test(normalized)) {
    return {
      ok: false,
      code: "CHARACTER_FLOOD",
      message: "Comment blocked due to repetitive character spam."
    };
  }

  const urls = extractUrls(normalized);
  if (urls.length > 2) {
    return {
      ok: false,
      code: "TOO_MANY_LINKS",
      message: "Comments cannot contain more than 2 links."
    };
  }
  for (const pat of UNSAFE_URL_PATTERNS) {
    if (pat.test(normalized)) {
      return {
        ok: false,
        code: "MALICIOUS_URL",
        message: "Unsafe or suspicious links are not allowed in comments."
      };
    }
  }

  const folded = foldLatinLeetspeak(normalized);
  for (const regex of PROFANITY_REGEXES) {
    if (regex.test(normalized) || regex.test(folded)) {
      return {
        ok: false,
        code: "PROFANITY_DETECTED",
        message: "Comment contains abusive or prohibited language and cannot be posted."
      };
    }
  }

  return { ok: true, normalized };
};

const pruneWindow = (map, key, windowMs, now = Date.now()) => {
  const list = map.get(key) || [];
  const filtered = list.filter((ts) => now - ts < windowMs);
  if (filtered.length > 0) map.set(key, filtered);
  else map.delete(key);
  return filtered;
};

/**
 * Atomic Redis counter increment with window expiration.
 * Returns null if Redis is unavailable so caller uses controlled memory fallback.
 */
const atomicRedisIncrWithWindow = async (redisKey, windowMs) => {
  const client = getRedisClient();
  if (!client) return null;
  try {
    const count = await client.incr(redisKey);
    if (count === 1) {
      await client.pexpire(redisKey, windowMs);
    } else {
      const ttl = await client.pttl(redisKey);
      if (typeof ttl === "number" && ttl < 0) {
        await client.pexpire(redisKey, windowMs);
      }
    }
    return count;
  } catch (err) {
    console.warn("Redis rate-limit fallback activated:", err?.message || "Redis unavailable");
    return null;
  }
};

const getRedisCount = async (redisKey) => {
  const client = getRedisClient();
  if (!client) return null;
  try {
    const val = await client.get(redisKey);
    return Number.parseInt(String(val || "0"), 10) || 0;
  } catch {
    return null;
  }
};

const recordSuspiciousAttempt = async ({ userId, ip }) => {
  const now = Date.now();
  const memKey = userId ? `u:${userId}` : `ip:${ip || "unknown"}`;
  const arr = pruneWindow(suspicionTimestamps, memKey, SUSPICION_WINDOW_MS, now);
  arr.push(now);
  suspicionTimestamps.set(memKey, arr);

  const redisKey = userId
    ? hashIdentifier("susp_u", userId)
    : hashIdentifier("susp_ip", ip || "unknown");
  await atomicRedisIncrWithWindow(redisKey, SUSPICION_WINDOW_MS);
};

const getSuspicionCount = async ({ userId, ip }) => {
  const redisKey = userId
    ? hashIdentifier("susp_u", userId)
    : hashIdentifier("susp_ip", ip || "unknown");
  const redisCount = await getRedisCount(redisKey);
  if (redisCount !== null) return redisCount;

  const now = Date.now();
  const memKey = userId ? `u:${userId}` : `ip:${ip || "unknown"}`;
  return pruneWindow(suspicionTimestamps, memKey, SUSPICION_WINDOW_MS, now).length;
};

const clearSuspicion = async ({ userId, ip }) => {
  if (userId) suspicionTimestamps.delete(`u:${userId}`);
  if (ip) suspicionTimestamps.delete(`ip:${ip}`);

  const client = getRedisClient();
  if (client) {
    try {
      const keys = [];
      if (userId) keys.push(hashIdentifier("susp_u", userId));
      if (ip) keys.push(hashIdentifier("susp_ip", ip));
      if (keys.length > 0) await client.del(...keys);
    } catch {}
  }
};

const checkAndMarkCaptchaReplay = async (token) => {
  const tokenKey = hashIdentifier("cap", token);
  const now = Date.now();

  const client = getRedisClient();
  if (client) {
    try {
      const setRes = await client.set(tokenKey, "1", { nx: true, px: CAPTCHA_REPLAY_TTL_MS });
      return setRes !== null && setRes !== false;
    } catch {}
  }

  for (const [k, exp] of usedCaptchaTokens.entries()) {
    if (exp <= now) usedCaptchaTokens.delete(k);
  }
  if (usedCaptchaTokens.has(tokenKey)) return false;
  usedCaptchaTokens.set(tokenKey, now + CAPTCHA_REPLAY_TTL_MS);
  return true;
};

const verifyCaptchaToken = async (captchaToken, ip) => {
  if (!captchaToken || typeof captchaToken !== "string" || !captchaToken.trim()) {
    return {
      ok: false,
      status: 403,
      code: "CAPTCHA_REQUIRED",
      message: "Please complete the CAPTCHA verification to continue."
    };
  }

  const trimmedToken = captchaToken.trim();
  const provider = (process.env.CAPTCHA_PROVIDER || "").trim().toLowerCase();
  if (!provider || provider === "none") {
    return {
      ok: false,
      status: 503,
      code: "CAPTCHA_NOT_CONFIGURED",
      message:
        "CAPTCHA verification is required due to repeated suspicious attempts, but CAPTCHA_PROVIDER is not configured on the server."
    };
  }

  // Prevent token reuse/replay before or alongside provider check
  const freshToken = await checkAndMarkCaptchaReplay(trimmedToken);
  if (!freshToken) {
    return {
      ok: false,
      status: 403,
      code: "CAPTCHA_TOKEN_REUSED",
      message: "This CAPTCHA token has already been used. Please complete a fresh challenge."
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    if (provider === "turnstile") {
      const secret = (process.env.TURNSTILE_SECRET_KEY || "").trim();
      if (!secret) {
        return {
          ok: false,
          status: 503,
          code: "CAPTCHA_NOT_CONFIGURED",
          message: "TURNSTILE_SECRET_KEY is missing in backend/.env."
        };
      }

      const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          secret,
          response: trimmedToken,
          remoteip: ip && ip !== "unknown" ? ip : undefined
        }),
        signal: controller.signal
      });

      if (!res.ok) {
        return {
          ok: false,
          status: 502,
          code: "CAPTCHA_PROVIDER_ERROR",
          message: "Cloudflare Turnstile verification service is temporarily unavailable."
        };
      }

      const data = await res.json();
      if (!data?.success) {
        const errCodes = Array.isArray(data?.["error-codes"]) ? data["error-codes"] : [];
        const isTimeoutOrDuplicate = errCodes.some((c) =>
          ["timeout-or-duplicate"].includes(c)
        );
        return {
          ok: false,
          status: 403,
          code: isTimeoutOrDuplicate ? "CAPTCHA_EXPIRED_OR_REUSED" : "CAPTCHA_FAILED",
          message: isTimeoutOrDuplicate
            ? "CAPTCHA token expired or was already used. Please complete a new Turnstile check."
            : "CAPTCHA verification failed. Please try again."
        };
      }

      // Validate hostname when TURNSTILE_ALLOWED_HOSTNAMES is configured
      const allowedRaw = (process.env.TURNSTILE_ALLOWED_HOSTNAMES || "").trim();
      if (allowedRaw) {
        const allowedHosts = allowedRaw
          .split(",")
          .map((h) => h.trim().toLowerCase())
          .filter(Boolean);
        const tokenHost = String(data.hostname || "").trim().toLowerCase();
        if (!tokenHost || !allowedHosts.includes(tokenHost)) {
          return {
            ok: false,
            status: 403,
            code: "CAPTCHA_HOSTNAME_MISMATCH",
            message: "CAPTCHA verification hostname mismatch."
          };
        }
      }

      return { ok: true, hostname: data.hostname || null };
    }

    if (provider === "recaptcha") {
      const secret = (process.env.RECAPTCHA_SECRET_KEY || "").trim();
      if (!secret) {
        return {
          ok: false,
          status: 503,
          code: "CAPTCHA_NOT_CONFIGURED",
          message: "RECAPTCHA_SECRET_KEY is missing in backend/.env."
        };
      }
      const params = new URLSearchParams({ secret, response: trimmedToken });
      if (ip && ip !== "unknown") params.set("remoteip", ip);
      const res = await fetch("https://www.google.com/recaptcha/api/siteverify", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: params.toString(),
        signal: controller.signal
      });
      const data = await res.json();
      return data?.success
        ? { ok: true }
        : {
            ok: false,
            status: 403,
            code: "CAPTCHA_FAILED",
            message: "CAPTCHA verification failed. Please try again."
          };
    }

    return {
      ok: false,
      status: 503,
      code: "CAPTCHA_NOT_CONFIGURED",
      message: `Unsupported CAPTCHA_PROVIDER '${provider}'.`
    };
  } catch (err) {
    const isAbort = err && (err.name === "AbortError" || /abort/i.test(err.message));
    return {
      ok: false,
      status: isAbort ? 504 : 502,
      code: isAbort ? "CAPTCHA_TIMEOUT" : "CAPTCHA_ERROR",
      message: "Unable to verify CAPTCHA right now. Please try again."
    };
  } finally {
    clearTimeout(timer);
  }
};

const checkRateLimitAndCaptcha = async ({ userId, ip, captchaToken }) => {
  const now = Date.now();
  const suspicionCount = await getSuspicionCount({ userId, ip });

  if (suspicionCount >= CAPTCHA_SUSPICION_THRESHOLD) {
    if (!captchaToken) {
      return {
        ok: false,
        status: 403,
        code: "CAPTCHA_REQUIRED",
        requiresCaptcha: true,
        message:
          "Repeated suspicious or rapid comment attempts detected. Please complete CAPTCHA verification."
      };
    }
    const captchaCheck = await service.verifyCaptchaToken(captchaToken, ip);
    if (!captchaCheck.ok) {
      return { ...captchaCheck, requiresCaptcha: true };
    }
    await clearSuspicion({ userId, ip });
  }

  if (userId) {
    const uRedisCount = await atomicRedisIncrWithWindow(
      hashIdentifier("u", userId),
      RATE_WINDOW_MS
    );
    if (uRedisCount !== null) {
      if (uRedisCount > USER_RATE_MAX) {
        await recordSuspiciousAttempt({ userId, ip });
        return {
          ok: false,
          status: 429,
          code: "RATE_LIMITED",
          message: "You are commenting too quickly. Please wait a moment before posting again."
        };
      }
    } else {
      const uList = pruneWindow(userPostTimestamps, `u:${userId}`, RATE_WINDOW_MS, now);
      if (uList.length >= USER_RATE_MAX) {
        await recordSuspiciousAttempt({ userId, ip });
        return {
          ok: false,
          status: 429,
          code: "RATE_LIMITED",
          message: "You are commenting too quickly. Please wait a moment before posting again."
        };
      }
      uList.push(now);
      userPostTimestamps.set(`u:${userId}`, uList);
    }
  }

  if (ip) {
    const ipRedisCount = await atomicRedisIncrWithWindow(
      hashIdentifier("ip", ip),
      RATE_WINDOW_MS
    );
    if (ipRedisCount !== null) {
      if (ipRedisCount > IP_RATE_MAX) {
        await recordSuspiciousAttempt({ userId, ip });
        return {
          ok: false,
          status: 429,
          code: "IP_RATE_LIMITED",
          message: "Too many comment requests from this network. Please slow down."
        };
      }
    } else {
      const ipList = pruneWindow(ipPostTimestamps, `ip:${ip}`, RATE_WINDOW_MS, now);
      if (ipList.length >= IP_RATE_MAX) {
        await recordSuspiciousAttempt({ userId, ip });
        return {
          ok: false,
          status: 429,
          code: "IP_RATE_LIMITED",
          message: "Too many comment requests from this network. Please slow down."
        };
      }
      ipList.push(now);
      ipPostTimestamps.set(`ip:${ip}`, ipList);
    }
  }

  return { ok: true };
};

const resetRateLimitState = () => {
  userPostTimestamps.clear();
  ipPostTimestamps.clear();
  suspicionTimestamps.clear();
  usedCaptchaTokens.clear();
};

const computeRelevanceScore = ({
  likesCount = 0,
  dislikesCount = 0,
  repliesCount = 0,
  createdAt
}) => {
  const createdMs = createdAt ? new Date(createdAt).getTime() : Date.now();
  const ageDays = Math.max(0, (Date.now() - createdMs) / (1000 * 60 * 60 * 24));
  const recencyBoost = Math.max(0, 10 - ageDays * 0.25);
  const raw = likesCount * 3 - dislikesCount * 2 + repliesCount * 2 + recencyBoost;
  return Math.round(raw * 1000) / 1000;
};

const service = {
  COMMENT_EDIT_WINDOW_MINUTES,
  COMMENT_DELETE_WINDOW_MINUTES,
  CAPTCHA_SUSPICION_THRESHOLD,
  hashIdentifier,
  setRedisClientForTest,
  getRateLimiterDiagnostics,
  normalizeForModeration,
  extractMentions,
  checkSpamAndAbuse,
  recordSuspiciousAttempt,
  getSuspicionCount,
  clearSuspicion,
  verifyCaptchaToken,
  checkRateLimitAndCaptcha,
  resetRateLimitState,
  computeRelevanceScore
};

module.exports = service;
