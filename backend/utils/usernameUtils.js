/**
 * Shared username & displayName normalization and validation helpers
 * for CLIPOZA's Instagram-style @username identity system.
 */

const USERNAME_MIN_LENGTH = 3;
const USERNAME_MAX_LENGTH = 30;
const DISPLAY_NAME_MAX_LENGTH = 50;
const USERNAME_CHAR_REGEX = /^[a-z0-9._]+$/;

/**
 * Normalize a username handle for comparison and storage.
 * @param {string} raw
 * @returns {string}
 */
function normalizeUsername(raw) {
  if (typeof raw !== "string") return "";
  return raw.trim().toLowerCase();
}

/**
 * Validate and normalize a user-supplied username handle.
 * Allows letters, numbers, underscores, and periods (3-30 chars).
 * Rejects leading/trailing periods and consecutive periods.
 *
 * @param {unknown} raw
 * @returns {{ valid: true, username: string } | { valid: false, message: string }}
 */
function validateUsername(raw) {
  if (typeof raw !== "string" || !raw.trim()) {
    return { valid: false, message: "Username is required." };
  }

  const normalized = normalizeUsername(raw);

  if (normalized.length < USERNAME_MIN_LENGTH || normalized.length > USERNAME_MAX_LENGTH) {
    return {
      valid: false,
      message: `Username must be between ${USERNAME_MIN_LENGTH} and ${USERNAME_MAX_LENGTH} characters long.`
    };
  }

  if (!USERNAME_CHAR_REGEX.test(normalized)) {
    return {
      valid: false,
      message: "Username can only contain letters, numbers, underscores, and periods."
    };
  }

  if (normalized.startsWith(".") || normalized.endsWith(".")) {
    return {
      valid: false,
      message: "Username cannot start or end with a period."
    };
  }

  if (normalized.includes("..")) {
    return {
      valid: false,
      message: "Username cannot contain consecutive periods."
    };
  }

  return { valid: true, username: normalized };
}

/**
 * Validate an optional display name. Falls back to fallbackUsername if blank/omitted.
 *
 * @param {unknown} raw
 * @param {string} [fallbackUsername=""]
 * @returns {{ valid: true, displayName: string } | { valid: false, message: string }}
 */
function validateDisplayName(raw, fallbackUsername = "") {
  if (raw === undefined || raw === null) {
    return { valid: true, displayName: fallbackUsername };
  }

  if (typeof raw !== "string") {
    return { valid: false, message: "Display name must be a string." };
  }

  const trimmed = raw.trim();
  if (trimmed.length > DISPLAY_NAME_MAX_LENGTH) {
    return {
      valid: false,
      message: `Display name cannot exceed ${DISPLAY_NAME_MAX_LENGTH} characters.`
    };
  }

  return { valid: true, displayName: trimmed || fallbackUsername };
}

/**
 * Generate a valid, unique CLIPOZA username from a display name or email prefix.
 *
 * @param {string} seedText
 * @param {import("mongoose").Model} UserModel
 * @returns {Promise<string>}
 */
async function generateUniqueUsername(seedText, UserModel) {
  let base = String(seedText || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ".")
    .replace(/[^a-z0-9._]/g, "")
    .replace(/\.{2,}/g, ".")
    .replace(/^\.+|\.+$/g, "");

  if (base.length < USERNAME_MIN_LENGTH) {
    base = `${base || "clipoza"}_user`;
  }

  base = base.slice(0, 22).replace(/^\.+|\.+$/g, "");
  if (base.length < USERNAME_MIN_LENGTH) {
    base = "clipoza.user";
  }

  if (!(await UserModel.exists({ username: base }))) {
    return base;
  }

  for (let i = 1; i <= 25; i++) {
    const suffix = `_${i}`;
    const candidate = `${base.slice(0, USERNAME_MAX_LENGTH - suffix.length)}${suffix}`.replace(/^\.+/, "");
    if (!(await UserModel.exists({ username: candidate }))) {
      return candidate;
    }
  }

  for (let attempt = 0; attempt < 20; attempt++) {
    const suffix = `_${Math.floor(1000 + Math.random() * 9000)}`;
    const candidate = `${base.slice(0, USERNAME_MAX_LENGTH - suffix.length)}${suffix}`.replace(/^\.+/, "");
    if (!(await UserModel.exists({ username: candidate }))) {
      return candidate;
    }
  }

  return `user_${Date.now().toString(36)}`.slice(0, USERNAME_MAX_LENGTH);
}

module.exports = {
  USERNAME_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
  DISPLAY_NAME_MAX_LENGTH,
  normalizeUsername,
  validateUsername,
  validateDisplayName,
  generateUniqueUsername
};

