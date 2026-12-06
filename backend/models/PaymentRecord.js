const mongoose = require("mongoose");

const paymentRecordSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    planId: {
      type: String,
      enum: ["bronze", "silver", "gold"],
      required: true
    },
    planName: {
      type: String,
      required: true,
      trim: true
    },
    billingDuration: {
      type: String,
      enum: ["monthly", "quarterly", "yearly"],
      required: true,
      default: "monthly"
    },
    actionType: {
      type: String,
      enum: ["new", "upgrade", "renewal"],
      default: "new"
    },
    razorpayOrderId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true
    },
    razorpayPaymentId: {
      type: String,
      default: null,
      trim: true
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 0
    },
    amountInr: {
      type: Number,
      required: true,
      min: 0
    },
    currency: {
      type: String,
      default: "INR",
      uppercase: true,
      trim: true
    },
    status: {
      type: String,
      enum: ["created", "pending", "paid", "failed", "cancelled"],
      default: "created",
      index: true
    },
    signatureVerified: {
      type: Boolean,
      default: false
    },
    failureReason: {
      type: String,
      default: "",
      trim: true
    },
    invoiceNumber: {
      type: String,
      default: null,
      trim: true
    },
    idempotencyKey: {
      type: String,
      default: null,
      trim: true
    },
    webhookEventsProcessed: {
      type: [String],
      default: []
    },
    paidAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

paymentRecordSchema.index(
  { razorpayPaymentId: 1 },
  { unique: true, partialFilterExpression: { razorpayPaymentId: { $type: "string" } } }
);
paymentRecordSchema.index(
  { invoiceNumber: 1 },
  { unique: true, partialFilterExpression: { invoiceNumber: { $type: "string" } } }
);
paymentRecordSchema.index(
  { user: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } }
);
paymentRecordSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("PaymentRecord", paymentRecordSchema);

