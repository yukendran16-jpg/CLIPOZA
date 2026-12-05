"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  X,
  Plus,
  Lock,
  Globe,
  Clock,
  Check,
  Loader2,
  AlertCircle,
  FolderPlus
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  PlaylistItem,
  getUserPlaylists,
  createPlaylist,
  addVideoToPlaylist,
  removeVideoFromPlaylist
} from "@/lib/api";

interface SaveToPlaylistModalProps {
  videoId: string;
  isOpen: boolean;
  onClose: () => void;
}

export default function SaveToPlaylistModal({
  videoId,
  isOpen,
  onClose
}: SaveToPlaylistModalProps) {
  const { token, isAuthenticated } = useAuth();

  const [playlists, setPlaylists] = useState<PlaylistItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Create playlist form states
  const [isCreating, setIsCreating] = useState<boolean>(false);
  const [newPlaylistName, setNewPlaylistName] = useState<string>("");
  const [newPlaylistDesc, setNewPlaylistDesc] = useState<string>("");
  const [newPlaylistPrivacy, setNewPlaylistPrivacy] = useState<"public" | "private">("private");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Fetch user's playlists when modal opens
  useEffect(() => {
    if (!isOpen || !token) return;

    let isMounted = true;
    setLoading(true);
    setNotice(null);
    setIsCreating(false);

    getUserPlaylists(token)
      .then((res) => {
        if (isMounted && res.success) {
          setPlaylists(res.playlists);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setNotice({
            type: "error",
            message: err.message || "Could not load playlists."
          });
        }
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, token]);

  if (!isOpen) return null;

  // Guest State: Prompts sign in
  if (!isAuthenticated || !token) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
        <div
          role="dialog"
          aria-modal="true"
          className="relative w-full max-w-sm rounded-2xl bg-[#121212] p-6 shadow-2xl border border-white/[0.08]"
        >
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 rounded-full p-1.5 text-[#A1A1AA] hover:bg-white/[0.08] hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FF1538]/20 text-[#FF1538] mb-4">
            <Clock className="h-6 w-6" />
          </div>

          <h3 className="text-lg font-bold text-white">
            Save to playlist
          </h3>
          <p className="mt-2 text-sm text-[#A1A1AA]">
            Sign in to save this video to Watch Later or one of your custom playlists.
          </p>

          <div className="mt-6 flex flex-col gap-2">
            <Link
              href={`/login?redirect=/watch/${videoId}`}
              className="flex items-center justify-center rounded-xl bg-gradient-to-r from-[#FF1538] to-[#A90020] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90 transition-opacity shadow-xs"
            >
              Sign In
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/10 px-4 py-2 text-sm font-semibold text-zinc-200 hover:bg-white/[0.06] transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Helper to check if video is inside playlist
  const isVideoInPlaylist = (playlist: PlaylistItem): boolean => {
    return (playlist.videos || []).some((v) => {
      const vidId = typeof v === "string" ? v : v?._id;
      return vidId === videoId;
    });
  };

  // Toggle video presence inside a playlist
  const handleTogglePlaylist = async (playlist: PlaylistItem) => {
    if (actionLoadingId) return;

    const currentlyIn = isVideoInPlaylist(playlist);
    setActionLoadingId(playlist._id);
    setNotice(null);

    try {
      if (currentlyIn) {
        await removeVideoFromPlaylist(playlist._id, videoId, token);
        setPlaylists((prev) =>
          prev.map((p) => {
            if (p._id !== playlist._id) return p;
            return {
              ...p,
              videos: (p.videos || []).filter((v) => {
                const vidId = typeof v === "string" ? v : v?._id;
                return vidId !== videoId;
              })
            };
          })
        );
        setNotice({
          type: "success",
          message: `Removed from ${playlist.name}`
        });
      } else {
        await addVideoToPlaylist(playlist._id, videoId, token);
        setPlaylists((prev) =>
          prev.map((p) => {
            if (p._id !== playlist._id) return p;
            // Add video stub
            return {
              ...p,
              videos: [...(p.videos || []), { _id: videoId } as any]
            };
          })
        );
        setNotice({
          type: "success",
          message: `Saved to ${playlist.name}`
        });
      }
    } catch (err) {
      setNotice({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to update playlist."
      });
    } finally {
      setActionLoadingId(null);
    }
  };

  // Create new playlist and immediately save video to it
  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setNotice(null);

    try {
      const res = await createPlaylist(
        {
          name: newPlaylistName.trim(),
          description: newPlaylistDesc.trim(),
          isPrivate: newPlaylistPrivacy === "private",
          privacy: newPlaylistPrivacy
        },
        token
      );

      if (res.success && res.playlist) {
        const newPl = res.playlist;
        // Automatically add current video to newly created playlist
        await addVideoToPlaylist(newPl._id, videoId, token);

        // Append to local state with video added
        setPlaylists((prev) => [
          ...prev,
          {
            ...newPl,
            videos: [{ _id: videoId } as any]
          }
        ]);

        setNotice({
          type: "success",
          message: `Created and saved to "${newPl.name}"`
        });

        // Reset form
        setNewPlaylistName("");
        setNewPlaylistDesc("");
        setNewPlaylistPrivacy("private");
        setIsCreating(false);
      }
    } catch (err) {
      setNotice({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to create playlist."
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div
        role="dialog"
        aria-modal="true"
        className="relative w-full max-w-sm rounded-2xl bg-[#121212] p-5 shadow-2xl border border-white/[0.08] transition-all"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
          <h3 className="font-semibold text-base text-white">
            Save video to...
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#A1A1AA] hover:bg-white/[0.08] hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Feedback Alert Notice */}
        {notice && (
          <div
            role="alert"
            className={`mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium ${
              notice.type === "error"
                ? "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-400 border border-red-200 dark:border-red-900/40"
                : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/40"
            }`}
          >
            {notice.type === "error" ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <Check className="h-4 w-4 shrink-0" />
            )}
            <span className="truncate">{notice.message}</span>
          </div>
        )}

        {/* Playlists List */}
        <div className="mt-3 max-h-60 overflow-y-auto space-y-1.5 pr-1">
          {loading ? (
            <div className="flex items-center justify-center py-8 text-zinc-500">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : playlists.length === 0 ? (
            <div className="py-6 text-center text-xs text-zinc-500">
              No playlists found. Create one below!
            </div>
          ) : (
            playlists.map((playlist) => {
              const inPlaylist = isVideoInPlaylist(playlist);
              const isItemBusy = actionLoadingId === playlist._id;

              return (
                <button
                  key={playlist._id}
                  type="button"
                  onClick={() => handleTogglePlaylist(playlist)}
                  disabled={isItemBusy}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm hover:bg-white/[0.06] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {/* Custom Styled Checkbox */}
                    <div
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                        inPlaylist
                          ? "bg-[#FF1538] border-[#FF1538] text-white"
                          : "border-white/25 bg-transparent"
                      }`}
                    >
                      {inPlaylist && <Check className="h-3 w-3 stroke-[3]" />}
                    </div>

                    <div className="min-w-0">
                      <p className="truncate font-medium text-white text-xs sm:text-sm">
                        {playlist.name}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-zinc-400 dark:text-zinc-500 shrink-0 ml-2">
                    {isItemBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : playlist.isPrivate ? (
                      <span title="Private">
                        <Lock className="h-3.5 w-3.5" />
                      </span>
                    ) : (
                      <span title="Public">
                        <Globe className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Create New Playlist Accordion / Form */}
        <div className="mt-4 border-t border-zinc-200 dark:border-zinc-800 pt-3">
          {!isCreating ? (
            <button
              type="button"
              onClick={() => setIsCreating(true)}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <Plus className="h-4 w-4" />
              <span>Create new playlist</span>
            </button>
          ) : (
            <form onSubmit={handleCreatePlaylist} className="space-y-3 pt-1">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Name
                </label>
                <input
                  type="text"
                  placeholder="Enter playlist title..."
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  maxLength={100}
                  required
                  autoFocus
                  className="w-full rounded-xl border border-white/10 bg-[#151515] px-3 py-2 text-xs sm:text-sm text-white placeholder-[#A1A1AA] focus:outline-none focus:border-[#FF1538]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Privacy
                </label>
                <div className="relative">
                  <select
                    value={newPlaylistPrivacy}
                    onChange={(e) =>
                      setNewPlaylistPrivacy(e.target.value as "public" | "private")
                    }
                    className="w-full appearance-none rounded-xl border border-white/10 bg-[#151515] px-3 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-[#FF1538]"
                  >
                    <option value="private">Private (Only you can view)</option>
                    <option value="public">Public (Anyone can view)</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className="rounded-xl px-3 py-1.5 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newPlaylistName.trim() || isSubmitting}
                  className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF1538] to-[#A90020] px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 transition-opacity"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-3 w-3 animate-spin" />
                      <span>Creating...</span>
                    </>
                  ) : (
                    <span>Create</span>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
