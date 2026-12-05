"use client";

import React, { Suspense, useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  Clock,
  Play,
  X,
  UserCircle,
  AlertCircle,
  RefreshCw,
  Film,
  Share2,
  Check
} from "lucide-react";
import {
  PlaylistItem,
  getPlaylistById,
  removeVideoFromPlaylist
} from "@/lib/api";
import { formatDuration, formatViews, formatTimeAgo } from "@/lib/formatters";
import { useAuth } from "@/context/AuthContext";

function WatchLaterSkeleton() {
  return (
    <div className="mx-auto max-w-[1720px] p-4 sm:p-6 lg:p-8 animate-pulse">
      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* Left Hero Skeleton */}
        <div className="w-full lg:w-96 rounded-3xl bg-zinc-200 dark:bg-zinc-800 p-6 h-[460px]" />
        {/* Right Video List Skeleton */}
        <div className="flex-1 w-full space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="flex items-center gap-4 rounded-2xl bg-zinc-100 dark:bg-zinc-800/60 p-3 h-24"
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function WatchLaterContent() {
  const { user, token: authContextToken, isAuthenticated, loading: authLoading } = useAuth();

  const [playlist, setPlaylist] = useState<PlaylistItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Return verified token from AuthContext only when authenticated
  const getStoredToken = useCallback(() => {
    return isAuthenticated && authContextToken ? authContextToken : "";
  }, [isAuthenticated, authContextToken]);

  // Fetch the user's Watch Later playlist
  const fetchWatchLater = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const data = await getPlaylistById("watch-later", token);
      if (data.success && data.playlist) {
        setPlaylist(data.playlist);
      } else {
        setError("Unable to load Watch Later playlist.");
      }
    } catch (err: any) {
      console.error("Failed to fetch Watch Later:", err);
      setError(
        err instanceof Error ? err.message : "Unable to load Watch Later playlist. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [getStoredToken]);

  useEffect(() => {
    if (!authLoading) {
      if (isAuthenticated) {
        fetchWatchLater();
      } else {
        setLoading(false);
      }
    }
  }, [authLoading, isAuthenticated, fetchWatchLater]);

  // Handle removing a video from Watch Later
  const handleRemoveVideo = async (videoId: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const token = getStoredToken();
    if (!token || !playlist) return;

    // Optimistic UI update
    const previousVideos = [...playlist.videos];
    setPlaylist((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        videos: prev.videos.filter((v) => v._id !== videoId),
        videoCount: Math.max(0, (prev.videoCount || prev.videos.length) - 1)
      };
    });

    try {
      const res = await removeVideoFromPlaylist("watch-later", videoId, token);
      if (res.success) {
        setActionNotice("Removed from Watch Later.");
        setTimeout(() => setActionNotice(null), 3000);
      } else {
        // Rollback
        setPlaylist((prev) => (prev ? { ...prev, videos: previousVideos } : null));
        setActionNotice(res.message || "Failed to remove video.");
        setTimeout(() => setActionNotice(null), 3500);
      }
    } catch (err: any) {
      // Rollback
      setPlaylist((prev) => (prev ? { ...prev, videos: previousVideos } : null));
      setActionNotice(err.message || "Error removing video.");
      setTimeout(() => setActionNotice(null), 3500);
    }
  };

  const handleShare = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const fallbackThumbnail =
    "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=640&q=80";

  // 1. Initial Auth Loading or Data Loading Skeleton
  if (authLoading || (loading && isAuthenticated)) {
    return <WatchLaterSkeleton />;
  }

  // 2. Guest Interface: Prompt to Sign In
  if (!isAuthenticated) {
    return (
      <div className="mx-auto my-24 flex max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 mb-5 shadow-xs">
          <Clock className="h-10 w-10" />
        </div>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
          Keep track of what you want to watch
        </h2>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 max-w-sm">
          Save videos to watch later and enjoy them whenever you want across all your devices.
        </p>
        <Link
          href="/login?redirect=/playlist/watch-later"
          className="mt-6 flex items-center gap-2 rounded-full bg-red-600 hover:bg-red-700 text-white px-6 py-2.5 text-sm font-semibold transition-colors shadow-sm"
        >
          <UserCircle className="h-5 w-5" />
          <span>Sign In</span>
        </Link>
      </div>
    );
  }

  // 3. Error State
  if (error || !playlist) {
    return (
      <div className="mx-auto my-24 flex max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-400 mb-5">
          <AlertCircle className="h-10 w-10" />
        </div>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
          Watch Later Unavailable
        </h2>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 max-w-sm">
          {error || "An error occurred while loading your Watch Later playlist."}
        </p>
        <div className="mt-6 flex items-center gap-3">
          <button
            onClick={fetchWatchLater}
            className="inline-flex items-center gap-2 rounded-full bg-zinc-900 dark:bg-white dark:text-zinc-900 text-white px-5 py-2.5 text-sm font-semibold hover:bg-zinc-800 transition-colors"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Try Again</span>
          </button>
          <Link
            href="/"
            className="rounded-full border border-zinc-300 dark:border-zinc-700 px-5 py-2.5 text-sm font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  const videos = playlist.videos || [];
  const firstVideo = videos.length > 0 ? videos[0] : null;
  const username = user?.username || "You";

  return (
    <div className="mx-auto max-w-[1720px] p-4 sm:p-6 lg:p-8">
      {/* Floating Action Notice Toast */}
      {actionNotice && (
        <div
          role="alert"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-2xl bg-zinc-900 px-5 py-3 text-sm font-medium text-white shadow-2xl dark:bg-zinc-100 dark:text-zinc-900 animate-in fade-in slide-in-from-bottom-5"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
          <span>{actionNotice}</span>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* ================= LEFT HERO / SIDEBAR PANEL ================= */}
        <div className="w-full lg:w-96 lg:sticky lg:top-20 shrink-0">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-b from-indigo-900 via-zinc-900 to-black p-6 text-white shadow-xl border border-zinc-200/10 dark:border-zinc-800">
            {/* Thumbnail Poster / Backdrop */}
            <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-zinc-950 shadow-md">
              <img
                src={firstVideo?.thumbnailUrl || fallbackThumbnail}
                alt="Watch Later"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
                <Clock className="h-10 w-10 text-white/90 drop-shadow-md" />
              </div>
            </div>

            {/* Playlist Meta */}
            <div className="mt-5">
              <div className="flex items-center gap-2 mb-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-300 backdrop-blur-xs">
                  <Clock className="h-3 w-3" />
                  Watch Later
                </span>
                <span className="inline-flex items-center rounded-full bg-zinc-800 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-400">
                  Private
                </span>
              </div>

              <h1 className="text-2xl font-bold tracking-tight leading-tight">
                Watch Later
              </h1>

              <div className="mt-3 flex items-center gap-2 text-xs text-zinc-300">
                <span className="font-semibold text-white">{username}</span>
                <span>•</span>
                <span>
                  {videos.length} {videos.length === 1 ? "video" : "videos"}
                </span>
                <span>•</span>
                <span>Updated {formatTimeAgo(playlist.updatedAt || playlist.createdAt)}</span>
              </div>
            </div>

            {/* Actions: Play All & Share */}
            <div className="mt-6 flex flex-col gap-2.5">
              {firstVideo ? (
                <Link
                  href={`/watch/${firstVideo._id}`}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-white text-zinc-950 px-5 py-3 text-sm font-bold shadow-md hover:bg-zinc-100 transition-colors"
                >
                  <Play className="h-4 w-4 fill-zinc-950" />
                  <span>Play all</span>
                </Link>
              ) : (
                <button
                  disabled
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-zinc-800 text-zinc-400 px-5 py-3 text-sm font-bold cursor-not-allowed"
                >
                  <Play className="h-4 w-4" />
                  <span>Play all</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleShare}
                className="flex items-center justify-center gap-2 rounded-full bg-zinc-800/80 hover:bg-zinc-700/80 px-4 py-2 text-xs font-semibold text-zinc-200 transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="text-emerald-400">Copied</span>
                  </>
                ) : (
                  <>
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Share</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* ================= RIGHT LIST: WATCH LATER VIDEOS ================= */}
        <div className="flex-1 w-full min-w-0">
          {videos.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-300 dark:border-zinc-800 p-12 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-400 mb-4">
                <Clock className="h-8 w-8" />
              </div>
              <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                Your Watch Later list is empty
              </h3>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400 max-w-sm">
                Save videos by clicking the "Save" button on any video to watch them later.
              </p>
              <Link
                href="/"
                className="mt-6 rounded-full bg-red-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-red-700 transition-colors shadow-xs"
              >
                Explore Videos
              </Link>
            </div>
          ) : (
            <div className="space-y-2">
              {videos.map((vid, index) => {
                const vidOwnerName = vid.owner?.username || "CLIPOZA Creator";

                return (
                  <div
                    key={vid._id}
                    className="group relative flex items-center gap-3 sm:gap-4 rounded-2xl p-2.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
                  >
                    {/* Index Number */}
                    <div className="w-5 text-center text-xs font-semibold text-zinc-400 dark:text-zinc-500 shrink-0">
                      {index + 1}
                    </div>

                    {/* Video Thumbnail */}
                    <Link
                      href={`/watch/${vid._id}`}
                      className="relative aspect-video w-32 sm:w-44 shrink-0 overflow-hidden rounded-xl bg-zinc-900 shadow-2xs"
                    >
                      <img
                        src={vid.thumbnailUrl || fallbackThumbnail}
                        alt={vid.title}
                        className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                      {vid.duration > 0 && (
                        <div className="absolute bottom-1 right-1 rounded-md bg-black/85 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          {formatDuration(vid.duration)}
                        </div>
                      )}
                    </Link>

                    {/* Video Details */}
                    <div className="flex-1 min-w-0 pr-8">
                      <Link
                        href={`/watch/${vid._id}`}
                        className="font-semibold text-sm sm:text-base text-zinc-900 dark:text-zinc-100 line-clamp-2 hover:underline leading-snug"
                      >
                        {vid.title}
                      </Link>

                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                        {vid.owner?._id ? (
                          <Link
                            href={`/channel/${vid.owner._id}`}
                            className="hover:text-zinc-900 dark:hover:text-zinc-200 font-medium truncate"
                          >
                            {vidOwnerName}
                          </Link>
                        ) : (
                          <span className="truncate">{vidOwnerName}</span>
                        )}
                        <span>•</span>
                        <span>{formatViews(vid.views)}</span>
                        <span>•</span>
                        <span>{formatTimeAgo(vid.createdAt)}</span>
                      </div>
                    </div>

                    {/* Action: Remove Video from Watch Later */}
                    <div className="absolute right-3 top-1/2 -translate-y-1/2">
                      <button
                        type="button"
                        onClick={(e) => handleRemoveVideo(vid._id, e)}
                        title="Remove from Watch Later"
                        className="opacity-0 group-hover:opacity-100 rounded-full p-2 text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-all cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function WatchLaterPage() {
  return (
    <Suspense fallback={<WatchLaterSkeleton />}>
      <WatchLaterContent />
    </Suspense>
  );
}

