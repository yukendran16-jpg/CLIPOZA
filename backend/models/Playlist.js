const mongoose = require("mongoose");

const playlistSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Playlist owner is required"],
      index: true
    },
    name: {
      type: String,
      required: [true, "Playlist name is required"],
      trim: true,
      maxLength: [100, "Playlist name cannot exceed 100 characters"]
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxLength: [500, "Playlist description cannot exceed 500 characters"]
    },
    videos: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Video"
      }
    ],
    isPrivate: {
      type: Boolean,
      default: false
    },
    isSystem: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
);

// Index to quickly fetch all playlists belonging to a user
playlistSchema.index({ owner: 1, createdAt: -1 });

module.exports = mongoose.model("Playlist", playlistSchema);

