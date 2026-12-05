const mongoose = require("mongoose");

const subscriptionSchema = new mongoose.Schema(
  {
    subscriber: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Subscriber reference is required"]
    },
    channel: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Channel reference is required"]
    }
  },
  {
    timestamps: true
  }
);

// Compound unique index: guarantees a subscriber can only subscribe to a given channel once
subscriptionSchema.index({ subscriber: 1, channel: 1 }, { unique: true });

module.exports = mongoose.model("Subscription", subscriptionSchema);

