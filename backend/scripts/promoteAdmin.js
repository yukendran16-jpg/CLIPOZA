/**
 * Protected One-Time Administrator Promotion Script
 *
 * Usage (from backend/):
 *   node scripts/promoteAdmin.js --confirm=<exact-admin-email>
 *
 * Reads ADMIN_EMAIL from backend/.env (or process.env) and requires an exact
 * --confirm=<email> flag before modifying the user's role to "admin".
 */

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const User = require("../models/User");

async function promoteAdmin({
  adminEmail = process.env.ADMIN_EMAIL,
  confirmEmail,
  skipDisconnect = false
} = {}) {
  const rawAdminEmail = typeof adminEmail === "string" ? adminEmail.trim().toLowerCase() : "";
  const rawConfirmEmail =
    typeof confirmEmail === "string" ? confirmEmail.trim().toLowerCase() : "";

  if (!rawAdminEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(rawAdminEmail)) {
    throw new Error(
      "ADMIN_EMAIL environment variable is missing or invalid. Set ADMIN_EMAIL in backend/.env."
    );
  }

  if (!rawConfirmEmail || rawConfirmEmail !== rawAdminEmail) {
    throw new Error(
      "Explicit confirmation is required: pass --confirm=<exact ADMIN_EMAIL> to proceed."
    );
  }

  const matches = await User.find({ email: rawAdminEmail })
    .select("_id username displayName email role")
    .lean();

  if (matches.length === 0) {
    throw new Error(`No account found matching ADMIN_EMAIL (${rawAdminEmail}).`);
  }

  if (matches.length > 1) {
    throw new Error(
      `Refusing promotion: ambiguous match (${matches.length} accounts) for ${rawAdminEmail}.`
    );
  }

  const target = matches[0];
  if (target.role === "admin") {
    return {
      promoted: false,
      alreadyAdmin: true,
      user: {
        _id: target._id,
        username: target.username,
        email: target.email,
        role: target.role
      }
    };
  }

  // Update ONLY the role field; preserve all other account data
  const updated = await User.findOneAndUpdate(
    { _id: target._id, email: rawAdminEmail },
    { $set: { role: "admin" } },
    { new: true }
  )
    .select("_id username displayName email role")
    .lean();

  if (!skipDisconnect && mongoose.connection.readyState === 1) {
    await mongoose.disconnect();
  }

  return {
    promoted: true,
    alreadyAdmin: false,
    user: {
      _id: updated._id,
      username: updated.username,
      email: updated.email,
      role: updated.role
    }
  };
}

if (require.main === module) {
  (async () => {
    try {
      const confirmArg = process.argv.find((arg) => arg.startsWith("--confirm="));
      const confirmEmail = confirmArg ? confirmArg.slice("--confirm=".length) : "";
      await connectDB();
      const result = await promoteAdmin({
        adminEmail: process.env.ADMIN_EMAIL,
        confirmEmail,
        skipDisconnect: true
      });
      if (result.alreadyAdmin) {
        console.log(
          `Account @${result.user.username} (${result.user.email}) is already an administrator.`
        );
      } else {
        console.log(
          `Promoted @${result.user.username} (${result.user.email}) to role=${result.user.role}.`
        );
      }
    } catch (err) {
      console.error("Admin promotion refused:", err.message);
      process.exitCode = 1;
    } finally {
      await mongoose.disconnect().catch(() => {});
    }
  })();
}

module.exports = { promoteAdmin };

