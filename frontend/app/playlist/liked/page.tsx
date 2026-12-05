"use client";

import React, { Suspense, useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  ThumbsUp,
  Play,
  Trash2,
  X,
  UserCircle,
  AlertCircle,
  RefreshCw,
  Clock,
  Film
} from "lucide-react";
import {
  LikedVideoItem,
  getLikedVideos,
  toggleVideoLike
} from "@/lib/api";
import { formatDuration, formatViews, formatTimeAgo } from "@/lib/formatters";
import { useAuth } from "@/context/AuthContext";

function LikedVideosContent() {
  const { user, token: authContextToken, isAuthenticated, loading: authLoading } = useAuth();

  const [likes, setLikes] = useState<LikedVideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Return verified token from AuthContext only when authenticated
  const getStoredToken = useCallback(() => {
    return isAuthenticated && authContextToken ? authContextToken : "";
  }, [isAuthenticated, authContextToken]);

  // Fetch the user's liked videos
  const fetchLikedVideos = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const data = await getLikedVideos(token);
      if (data.success && Array.isArray(data.likes)) {
        setLikes(data.likes);
      } else {
        setLikes([]);
      }
    } catch (err) {
      console.error("Failed to fetch liked videos:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load liked videos. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [getStoredToken]);

  useEffect(() => {
    if (!authLoading) {
      if (isAuthenticated) {
        fetchLikedVideos();
      } else {
        setLoading(false);
      }
    }
  }, [authLoading, isAuthenticated, fetchLikedVideos]);

  // Handle removing a video from liked videos (Unlike)
  const handleUnlike = async (videoId: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const token = getStoredToken();
    if (!token) return;

    // Optimistic UI update
    const previousLikes = [...likes];
    setLikes((prev) => prev.filter((item) => item.video?._id !== videoId));

    try {
      const res = await toggleVideoLike(videoId, token);
      if (res.success && !res.isLiked) {
        setActionNotice("Removed from Liked videos.");
        setTimeout(() => setActionNotice(null), 3000);
      } else {
        // Rollback if server returned unexpected status
        setLikes(previousLikes);
        setActionNotice(res.message || "Failed to unlike video.");
        setTimeout(() => setActionNotice(null), 3500);
      }
    } catch (err) {
      // Rollback on network/server error
      setLikes(previousLikes);
      setActionNotice(
        err instanceof Error ? err.message : "Error unliking video. Please try again."
      );
      setTimeout(() => setActionNotice(null), 3500);
    }
  };

  const firstVideo = useMemo(() => {
    return likes.length > 0 && likes[0].video ? likes[0].video : null;
  }, [likes]);

  const fallbackThumbnail =
    "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=640&q=80";

  // 1. Initial Auth Loading or Data Loading Skeleton
  if (authLoading || (loading && isAuthenticated)) {
    return <LikedVideosSkeleton />;
  }

  // 2. Guest Interface: Prompt to Sign In
  if (!isAuthenticated) {
    return (
      <div className="mx-auto my-24 flex max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 mb-5 shadow-xs">
          <ThumbsUp className="h-10 w-10 fill-red-600 dark:fill-red-500" />
        </div>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
          Keep track of videos you like
        </h2>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 max-w-sm">
          Sign in to access your Liked videos playlist, re-watch your favorites, and manage your collection anytime.
        </p>
        <Link
          href="/login?redirect=/playlist/liked"
          className="mt-6 flex items-center gap-2 rounded-full bg-red-600 hover:bg-red-700 text-white px-6 py-2.5 text-sm font-semibold transition-colors shadow-sm"
        >
          <UserCircle className="h-5 w-5" />
          <span>Sign In</span>
        </Link>
      </div>
    );
  }

  // 3. Error Alert State
  if (error && likes.length === 0) {
    return (
      <div className="mx-auto my-20 flex max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400 mb-3">
          <AlertCircle className="h-7 w-7" />
        </div>
        <h3 className="text-lg font-bold text-zinc-900 dark:text-white">
          Failed to load liked videos
        </h3>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          {error}
        </p>
        <button
          onClick={fetchLikedVideos}
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-zinc-900 dark:bg-white dark:text-zinc-900 text-white px-5 py-2.5 text-sm font-semibold hover:bg-zinc-800 transition-colors"
        >
          <RefreshCw className="h-4 w-4" />
          <span>Try Again</span>
        </button>
      </div>
    );
  }

  // 4. Authenticated Interface
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6">
      {/* Toast Notification */}
      {actionNotice && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl bg-zinc-900 text-white px-4 py-2.5 text-sm font-medium shadow-2xl dark:bg-white dark:text-zinc-900 animate-in fade-in slide-in-from-bottom-2 duration-150">
          <span>{actionNotice}</span>
        </div>
      )}

      {likes.length === 0 ? (
        /* Empty Liked Videos State */
        <div className="my-20 flex flex-col items-center justify-center text-center p-8 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-3xl max-w-lg mx-auto">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-400 mb-3">
            <ThumbsUp className="h-8 w-8 text-zinc-400" />
          </div>
          <h3 className="text-xl font-bold text-zinc-900 dark:text-white">
            No liked videos yet
          </h3>
          <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400 max-w-sm leading-relaxed">
            Videos you like will show up here. Explore recommendations and hit the thumbs-up button on any video to add it.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-red-600 hover:bg-red-700 text-white px-5 py-2.5 text-sm font-semibold transition-colors shadow-xs"
          >
            <Film className="h-4 w-4" />
            <span>Explore Videos</span>
          </Link>
        </div>
      ) : (
        /* Populated Liked Videos View */
        <div className="flex flex-col lg:flex-row gap-8 items-start">
          {/* ================= LEFT: PLAYLIST HERO SIDEBAR ================= */}
          <div className="w-full lg:w-80 lg:sticky lg:top-20 shrink-0 rounded-3xl p-6 bg-gradient-to-b from-indigo-900/80 via-zinc-900 to-zinc-950 text-white shadow-xl border border-zinc-800/80 overflow-hidden">
            {/* Featured First Video Thumbnail */}
            <div className="relative aspect-video w-full rounded-2xl overflow-hidden shadow-lg bg-zinc-900 group">
              <img
                src={firstVideo?.thumbnailUrl || fallbackThumbnail}
                alt="Liked videos playlist"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              {firstVideo && (
                <div className="absolute inset-0 bg-black/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <Link
                    href={`/watch/${firstVideo._id}`}
                    className="flex h-12 w-12 items-center justify-center rounded-full bg-white/90 text-zinc-900 shadow-md transition-transform group-hover:scale-110"
                  >
                    <Play className="h-5 w-5 fill-zinc-900 translate-x-0.5" />
                  </Link>
                </div>
              )}
            </div>

            {/* Playlist Metadata */}
            <div className="mt-5 space-y-2">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/20 text-white text-xs">
                  <ThumbsUp className="h-4 w-4 fill-white" />
                </span>
                <span className="text-xs uppercase font-bold tracking-wider text-white/80">
                  Playlist
                </span>
              </div>

              <h1 className="text-2xl font-extrabold tracking-tight text-white">
                Liked videos
              </h1>

              <div className="pt-1 text-xs text-zinc-300 space-y-1">
                <p className="font-semibold text-white">
                  {user?.username || "You"}
                </p>
                <p className="text-zinc-400">
                  {likes.length} {likes.length === 1 ? "video" : "videos"} • Updated recently
                </p>
              </div>

              {/* Play All Button */}
              {firstVideo && (
                <div className="pt-4">
                  <Link
                    href={`/watch/${firstVideo._id}`}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-white hover:bg-zinc-100 text-zinc-900 py-2.5 text-sm font-bold transition-colors shadow-md"
                  >
                    <Play className="h-4 w-4 fill-zinc-900 translate-x-0.5" />
                    <span>Play all</span>
                  </Link>
                </div>
              )}
            </div>
          </div>

          {/* ================= RIGHT: LIKED VIDEOS LIST ================= */}
          <div className="flex-1 min-w-0 w-full">
            <div className="border-b border-zinc-200 dark:border-zinc-800 pb-3 mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
                All Liked Videos
              </h2>
              <span className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">
                Sorted by newest liked
              </span>
            </div>

            <div className="flex flex-col divide-y divide-zinc-100 dark:divide-zinc-850">
              {likes.map((item, index) => {
                const video = item.video;
                if (!video) return null;

                const channelName = video.owner?.username || "Creator";

                return (
                  <div
                    key={item._id}
                    className="group relative flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4 py-3.5 hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50 rounded-2xl sm:p-2.5 transition-colors"
                  >
                    {/* Index Number */}
                    <span className="hidden sm:flex w-6 shrink-0 justify-center text-xs font-semibold text-zinc-400 dark:text-zinc-500">
                      {index + 1}
                    </span>

                    {/* Thumbnail */}
                    <Link
                      href={`/watch/${video._id}`}
                      className="relative aspect-video w-full sm:w-48 md:w-52 shrink-0 overflow-hidden rounded-xl bg-zinc-200 dark:bg-zinc-800 shadow-2xs cursor-pointer"
                    >
                      <img
                        src={video.thumbnailUrl || fallbackThumbnail}
                        alt={video.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                      {video.duration > 0 && (
                        <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/85 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-2xs">
                          {formatDuration(video.duration)}
                        </span>
                      )}
                    </Link>

                    {/* Details */}
                    <div className="flex flex-col flex-1 min-w-0 justify-between w-full">
                      <div className="flex items-start justify-between gap-2">
                        <Link href={`/watch/${video._id}`} className="cursor-pointer">
                          <h3
                            title={video.title}
                            className="line-clamp-2 text-sm sm:text-base font-semibold leading-snug text-zinc-900 dark:text-zinc-50 group-hover:text-red-600 dark:group-hover:text-red-500 transition-colors"
                          >
                            {video.title}
                          </h3>
                        </Link>

                        {/* Unlike / Remove Button */}
                        <button
                          type="button"
                          onClick={(e) => handleUnlike(video._id, e)}
                          title="Remove from Liked videos"
                          aria-label="Remove video from Liked videos"
                          className="p-1.5 rounded-full text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/30 transition-colors shrink-0 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      {/* Creator & Stats */}
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                        {video.owner?._id ? (
                          <Link
                            href={`/channel/${video.owner._id}`}
                            className="font-medium hover:text-zinc-900 dark:hover:text-zinc-200 transition-colors"
                          >
                            {channelName}
                          </Link>
                        ) : (
                          <span className="font-medium">{channelName}</span>
                        )}
                        <span>•</span>
                        <span>{formatViews(video.views)}</span>
                        <span>•</span>
                        <span>{formatTimeAgo(video.createdAt)}</span>
                      </div>

                      {/* Liked Date */}
                      <div className="mt-2 flex items-center gap-1.5 text-[11px] text-zinc-400 dark:text-zinc-500 font-medium">
                        <Clock className="h-3 w-3" />
                        <span>Liked {formatTimeAgo(item.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Loading Skeleton
function LikedVideosSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 animate-pulse">
      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* Left Hero Skeleton */}
        <div className="w-full lg:w-80 shrink-0 rounded-3xl p-6 bg-zinc-200 dark:bg-zinc-800 space-y-4">
          <div className="aspect-video w-full rounded-2xl bg-zinc-300 dark:bg-zinc-700" />
          <div className="h-6 w-3/4 rounded bg-zinc-300 dark:bg-zinc-700" />
          <div className="h-4 w-1/2 rounded bg-zinc-300 dark:bg-zinc-700" />
          <div className="h-10 w-full rounded-full bg-zinc-300 dark:bg-zinc-700 mt-4" />
        </div>

        {/* Right List Skeleton */}
        <div className="flex-1 w-full space-y-4">
          <div className="h-6 w-40 rounded bg-zinc-200 dark:bg-zinc-800 mb-6" />
          {[...Array(4)].map((_, i) => (
            <div key={i} className="flex flex-col sm:flex-row gap-4 p-2 items-center">
              <div className="aspect-video w-full sm:w-48 rounded-xl bg-zinc-200 dark:bg-zinc-800 shrink-0" />
              <div className="flex-1 space-y-2 w-full">
                <div className="h-5 w-4/5 rounded bg-zinc-200 dark:bg-zinc-800" />
                <div className="h-3 w-1/3 rounded bg-zinc-200 dark:bg-zinc-800" />
                <div className="h-3 w-1/4 rounded bg-zinc-200 dark:bg-zinc-800 mt-2" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function LikedVideosPage() {
  return (
    <Suspense fallback={<LikedVideosSkeleton />}>
      <LikedVideosContent />
    </Suspense>
  );
}

