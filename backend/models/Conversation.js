const mongoose = require("mongoose");

const conversationSchema = new mongoose.Schema(
  {
    participants: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
      }
    ],
    // Deterministic sorted key ("<idA>_<idB>") enforcing 1-to-1 uniqueness at DB level
    participantsKey: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    lastMessage: {
      messageId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Message",
        default: null
      },
      text: {
        type: String,
        default: ""
      },
      sender: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null
      },
      createdAt: {
        type: Date,
        default: null
      }
    },
    lastMessageAt: {
      type: Date,
      default: Date.now,
      index: true
    }
  },
  {
    timestamps: true
  }
);

conversationSchema.index({ participants: 1, lastMessageAt: -1 });

module.exports = mongoose.model("Conversation", conversationSchema);

