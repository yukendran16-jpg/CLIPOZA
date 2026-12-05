"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  ListVideo,
  Clock,
  ThumbsUp,
  Plus,
  Lock,
  Globe,
  Trash2,
  PlaySquare,
  Play,
  AlertCircle,
  Loader2,
  X,
  LogIn,
  CheckCircle,
  Film
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  ApiError,
  getUserPlaylists,
  getLikedVideos,
  createPlaylist,
  deletePlaylist,
  PlaylistItem,
  LikedVideoItem
} from "@/lib/api";

export default function PlaylistsPage() {
  const { user, token, isAuthenticated, loading: authLoading, sessionNotice } = useAuth();

  const [playlists, setPlaylists] = useState<PlaylistItem[]>([]);
  const [watchLaterPlaylist, setWatchLaterPlaylist] = useState<PlaylistItem | null>(null);
  const [likedVideosCount, setLikedVideosCount] = useState<number>(0);
  const [firstLikedVideo, setFirstLikedVideo] = useState<LikedVideoItem | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Create Playlist Modal State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [newPlaylistDesc, setNewPlaylistDesc] = useState("");
  const [isPrivate, setIsPrivate] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Delete Playlist Modal State
  const [playlistToDelete, setPlaylistToDelete] = useState<PlaylistItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Success Feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Fetch Playlists & Liked Videos only after auth restoration completes
  const fetchLibraryData = useCallback(async () => {
    if (authLoading || !isAuthenticated || !token) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const [playlistsRes, likesRes] = await Promise.allSettled([
        getUserPlaylists(token),
        getLikedVideos(token)
      ]);

      if (playlistsRes.status === "fulfilled" && playlistsRes.value.success) {
        const allPlaylists = playlistsRes.value.playlists || [];
        const watchLater =
          allPlaylists.find(
            (p) => p.isSystem || p.name === "Watch Later" || p.isDefaultWatchLater
          ) || null;
        const custom = allPlaylists.filter(
          (p) => !p.isSystem && p.name !== "Watch Later" && !p.isDefaultWatchLater
        );

        setWatchLaterPlaylist(watchLater);
        setPlaylists(custom);
      } else if (playlistsRes.status === "rejected") {
        const reason = playlistsRes.reason;
        if (reason instanceof ApiError && reason.isAuthError) {
          return;
        }
        setError(reason?.message || "Failed to load playlists.");
      }

      if (likesRes.status === "fulfilled" && likesRes.value.success) {
        setLikedVideosCount(likesRes.value.count || likesRes.value.likes?.length || 0);
        if (likesRes.value.likes && likesRes.value.likes.length > 0) {
          setFirstLikedVideo(likesRes.value.likes[0]);
        }
      } else if (likesRes.status === "rejected") {
        const reason = likesRes.reason;
        if (reason instanceof ApiError && reason.isAuthError) {
          return;
        }
      }
    } catch (err: any) {
      if (!(err instanceof ApiError && err.isAuthError)) {
        setError(err?.message || "An unexpected error occurred while loading playlists.");
      }
    } finally {
      setIsLoading(false);
    }
  }, [authLoading, isAuthenticated, token]);

  useEffect(() => {
    if (!authLoading) {
      if (isAuthenticated && token) {
        fetchLibraryData();
      } else {
        setPlaylists([]);
        setWatchLaterPlaylist(null);
        setLikedVideosCount(0);
        setFirstLikedVideo(null);
        setIsLoading(false);
      }
    }
  }, [authLoading, isAuthenticated, token, fetchLibraryData]);

  // Handle Create Playlist
  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) {
      setCreateError("Playlist title is required.");
      return;
    }

    if (!isAuthenticated || !token) {
      setCreateError("Authentication required.");
      return;
    }

    setIsCreating(true);
    setCreateError(null);

    try {
      const res = await createPlaylist(
        {
          name: newPlaylistName.trim(),
          description: newPlaylistDesc.trim(),
          isPrivate
        },
        token
      );

      if (res.success && res.playlist) {
        setPlaylists((prev) => [res.playlist, ...prev]);
        setIsCreateModalOpen(false);
        setNewPlaylistName("");
        setNewPlaylistDesc("");
        setIsPrivate(true);
        setToastMessage(`Playlist "${res.playlist.name}" created successfully!`);
        setTimeout(() => setToastMessage(null), 3500);
      } else {
        setCreateError(res.message || "Failed to create playlist.");
      }
    } catch (err: any) {
      setCreateError(err.message || "An error occurred while creating playlist.");
    } finally {
      setIsCreating(false);
    }
  };

  // Handle Delete Playlist
  const handleDeleteConfirm = async () => {
    if (!playlistToDelete || !isAuthenticated || !token) return;

    setIsDeleting(true);

    try {
      const res = await deletePlaylist(playlistToDelete._id, token);
      if (res.success) {
        setPlaylists((prev) => prev.filter((p) => p._id !== playlistToDelete._id));
        setToastMessage(`Playlist "${playlistToDelete.name}" deleted.`);
        setTimeout(() => setToastMessage(null), 3500);
        setPlaylistToDelete(null);
      } else {
        setToastMessage(res.message || "Failed to delete playlist.");
        setTimeout(() => setToastMessage(null), 3500);
        setPlaylistToDelete(null);
      }
    } catch (err: any) {
      setToastMessage(err.message || "Could not delete playlist.");
      setTimeout(() => setToastMessage(null), 3500);
      setPlaylistToDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  // Auth Loading
  if (authLoading) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-7xl items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-red-600" />
          <p className="text-sm text-zinc-500">Loading library...</p>
        </div>
      </div>
    );
  }

  // Guest Prompt
  if (!isAuthenticated) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-lg flex-col items-center justify-center p-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400">
          <ListVideo className="h-8 w-8" />
        </div>
        <h2 className="mt-4 text-xl font-bold text-zinc-900 dark:text-white">
          Enjoy your playlists
        </h2>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          {sessionNotice
            ? sessionNotice
            : "Sign in to access your Watch Later queue, liked videos, and custom playlists."}
        </p>
        <div className="mt-6 flex items-center gap-3">
          <Link
            href="/login?redirect=/playlists"
            className="flex items-center gap-2 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] hover:opacity-90 text-white px-6 py-2.5 text-sm font-semibold transition-opacity shadow-xs"
          >
            <LogIn className="h-4 w-4" />
            <span>Sign In</span>
          </Link>
          <Link
            href="/"
            className="rounded-full border border-zinc-300 dark:border-zinc-700 px-5 py-2.5 text-sm font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            Explore Videos
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Toast Notice */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-2xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 px-4 py-3 text-sm font-medium shadow-2xl animate-in fade-in slide-in-from-bottom-4 duration-200"
        >
          <CheckCircle className="h-4 w-4 text-emerald-500" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-white flex items-center gap-3">
            <ListVideo className="h-7 w-7 text-red-600" />
            <span>Playlists</span>
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
            Collections, queues, and playlists for @{user?.username}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setCreateError(null);
            setIsCreateModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] hover:opacity-90 text-white px-5 py-2.5 text-sm font-semibold transition-opacity shadow-xs cursor-pointer self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>New Playlist</span>
        </button>
      </div>

      {/* Error Banner */}
      {error && (
        <div
          role="alert"
          className="mt-6 flex items-center gap-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/40 p-4 text-sm text-red-700 dark:text-red-400"
        >
          <AlertCircle className="h-5 w-5 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {/* ================= SECTION 1: SYSTEM PLAYLISTS ================= */}
      <section className="mt-8">
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white mb-4">
          Quick Access Queues
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {/* Watch Later Card */}
          <Link
            href="/playlist/watch-later"
            className="group relative flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#1C1F29] hover:border-[#8B5CF6]/40 hover:shadow-lg transition-all"
          >
            <div className="relative aspect-video w-full overflow-hidden bg-gradient-to-br from-blue-900 via-indigo-950 to-slate-900 flex items-center justify-center">
              {watchLaterPlaylist?.videos && watchLaterPlaylist.videos[0]?.thumbnailUrl ? (
                <img
                  src={watchLaterPlaylist.videos[0].thumbnailUrl}
                  alt="Watch Later thumbnail"
                  className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              ) : (
                <Clock className="h-12 w-12 text-blue-400/80 group-hover:scale-110 transition-transform" />
              )}
              <div className="absolute inset-0 bg-black/30 group-hover:bg-black/10 transition-colors" />

              {/* Video Count Overlay Badge */}
              <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5 rounded-lg bg-black/75 backdrop-blur-xs px-2.5 py-1 text-xs font-semibold text-white">
                <ListVideo className="h-3.5 w-3.5" />
                <span>
                  {watchLaterPlaylist?.videos?.length || 0}{" "}
                  {(watchLaterPlaylist?.videos?.length || 0) === 1 ? "video" : "videos"}
                </span>
              </div>
            </div>

            <div className="p-4 flex-1 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                    Queue
                  </span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">Private</span>
                </div>
                <h3 className="mt-2 font-bold text-base text-zinc-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                  Watch Later
                </h3>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1">
                  Videos saved to watch at your convenience.
                </p>
              </div>

              <div className="mt-3 flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400">
                <span>View playlist</span>
                <Play className="h-3 w-3 fill-current" />
              </div>
            </div>
          </Link>

          {/* Liked Videos Card */}
          <Link
            href="/playlist/liked"
            className="group relative flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#1C1F29] hover:border-[#8B5CF6]/40 hover:shadow-lg transition-all"
          >
            <div className="relative aspect-video w-full overflow-hidden bg-gradient-to-br from-red-950 via-rose-950 to-stone-900 flex items-center justify-center">
              {firstLikedVideo?.video?.thumbnailUrl ? (
                <img
                  src={firstLikedVideo.video.thumbnailUrl}
                  alt="Liked Videos thumbnail"
                  className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              ) : (
                <ThumbsUp className="h-12 w-12 text-red-500/80 group-hover:scale-110 transition-transform" />
              )}
              <div className="absolute inset-0 bg-black/30 group-hover:bg-black/10 transition-colors" />

              {/* Video Count Overlay Badge */}
              <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5 rounded-lg bg-black/75 backdrop-blur-xs px-2.5 py-1 text-xs font-semibold text-white">
                <ThumbsUp className="h-3.5 w-3.5" />
                <span>
                  {likedVideosCount} {likedVideosCount === 1 ? "video" : "videos"}
                </span>
              </div>
            </div>

            <div className="p-4 flex-1 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-[#8B5CF6]/20 text-[#A78BFA] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                    Likes
                  </span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">Private</span>
                </div>
                <h3 className="mt-2 font-bold text-base text-zinc-900 dark:text-white group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors">
                  Liked Videos
                </h3>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1">
                  Videos that you have marked with a thumbs up.
                </p>
              </div>

              <div className="mt-3 flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400">
                <span>View playlist</span>
                <Play className="h-3 w-3 fill-current" />
              </div>
            </div>
          </Link>
        </div>
      </section>

      {/* ================= SECTION 2: CUSTOM PLAYLISTS ================= */}
      <section className="mt-10">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white">
            Created Playlists ({playlists.length})
          </h2>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#1C1F29] animate-pulse"
              >
                <div className="aspect-video w-full bg-zinc-200 dark:bg-zinc-800" />
                <div className="p-4 space-y-2">
                  <div className="h-4 w-3/4 bg-zinc-200 dark:bg-zinc-800 rounded-md" />
                  <div className="h-3 w-1/2 bg-zinc-200 dark:bg-zinc-800 rounded-md" />
                </div>
              </div>
            ))}
          </div>
        ) : playlists.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-zinc-300 dark:border-zinc-800 p-8 sm:p-12 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
              <PlaySquare className="h-7 w-7" />
            </div>
            <h3 className="mt-4 text-base font-bold text-zinc-900 dark:text-white">
              No custom playlists yet
            </h3>
            <p className="mt-1 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
              Create playlists to organize your favorite videos, tutorials, music mixes, or watch lists.
            </p>
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setIsCreateModalOpen(true);
              }}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] hover:opacity-90 text-white px-5 py-2 text-xs sm:text-sm font-semibold transition-opacity cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Create Playlist</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {playlists.map((playlist) => {
              const videoCount = playlist.videos?.length || 0;
              const firstThumb = playlist.videos && playlist.videos[0]?.thumbnailUrl;

              return (
                <div
                  key={playlist._id}
                  className="group relative flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#1C1F29] hover:border-[#8B5CF6]/40 hover:shadow-lg transition-all"
                >
                  {/* Thumbnail / Header */}
                  <Link
                    href={`/playlist/${playlist._id}`}
                    className="relative aspect-video w-full overflow-hidden bg-gradient-to-br from-zinc-800 to-zinc-950 flex items-center justify-center"
                  >
                    {firstThumb ? (
                      <img
                        src={firstThumb}
                        alt={playlist.name}
                        className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <PlaySquare className="h-10 w-10 text-zinc-600 group-hover:scale-110 transition-transform" />
                    )}
                    <div className="absolute inset-0 bg-black/25 group-hover:bg-black/10 transition-colors" />

                    {/* Video Count Overlay Badge */}
                    <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5 rounded-lg bg-black/75 backdrop-blur-xs px-2.5 py-1 text-xs font-semibold text-white">
                      <ListVideo className="h-3.5 w-3.5" />
                      <span>
                        {videoCount} {videoCount === 1 ? "video" : "videos"}
                      </span>
                    </div>
                  </Link>

                  {/* Card Content */}
                  <div className="p-4 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                          {playlist.isPrivate ? (
                            <>
                              <Lock className="h-3 w-3" />
                              <span>Private</span>
                            </>
                          ) : (
                            <>
                              <Globe className="h-3 w-3" />
                              <span>Public</span>
                            </>
                          )}
                        </div>

                        {/* Delete Playlist Button */}
                        <button
                          type="button"
                          title="Delete Playlist"
                          onClick={(e) => {
                            e.preventDefault();
                            setPlaylistToDelete(playlist);
                          }}
                          className="p-1 rounded-full text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <Link href={`/playlist/${playlist._id}`}>
                        <h3 className="mt-1.5 font-bold text-sm text-zinc-900 dark:text-white line-clamp-1 group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors">
                          {playlist.name}
                        </h3>
                      </Link>

                      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2">
                        {playlist.description || "No description provided."}
                      </p>
                    </div>

                    <Link
                      href={`/playlist/${playlist._id}`}
                      className="mt-3 flex items-center gap-1 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                    >
                      <span>View full playlist</span>
                      <Play className="h-3 w-3 fill-current" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ================= CREATE PLAYLIST MODAL ================= */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="relative w-full max-w-md rounded-2xl bg-[#1C1F29] p-6 shadow-2xl border border-white/[0.08] transition-all">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <h3 className="font-bold text-base text-zinc-900 dark:text-white flex items-center gap-2">
                <Plus className="h-5 w-5 text-red-600" />
                <span>Create new playlist</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="rounded-full p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {createError && (
              <div className="mt-3 flex items-center gap-2 rounded-xl bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-600 dark:text-red-400">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{createError}</span>
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Playlist Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={150}
                  placeholder="e.g. Favorite Music, React Tutorials"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-white placeholder-zinc-400 focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  placeholder="Add a brief description..."
                  value={newPlaylistDesc}
                  onChange={(e) => setNewPlaylistDesc(e.target.value)}
                  className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 p-2.5 text-sm text-zinc-900 dark:text-white placeholder-zinc-400 focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 resize-none"
                />
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="privacy-toggle"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="h-4 w-4 rounded text-red-600 focus:ring-red-500 border-zinc-300 dark:border-zinc-700 dark:bg-zinc-800"
                />
                <label
                  htmlFor="privacy-toggle"
                  className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 cursor-pointer select-none"
                >
                  Make playlist private (only you can view)
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="rounded-full px-4 py-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating || !newPlaylistName.trim()}
                  className="flex items-center gap-2 rounded-full bg-red-600 hover:bg-red-700 text-white px-5 py-2 text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {isCreating ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Creating...</span>
                    </>
                  ) : (
                    <span>Create</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= DELETE CONFIRMATION MODAL ================= */}
      {playlistToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="relative w-full max-w-sm rounded-2xl bg-[#1C1F29] p-6 shadow-2xl border border-white/[0.08]">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 dark:bg-red-950/40 text-red-600 mx-auto">
              <Trash2 className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-center font-bold text-base text-zinc-900 dark:text-white">
              Delete Playlist?
            </h3>
            <p className="mt-1 text-center text-xs text-zinc-500 dark:text-zinc-400">
              Are you sure you want to delete &ldquo;{playlistToDelete.name}&rdquo;? This action cannot be undone.
            </p>

            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setPlaylistToDelete(null)}
                className="rounded-full border border-zinc-300 dark:border-zinc-700 px-4 py-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDeleteConfirm}
                className="flex items-center gap-2 rounded-full bg-red-600 hover:bg-red-700 text-white px-5 py-2 text-xs font-semibold transition-colors disabled:opacity-50"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <span>Delete</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
