const mongoose = require("mongoose");

const subscriptionHistoryEntrySchema = new mongoose.Schema(
  {
    action: {
      type: String,
      required: true,
      trim: true
    },
    fromPlan: {
      type: String,
      default: "free"
    },
    toPlan: {
      type: String,
      required: true
    },
    at: {
      type: Date,
      default: Date.now
    },
    note: {
      type: String,
      default: "",
      trim: true
    },
    paymentRecord: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PaymentRecord",
      default: null
    }
  },
  { _id: false }
);

const subscriptionRecordSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true
    },
    plan: {
      type: String,
      enum: ["free", "bronze", "silver", "gold"],
      default: "free",
      index: true
    },
    billingDuration: {
      type: String,
      enum: ["monthly", "quarterly", "yearly", "none"],
      default: "none"
    },
    status: {
      type: String,
      enum: ["active", "expired", "cancelled", "scheduled_downgrade"],
      default: "active",
      index: true
    },
    startDate: {
      type: Date,
      default: null
    },
    expiryDate: {
      type: Date,
      default: null,
      index: true
    },
    nextRenewalDate: {
      type: Date,
      default: null
    },
    autoRenewal: {
      type: Boolean,
      default: false
    },
    previousPlan: {
      type: String,
      enum: ["free", "bronze", "silver", "gold"],
      default: "free"
    },
    pendingDowngradePlan: {
      type: String,
      enum: ["free", "bronze", "silver", "gold", null],
      default: null
    },
    pendingDowngradeEffectiveAt: {
      type: Date,
      default: null
    },
    paymentReference: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PaymentRecord",
      default: null
    },
    cancellation: {
      cancelledAt: { type: Date, default: null },
      reason: { type: String, default: "", trim: true }
    },
    expiryReminderSentFor: {
      type: Date,
      default: null
    },
    history: {
      type: [subscriptionHistoryEntrySchema],
      default: []
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("SubscriptionRecord", subscriptionRecordSchema);

