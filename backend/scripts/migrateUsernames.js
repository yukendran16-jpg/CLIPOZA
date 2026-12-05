require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const User = require("../models/User");
const { validateUsername } = require("../utils/usernameUtils");

/**
 * Backward-compatible, non-destructive migration for Phase 11.2:
 * - Inspects all existing User documents without modifying passwords, emails, or videos.
 * - Reports any account with missing/invalid/colliding username for manual selection.
 * - Backfills missing/empty displayName from existing username.
 */
async function runMigration() {
  await connectDB();

  const users = await User.find({}, "_id username displayName").lean();
  const seenLower = new Map();
  const manualReview = [];
  let updatedDisplayNames = 0;

  for (const u of users) {
    const rawUsername = typeof u.username === "string" ? u.username.trim() : "";
    const check = validateUsername(rawUsername);

    if (!check.valid) {
      manualReview.push({
        _id: String(u._id),
        username: rawUsername || null,
        reason: check.message
      });
    } else if (seenLower.has(check.username)) {
      manualReview.push({
        _id: String(u._id),
        username: rawUsername,
        reason: `Case-insensitive collision with ${seenLower.get(check.username)}`
      });
    } else {
      seenLower.set(check.username, String(u._id));
    }

    if ((!u.displayName || !String(u.displayName).trim()) && rawUsername) {
      await User.updateOne(
        { _id: u._id },
        { $set: { displayName: rawUsername } },
        { runValidators: false }
      );
      updatedDisplayNames += 1;
    }
  }

  console.log("=== PHASE 11.2 USER MIGRATION SUMMARY ===");
  console.log(`Total users inspected: ${users.length}`);
  console.log(`Display names backfilled: ${updatedDisplayNames}`);
  console.log(`Accounts needing manual username selection: ${manualReview.length}`);
  if (manualReview.length > 0) {
    console.log(JSON.stringify(manualReview, null, 2));
  }

  await mongoose.disconnect();
}

runMigration().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});

