"use client";

import React, { Suspense, useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  Tv,
  UserCircle,
  AlertCircle,
  RefreshCw,
  Film,
  Users,
  Compass,
  Check,
  ChevronRight,
  UserMinus,
  Sparkles
} from "lucide-react";
import {
  Video,
  SubscribedChannelItem,
  getSubscribedChannels,
  getSubscriptionsFeed,
  unsubscribeFromChannel
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import VideoCard from "@/components/VideoCard";

function SubscriptionsSkeleton() {
  return (
    <div className="mx-auto max-w-[1920px] p-4 sm:p-6 lg:p-8 animate-pulse">
      {/* Header Skeleton */}
      <div className="h-8 w-48 rounded-xl bg-zinc-200 dark:bg-zinc-800 mb-6" />

      {/* Channel Rail Skeleton */}
      <div className="flex items-center gap-6 overflow-x-hidden pb-4 mb-8 border-b border-zinc-200 dark:border-zinc-800">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <div key={i} className="flex flex-col items-center gap-2 shrink-0">
            <div className="h-16 w-16 rounded-full bg-zinc-200 dark:bg-zinc-800" />
            <div className="h-3 w-14 rounded-md bg-zinc-200 dark:bg-zinc-800" />
          </div>
        ))}
      </div>

      {/* Video Grid Skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-y-8 gap-x-4">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
          <div key={i} className="flex flex-col gap-3">
            <div className="aspect-video w-full rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
            <div className="flex gap-3">
              <div className="h-9 w-9 rounded-full bg-zinc-200 dark:bg-zinc-800 shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-5/6 rounded-md bg-zinc-200 dark:bg-zinc-800" />
                <div className="h-3 w-1/2 rounded-md bg-zinc-200 dark:bg-zinc-800" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SubscriptionsContent() {
  const { user, token: authContextToken, isAuthenticated, loading: authLoading } = useAuth();

  const [channels, setChannels] = useState<SubscribedChannelItem[]>([]);
  const [videos, setVideos] = useState<Video[]>([]);
  const [selectedChannelId, setSelectedChannelId] = useState<string | "all">("all");
  const [page, setPage] = useState<number>(1);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [unsubscribingId, setUnsubscribingId] = useState<string | null>(null);

  const FEED_PAGE_SIZE = 20;

  // Return verified token from AuthContext only when authenticated
  const getStoredToken = useCallback(() => {
    return isAuthenticated && authContextToken ? authContextToken : "";
  }, [isAuthenticated, authContextToken]);

  // Fetch channels and first page of subscriptions feed concurrently
  const loadSubscriptionsData = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [channelsRes, feedRes] = await Promise.all([
        getSubscribedChannels(token),
        getSubscriptionsFeed(token, 1, FEED_PAGE_SIZE, selectedChannelId)
      ]);

      if (channelsRes.success && Array.isArray(channelsRes.channels)) {
        setChannels(channelsRes.channels);
      } else {
        setChannels([]);
      }

      if (feedRes.success && Array.isArray(feedRes.videos)) {
        setVideos(feedRes.videos);
        setPage(feedRes.page || 1);
        setHasMore(Boolean(feedRes.hasMore));
      } else {
        setVideos([]);
        setPage(1);
        setHasMore(false);
      }
    } catch (err: any) {
      console.error("Failed to load subscriptions:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load subscriptions. Please check your connection."
      );
    } finally {
      setLoading(false);
    }
  }, [getStoredToken, selectedChannelId]);

  // Load subsequent pages of subscriptions feed
  const handleLoadMore = async () => {
    const token = getStoredToken();
    if (!token || loadingMore || !hasMore) return;

    const nextPage = page + 1;
    setLoadingMore(true);

    try {
      const feedRes = await getSubscriptionsFeed(
        token,
        nextPage,
        FEED_PAGE_SIZE,
        selectedChannelId
      );
      if (feedRes.success && Array.isArray(feedRes.videos)) {
        setVideos((prev) => {
          const existingIds = new Set(prev.map((v) => v._id));
          const uniqueNext = feedRes.videos.filter((v) => !existingIds.has(v._id));
          return [...prev, ...uniqueNext];
        });
        setPage(feedRes.page || nextPage);
        setHasMore(Boolean(feedRes.hasMore));
      }
    } catch (err: any) {
      setActionNotice(err?.message || "Failed to load more videos.");
      setTimeout(() => setActionNotice(null), 3500);
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    if (!authLoading) {
      if (isAuthenticated) {
        loadSubscriptionsData();
      } else {
        setLoading(false);
      }
    }
  }, [authLoading, isAuthenticated, loadSubscriptionsData]);

  // Handle immediate unsubscribe from the rail or manage action
  const handleUnsubscribe = async (channelId: string, channelName: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const token = getStoredToken();
    if (!token || unsubscribingId) return;

    setUnsubscribingId(channelId);

    // Optimistically update channels & feed
    const previousChannels = [...channels];
    const previousVideos = [...videos];

    setChannels((prev) => prev.filter((c) => c._id !== channelId));
    setVideos((prev) =>
      prev.filter((v) => {
        const ownerId = typeof v.owner === "object" ? v.owner?._id : v.owner;
        return ownerId !== channelId;
      })
    );

    if (selectedChannelId === channelId) {
      setSelectedChannelId("all");
    }

    try {
      const res = await unsubscribeFromChannel(channelId, token);
      if (res.success) {
        setActionNotice(`Unsubscribed from ${channelName}`);
        setTimeout(() => setActionNotice(null), 3000);
      } else {
        // Rollback
        setChannels(previousChannels);
        setVideos(previousVideos);
        setActionNotice(res.message || "Failed to unsubscribe.");
        setTimeout(() => setActionNotice(null), 3500);
      }
    } catch (err: any) {
      // Rollback
      setChannels(previousChannels);
      setVideos(previousVideos);
      setActionNotice(err.message || "Error unsubscribing.");
      setTimeout(() => setActionNotice(null), 3500);
    } finally {
      setUnsubscribingId(null);
    }
  };

  // Filtered videos based on rail selection
  const displayedVideos = useMemo(() => {
    if (selectedChannelId === "all") {
      return videos;
    }
    return videos.filter((v) => {
      const ownerId = typeof v.owner === "object" ? v.owner?._id : v.owner;
      return ownerId === selectedChannelId;
    });
  }, [videos, selectedChannelId]);

  const fallbackAvatar =
    "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=120&q=80";

  // 1. Initial Auth Loading or Data Loading Skeleton
  if (authLoading || (loading && isAuthenticated)) {
    return <SubscriptionsSkeleton />;
  }

  // 2. Guest Interface: Prompt to Sign In
  if (!isAuthenticated) {
    return (
      <div className="mx-auto my-24 flex max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#8B5CF6]/20 text-[#8B5CF6] mb-5 shadow-xs">
          <Tv className="h-10 w-10" />
        </div>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
          Don't miss new videos
        </h2>
        <p className="mt-2 text-sm text-[#A1A1AA] max-w-sm">
          Sign in to see updates from your favorite CLIPOZA channels, personalized recommendations, and creator uploads.
        </p>
        <Link
          href="/login?redirect=/subscriptions"
          className="mt-6 flex items-center gap-2 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] hover:opacity-90 text-white px-6 py-2.5 text-sm font-semibold transition-opacity shadow-sm"
        >
          <UserCircle className="h-5 w-5" />
          <span>Sign In</span>
        </Link>
      </div>
    );
  }

  // 3. Error State
  if (error) {
    return (
      <div className="mx-auto my-24 flex max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-400 mb-5">
          <AlertCircle className="h-10 w-10" />
        </div>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
          Subscriptions Unavailable
        </h2>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 max-w-sm">
          {error}
        </p>
        <div className="mt-6 flex items-center gap-3">
          <button
            onClick={loadSubscriptionsData}
            className="inline-flex items-center gap-2 rounded-full bg-zinc-900 dark:bg-white dark:text-zinc-900 text-white px-5 py-2.5 text-sm font-semibold hover:bg-zinc-800 transition-colors"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Try Again</span>
          </button>
          <Link
            href="/"
            className="rounded-full border border-zinc-300 dark:border-zinc-700 px-5 py-2.5 text-sm font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            Explore Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1920px] p-4 sm:p-6 lg:p-8">
      {/* Action Notice Notification */}
      {actionNotice && (
        <div
          role="alert"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-2xl bg-zinc-900 px-5 py-3 text-sm font-medium text-white shadow-2xl dark:bg-zinc-100 dark:text-zinc-900 animate-in fade-in slide-in-from-bottom-5"
        >
          <Check className="h-4 w-4 shrink-0 text-emerald-500" />
          <span>{actionNotice}</span>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-white flex items-center gap-3">
            <Tv className="h-7 w-7 text-red-600" />
            <span>Subscriptions</span>
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
            Latest uploads and activity from the creators you follow
          </p>
        </div>

        {channels.length > 0 && (
          <div className="flex items-center gap-2 rounded-full bg-zinc-100 dark:bg-zinc-800/80 px-4 py-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
            <Users className="h-3.5 w-3.5 text-red-600" />
            <span>
              {channels.length} {channels.length === 1 ? "channel" : "channels"} followed
            </span>
          </div>
        )}
      </div>

      {/* Subscribed Channels Rail */}
      {channels.length > 0 ? (
        <div className="mb-8 pb-5 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-4 sm:gap-6 overflow-x-auto pb-2 scrollbar-none">
            {/* "All" Filter Pill / Button */}
            <button
              type="button"
              onClick={() => setSelectedChannelId("all")}
              className={`flex flex-col items-center gap-2 shrink-0 group transition-all ${
                selectedChannelId === "all" ? "scale-105" : "opacity-80 hover:opacity-100"
              }`}
            >
              <div
                className={`flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full transition-all ${
                  selectedChannelId === "all"
                    ? "bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] text-white shadow-md ring-2 ring-[#8B5CF6] ring-offset-2 ring-offset-[#111318]"
                    : "bg-[#242631] text-zinc-300 hover:bg-white/10"
                }`}
              >
                <Sparkles className="h-6 w-6" />
              </div>
              <span
                className={`text-xs font-medium truncate max-w-[72px] ${
                  selectedChannelId === "all"
                    ? "font-bold text-[#8B5CF6]"
                    : "text-[#A1A1AA]"
                }`}
              >
                All
              </span>
            </button>

            {/* Subscribed Channel Avatars */}
            {channels.map((ch) => {
              const isSelected = selectedChannelId === ch._id;

              return (
                <div key={ch._id} className="relative group shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedChannelId(isSelected ? "all" : ch._id)
                    }
                    className={`flex flex-col items-center gap-2 transition-all ${
                      isSelected ? "scale-105" : "opacity-85 hover:opacity-100"
                    }`}
                  >
                    <div
                      className={`relative h-14 w-14 sm:h-16 sm:w-16 overflow-hidden rounded-full transition-all ${
                        isSelected
                          ? "ring-2 ring-red-600 ring-offset-2 ring-offset-white dark:ring-offset-zinc-950 shadow-md"
                          : "ring-1 ring-zinc-200 dark:ring-zinc-700 hover:ring-zinc-400"
                      }`}
                    >
                      <img
                        src={ch.avatar || fallbackAvatar}
                        alt={ch.username}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <span
                      title={`@${ch.username}`}
                      className={`text-xs truncate max-w-[72px] ${
                        isSelected
                          ? "font-bold text-[#8B5CF6]"
                          : "font-medium text-zinc-300"
                      }`}
                    >
                      @{ch.username}
                    </span>
                  </button>

                  {/* Channel Page Shortcut & Unsubscribe Quick Actions */}
                  <div className="absolute -top-1 -right-1 opacity-0 group-hover:opacity-100 transition-opacity flex items-center">
                    <button
                      type="button"
                      onClick={(e) => handleUnsubscribe(ch._id, ch.username, e)}
                      title={`Unsubscribe from ${ch.username}`}
                      className="flex h-5 w-5 items-center justify-center rounded-full bg-zinc-900 text-zinc-300 hover:text-red-400 hover:bg-zinc-800 shadow-md"
                    >
                      <UserMinus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Filter notice if a single creator is filtered */}
          {selectedChannelId !== "all" && (
            <div className="mt-3 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <span>Showing uploads from selected channel.</span>
              <button
                type="button"
                onClick={() => setSelectedChannelId("all")}
                className="font-semibold text-red-600 dark:text-red-500 hover:underline"
              >
                Show all subscribed creators
              </button>
            </div>
          )}
        </div>
      ) : null}

      {/* Feed Content */}
      {channels.length === 0 ? (
        /* Empty State: User has not subscribed to any channels yet */
        <div className="mx-auto my-16 flex max-w-lg flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-300 dark:border-zinc-800 p-10 text-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 mb-5 shadow-xs">
            <Compass className="h-10 w-10" />
          </div>
          <h2 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-white">
            No subscriptions yet
          </h2>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 max-w-md">
            Subscribe to your favorite channels to see their newest videos, premieres, and updates appear right here.
          </p>
          <Link
            href="/"
            className="mt-6 flex items-center gap-2 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] hover:opacity-90 text-white px-6 py-2.5 text-sm font-semibold transition-opacity shadow-xs"
          >
            <span>Explore Videos</span>
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
      ) : displayedVideos.length === 0 ? (
        /* Empty State: Followed channels have not uploaded any videos yet */
        <div className="mx-auto my-16 flex max-w-md flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-300 dark:border-zinc-800 p-8 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-400 mb-4">
            <Film className="h-8 w-8" />
          </div>
          <h3 className="text-lg font-bold text-zinc-900 dark:text-white">
            No videos uploaded yet
          </h3>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            {selectedChannelId !== "all"
              ? "This creator hasn't published any videos yet."
              : "The channels you follow haven't posted any videos yet. Check back soon!"}
          </p>
          {selectedChannelId !== "all" && (
            <button
              type="button"
              onClick={() => setSelectedChannelId("all")}
              className="mt-4 rounded-full bg-zinc-900 dark:bg-white dark:text-zinc-900 text-white px-4 py-2 text-xs font-semibold hover:bg-zinc-800 transition-colors"
            >
              Back to all subscriptions
            </button>
          )}
        </div>
      ) : (
        /* Active Video Grid */
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-y-8 gap-x-4">
            {displayedVideos.map((video) => (
              <VideoCard key={video._id} video={video} />
            ))}
          </div>

          {hasMore && (
            <div className="mt-10 flex justify-center">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="inline-flex items-center gap-2 rounded-full border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-6 py-2.5 text-sm font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-60 cursor-pointer shadow-2xs"
              >
                {loadingMore ? "Loading more..." : "Load more videos"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function SubscriptionsPage() {
  return (
    <Suspense fallback={<SubscriptionsSkeleton />}>
      <SubscriptionsContent />
    </Suspense>
  );
}

