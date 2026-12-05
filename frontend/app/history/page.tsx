"use client";

import React, { Suspense, useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  History as HistoryIcon,
  Trash2,
  X,
  Search,
  UserCircle,
  AlertCircle,
  Clock,
  PlaySquare,
  RefreshCw,
  Film
} from "lucide-react";
import {
  WatchHistoryItem,
  getWatchHistory,
  removeFromHistory,
  clearWatchHistory
} from "@/lib/api";
import { formatDuration, formatViews, formatTimeAgo } from "@/lib/formatters";
import { useAuth } from "@/context/AuthContext";

function HistoryPageContent() {
  const { user, token: authContextToken, isAuthenticated, loading: authLoading } = useAuth();

  const [historyItems, setHistoryItems] = useState<WatchHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Local search filter for history items
  const [searchFilter, setSearchFilter] = useState("");

  // Confirmation modal state for clearing history
  const [showClearModal, setShowClearModal] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Return verified token from AuthContext only when authenticated
  const getStoredToken = useCallback(() => {
    return isAuthenticated && authContextToken ? authContextToken : "";
  }, [isAuthenticated, authContextToken]);

  // Fetch user's watch history
  const fetchHistory = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const data = await getWatchHistory(token);
      if (data.success && Array.isArray(data.history)) {
        setHistoryItems(data.history);
      } else {
        setHistoryItems([]);
      }
    } catch (err) {
      console.error("Failed to fetch watch history:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load watch history. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [getStoredToken]);

  useEffect(() => {
    if (!authLoading) {
      if (isAuthenticated) {
        fetchHistory();
      } else {
        setLoading(false);
      }
    }
  }, [authLoading, isAuthenticated, fetchHistory]);

  // Handle removing a single video from history
  const handleRemoveItem = async (historyId: string, videoId: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const token = getStoredToken();
    if (!token) return;

    // Optimistic UI update
    const previous = [...historyItems];
    setHistoryItems((prev) => prev.filter((item) => item._id !== historyId && item.video?._id !== videoId));

    try {
      await removeFromHistory(videoId, token);
      setActionNotice("Video removed from watch history.");
      setTimeout(() => setActionNotice(null), 3000);
    } catch (err) {
      // Rollback on failure
      setHistoryItems(previous);
      setActionNotice(
        err instanceof Error
          ? err.message
          : "Failed to remove video from history."
      );
      setTimeout(() => setActionNotice(null), 3500);
    }
  };

  // Handle clearing all watch history
  const handleClearAll = async () => {
    const token = getStoredToken();
    if (!token) return;

    setIsClearing(true);
    try {
      await clearWatchHistory(token);
      setHistoryItems([]);
      setShowClearModal(false);
      setActionNotice("All watch history cleared.");
      setTimeout(() => setActionNotice(null), 3000);
    } catch (err) {
      setActionNotice(
        err instanceof Error
          ? err.message
          : "Failed to clear watch history. Please try again."
      );
      setTimeout(() => setActionNotice(null), 3500);
    } finally {
      setIsClearing(false);
    }
  };

  // Filter history items by local search query
  const filteredHistory = useMemo(() => {
    if (!searchFilter.trim()) return historyItems;
    const query = searchFilter.toLowerCase().trim();
    return historyItems.filter((item) => {
      const titleMatch = item.video?.title?.toLowerCase().includes(query);
      const channelMatch = item.video?.owner?.username?.toLowerCase().includes(query);
      return titleMatch || channelMatch;
    });
  }, [historyItems, searchFilter]);

  // Fallback thumbnails
  const fallbackThumbnail =
    "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=640&q=80";
  const fallbackAvatar =
    "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=100&q=80";

  // 1. Initial Auth Loading or History Loading Skeleton
  if (authLoading || (loading && isAuthenticated)) {
    return <HistorySkeleton />;
  }

  // 2. Guest Interface: Prompt to Sign In
  if (!isAuthenticated) {
    return (
      <div className="mx-auto my-24 flex max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 mb-5 shadow-xs">
          <HistoryIcon className="h-10 w-10 text-red-600" />
        </div>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
          Keep track of what you watch
        </h2>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 max-w-sm">
          Watch history isn&apos;t viewable when signed out. Sign in to see your watched videos, pick up where you left off, and clear your history anytime.
        </p>
        <Link
          href="/login?redirect=/history"
          className="mt-6 flex items-center gap-2 rounded-full bg-red-600 hover:bg-red-700 text-white px-6 py-2.5 text-sm font-semibold transition-colors shadow-sm"
        >
          <UserCircle className="h-5 w-5" />
          <span>Sign In</span>
        </Link>
      </div>
    );
  }

  // 3. Error Alert State
  if (error && historyItems.length === 0) {
    return (
      <div className="mx-auto my-20 flex max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400 mb-3">
          <AlertCircle className="h-7 w-7" />
        </div>
        <h3 className="text-lg font-bold text-zinc-900 dark:text-white">
          Failed to load watch history
        </h3>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          {error}
        </p>
        <button
          onClick={fetchHistory}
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
      {/* Action Notification Toast */}
      {actionNotice && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl bg-zinc-900 text-white px-4 py-2.5 text-sm font-medium shadow-2xl dark:bg-white dark:text-zinc-900 animate-in fade-in slide-in-from-bottom-2 duration-150">
          <span>{actionNotice}</span>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-8">
        {/* ================= LEFT: HISTORY VIDEO FEED ================= */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4 mb-6">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white flex items-center gap-2.5">
                <HistoryIcon className="h-6 w-6 text-red-600" />
                <span>Watch history</span>
              </h1>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                {historyItems.length} {historyItems.length === 1 ? "video" : "videos"} watched
              </p>
            </div>

            {/* Mobile Clear Button (visible when screen < lg) */}
            {historyItems.length > 0 && (
              <button
                type="button"
                onClick={() => setShowClearModal(true)}
                className="lg:hidden flex items-center gap-1.5 rounded-full border border-zinc-300 dark:border-zinc-700 px-3.5 py-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear all</span>
              </button>
            )}
          </div>

          {/* History Item List */}
          {historyItems.length === 0 ? (
            /* Empty State */
            <div className="my-20 flex flex-col items-center justify-center text-center p-8 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-3xl">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-400 mb-2">
                <PlaySquare className="h-8 w-8" />
              </div>
              <h3 className="mt-2 text-lg font-bold text-zinc-900 dark:text-white">
                This list has no videos
              </h3>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400 max-w-sm">
                Videos that you watch on CLIPOZA will be recorded here so you can easily find them again.
              </p>
              <Link
                href="/"
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] hover:opacity-90 text-white px-5 py-2.5 text-sm font-semibold transition-opacity shadow-xs"
              >
                <Film className="h-4 w-4" />
                <span>Explore Videos</span>
              </Link>
            </div>
          ) : filteredHistory.length === 0 ? (
            /* Search filter with 0 matches */
            <div className="my-16 text-center">
              <p className="text-base font-semibold text-zinc-800 dark:text-zinc-200">
                No videos match &quot;{searchFilter}&quot;
              </p>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                Try searching for a different title or creator.
              </p>
              <button
                type="button"
                onClick={() => setSearchFilter("")}
                className="mt-4 text-xs font-semibold text-red-600 hover:underline"
              >
                Clear filter
              </button>
            </div>
          ) : (
            /* List of Watched Videos */
            <div className="flex flex-col divide-y divide-zinc-100 dark:divide-zinc-850">
              {filteredHistory.map((item) => {
                const video = item.video;
                if (!video) return null;

                const channelName = video.owner?.username || "Creator";

                return (
                  <div
                    key={item._id}
                    className="group relative flex flex-col sm:flex-row gap-4 py-4 hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50 rounded-2xl sm:p-3 transition-colors"
                  >
                    {/* Video Thumbnail */}
                    <Link
                      href={`/watch/${video._id}`}
                      className="relative aspect-video w-full sm:w-60 md:w-64 shrink-0 overflow-hidden rounded-xl bg-zinc-200 dark:bg-zinc-800 shadow-2xs"
                    >
                      <img
                        src={video.thumbnailUrl || fallbackThumbnail}
                        alt={video.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                      {video.duration > 0 && (
                        <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/85 px-1.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-2xs">
                          {formatDuration(video.duration)}
                        </span>
                      )}
                    </Link>

                    {/* Metadata & Actions */}
                    <div className="flex flex-col flex-1 min-w-0 justify-between">
                      <div>
                        {/* Title & Remove Button */}
                        <div className="flex items-start justify-between gap-2">
                          <Link href={`/watch/${video._id}`}>
                            <h3
                              title={video.title}
                              className="line-clamp-2 text-sm sm:text-base font-semibold leading-snug text-zinc-900 dark:text-zinc-50 group-hover:text-red-600 dark:group-hover:text-red-500 transition-colors"
                            >
                              {video.title}
                            </h3>
                          </Link>

                          {/* Individual Item Remove Button */}
                          <button
                            type="button"
                            onClick={(e) => handleRemoveItem(item._id, video._id, e)}
                            title="Remove from watch history"
                            aria-label="Remove video from watch history"
                            className="p-1.5 rounded-full text-zinc-400 hover:text-zinc-700 hover:bg-zinc-200/80 dark:hover:text-zinc-200 dark:hover:bg-zinc-800 transition-colors shrink-0 cursor-pointer"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>

                        {/* Channel & Views */}
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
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
                          <span>Uploaded {formatTimeAgo(video.createdAt)}</span>
                        </div>

                        {/* Description excerpt */}
                        {video.description && (
                          <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-relaxed hidden sm:block">
                            {video.description}
                          </p>
                        )}
                      </div>

                      {/* Watched Timestamp Badge */}
                      <div className="mt-3 flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">
                        <Clock className="h-3.5 w-3.5" />
                        <span>Watched {formatTimeAgo(item.watchedAt)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ================= RIGHT: CONTROLS & MANAGEMENT PANEL ================= */}
        {historyItems.length > 0 && (
          <div className="lg:w-80 shrink-0 space-y-6 pt-2">
            {/* Search History Input */}
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Search watch history"
                className="w-full rounded-full border border-white/10 bg-[#1C1F29] pl-10 pr-9 py-2 text-sm text-white placeholder-[#A1A1AA] outline-none focus:border-[#8B5CF6] focus:ring-1 focus:ring-[#8B5CF6] transition-all"
              />
              {searchFilter && (
                <button
                  type="button"
                  onClick={() => setSearchFilter("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Actions Card */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#1C1F29] p-5 space-y-4 shadow-2xs">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-white uppercase tracking-wider">
                History Controls
              </h3>

              <button
                type="button"
                onClick={() => setShowClearModal(true)}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors text-left cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                <span>Clear all watch history</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Confirmation Modal for Clearing History */}
      {showClearModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="relative w-full max-w-md rounded-2xl bg-[#1C1F29] p-6 shadow-2xl border border-white/[0.08]">
            <h3 className="text-lg font-bold text-zinc-900 dark:text-white">
              Clear watch history?
            </h3>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              Your CLIPOZA watch history will be permanently cleared from this account. You cannot undo this action.
            </p>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowClearModal(false)}
                disabled={isClearing}
                className="rounded-full px-4 py-2 text-sm font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                disabled={isClearing}
                className="rounded-full bg-red-600 hover:bg-red-700 text-white px-5 py-2 text-sm font-semibold transition-colors disabled:opacity-50"
              >
                {isClearing ? "Clearing..." : "Clear watch history"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Skeleton placeholder while loading
function HistorySkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 animate-pulse">
      <div className="h-8 w-48 rounded-lg bg-zinc-200 dark:bg-zinc-800 mb-6" />
      <div className="flex flex-col sm:flex-row gap-8">
        <div className="flex-1 space-y-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="flex flex-col sm:flex-row gap-4 p-2">
              <div className="aspect-video w-full sm:w-64 rounded-xl bg-zinc-200 dark:bg-zinc-800 shrink-0" />
              <div className="flex-1 space-y-2 pt-1">
                <div className="h-5 w-3/4 rounded bg-zinc-200 dark:bg-zinc-800" />
                <div className="h-4 w-1/3 rounded bg-zinc-200 dark:bg-zinc-800" />
                <div className="h-3 w-1/2 rounded bg-zinc-200 dark:bg-zinc-800 mt-2" />
              </div>
            </div>
          ))}
        </div>
        <div className="hidden lg:block w-80 space-y-4">
          <div className="h-10 w-full rounded-full bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-32 w-full rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
        </div>
      </div>
    </div>
  );
}

export default function HistoryPage() {
  return (
    <Suspense fallback={<HistorySkeleton />}>
      <HistoryPageContent />
    </Suspense>
  );
}

