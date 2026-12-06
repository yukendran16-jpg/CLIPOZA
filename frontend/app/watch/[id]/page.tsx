"use client";

import React, { Suspense, useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ApiError,
  getVideoById,
  getVideos,
  getVideoLikeStatus,
  toggleVideoLike,
  getSubscriptionStatus,
  subscribeToChannel,
  unsubscribeFromChannel,
  addToHistory,
  requestVideoDownload,
  resolveBackendStreamUrl,
  sendWatchHeartbeat,
  Video
} from "@/lib/api";
import { formatViews, formatTimeAgo, formatCompactNumber } from "@/lib/formatters";
import { useAuth } from "@/context/AuthContext";
import CompactVideoCard from "@/components/CompactVideoCard";
import CommentsSection from "@/components/CommentsSection";
import SaveToPlaylistModal from "@/components/SaveToPlaylistModal";
import {
  AlertCircle,
  ThumbsUp,
  ThumbsDown,
  Share2,
  Bookmark,
  Check,
  RefreshCw,
  Film,
  Download,
  Loader2,
  Lock,
  Crown
} from "lucide-react";

function WatchPageSkeleton() {
  return (
    <div className="mx-auto max-w-[1720px] p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col lg:flex-row gap-6">
        {/* Main Video Column Skeleton */}
        <div className="flex-1 min-w-0 animate-pulse">
          <div className="aspect-video w-full rounded-2xl bg-[#151515]" />
          <div className="mt-4 h-6 w-3/4 rounded-md bg-[#151515]" />
          <div className="mt-4 flex items-center justify-between border-b border-white/[0.08] pb-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-[#151515]" />
              <div className="space-y-2">
                <div className="h-4 w-28 rounded bg-[#151515]" />
                <div className="h-3 w-20 rounded bg-[#151515]" />
              </div>
            </div>
            <div className="h-9 w-24 rounded-full bg-[#151515]" />
          </div>
          <div className="mt-4 h-24 w-full rounded-xl bg-[#151515]" />
        </div>

        {/* Related Videos Column Skeleton */}
        <div className="w-full lg:w-[380px] xl:w-[420px] shrink-0 space-y-4 animate-pulse">
          <div className="h-5 w-32 rounded bg-[#151515] mb-3" />
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex gap-3">
              <div className="aspect-video w-36 sm:w-40 rounded-xl bg-[#151515] shrink-0" />
              <div className="flex-1 space-y-2 py-1">
                <div className="h-3.5 w-full rounded bg-[#151515]" />
                <div className="h-3 w-2/3 rounded bg-[#151515]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function WatchContent() {
  const params = useParams();
  const id = params?.id as string;
  const { user, token: authContextToken, isAuthenticated, loading: authLoading } = useAuth();

  const [video, setVideo] = useState<Video | null>(null);
  const [relatedVideos, setRelatedVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [videoLoadError, setVideoLoadError] = useState(false);
  const [isDescExpanded, setIsDescExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<{
    type: "error" | "info";
    message: string;
  } | null>(null);
  const [accessLock, setAccessLock] = useState<{
    locked: boolean;
    reason?: string | null;
    message?: string;
    requiredPlan?: string;
  } | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  // Like & Unlike State
  const [likeCount, setLikeCount] = useState<number>(0);
  const [isLiked, setIsLiked] = useState<boolean>(false);
  const [isDisliked, setIsDisliked] = useState<boolean>(false);
  const [isLikeLoading, setIsLikeLoading] = useState<boolean>(false);
  const [likeNotice, setLikeNotice] = useState<{
    type: "error" | "info";
    message: string;
  } | null>(null);

  // Subscription State
  const [subscriberCount, setSubscriberCount] = useState<number>(0);
  const [isSubscribed, setIsSubscribed] = useState<boolean>(false);
  const [isSubLoading, setIsSubLoading] = useState<boolean>(false);
  const [subNotice, setSubNotice] = useState<string | null>(null);

  // Return verified token from AuthContext only when authenticated
  const getStoredToken = (): string | null => {
    return isAuthenticated && authContextToken ? authContextToken : null;
  };

  // Fetch initial like count and user's liked status
  const fetchLikeStatus = async (videoId: string) => {
    if (!videoId || !/^[a-fA-F0-9]{24}$/.test(videoId)) return;
    try {
      const token = getStoredToken();
      const res = await getVideoLikeStatus(videoId, token || undefined);
      if (res.success) {
        setLikeCount(res.likeCount);
        setIsLiked(res.isLiked);
      }
    } catch (err) {
      if (!(err instanceof ApiError && (err.status === 400 || err.status === 404))) {
        console.warn("Failed to fetch like status:", err);
      }
    }
  };

  // Fetch creator subscriber count and user's subscription status
  const fetchSubscription = async (channelId: string) => {
    if (!channelId) return;
    try {
      const token = getStoredToken();
      const res = await getSubscriptionStatus(channelId, token || undefined);
      if (res.success) {
        setSubscriberCount(res.subscriberCount);
        setIsSubscribed(res.isSubscribed);
      }
    } catch (err) {
      if (!(err instanceof ApiError && (err.status === 400 || err.status === 404))) {
        console.warn("Failed to fetch subscription status:", err);
      }
    }
  };

  // Handle Subscribe / Unsubscribe toggle with safe optimistic updates and rollback
  const handleSubscribeToggle = async () => {
    if (isSubLoading || !video?.owner?._id) return;

    const token = getStoredToken();
    if (!token) {
      setSubNotice("Please sign in to subscribe.");
      setTimeout(() => setSubNotice(null), 4000);
      return;
    }

    if (user?._id === video.owner._id) {
      setSubNotice("You cannot subscribe to your own channel.");
      setTimeout(() => setSubNotice(null), 4000);
      return;
    }

    setSubNotice(null);

    // Optimistic UI update
    const previousIsSubscribed = isSubscribed;
    const previousSubscriberCount = subscriberCount;

    const nextIsSubscribed = !previousIsSubscribed;
    const nextSubscriberCount = nextIsSubscribed
      ? previousSubscriberCount + 1
      : Math.max(0, previousSubscriberCount - 1);

    setIsSubscribed(nextIsSubscribed);
    setSubscriberCount(nextSubscriberCount);
    setIsSubLoading(true);

    try {
      const res = nextIsSubscribed
        ? await subscribeToChannel(video.owner._id, token)
        : await unsubscribeFromChannel(video.owner._id, token);

      if (res.success) {
        setIsSubscribed(res.isSubscribed);
        setSubscriberCount(res.subscriberCount);
      } else {
        // Rollback
        setIsSubscribed(previousIsSubscribed);
        setSubscriberCount(previousSubscriberCount);
        setSubNotice(res.message || "Failed to update subscription.");
        setTimeout(() => setSubNotice(null), 4000);
      }
    } catch (err) {
      // Rollback
      setIsSubscribed(previousIsSubscribed);
      setSubscriberCount(previousSubscriberCount);
      setSubNotice(
        err instanceof Error
          ? err.message
          : "Error updating subscription. Please try again."
      );
      setTimeout(() => setSubNotice(null), 4000);
    } finally {
      setIsSubLoading(false);
    }
  };

  const handleDislikeToggle = async () => {
    const token = getStoredToken();
    if (!token) {
      setLikeNotice({
        type: "info",
        message: "Please log in to react to this video.",
      });
      setTimeout(() => setLikeNotice(null), 4000);
      return;
    }

    const nextDisliked = !isDisliked;
    setIsDisliked(nextDisliked);
    if (nextDisliked && isLiked) {
      await handleLikeToggle();
    }
  };
  const handleLikeToggle = async () => {
    if (isLikeLoading || !id) return;

    const token = getStoredToken();
    if (!token) {
      setLikeNotice({
        type: "info",
        message: "Please log in to like this video.",
      });
      setTimeout(() => setLikeNotice(null), 4000);
      return;
    }

    setLikeNotice(null);

    // Optimistic UI update
    const previousIsLiked = isLiked;
    const previousLikeCount = likeCount;

    const nextIsLiked = !previousIsLiked;
    const nextLikeCount = nextIsLiked
      ? previousLikeCount + 1
      : Math.max(0, previousLikeCount - 1);

    setIsLiked(nextIsLiked);
    setLikeCount(nextLikeCount);
    setIsLikeLoading(true);

    try {
      const res = await toggleVideoLike(id, token);
      if (res.success) {
        // Synchronize with server authoritative state
        setIsLiked(res.isLiked);
        setLikeCount(res.likeCount);
        if (res.isLiked) setIsDisliked(false);
      } else {
        // Rollback on non-success response
        setIsLiked(previousIsLiked);
        setLikeCount(previousLikeCount);
        setLikeNotice({
          type: "error",
          message: res.message || "Could not update like status.",
        });
        setTimeout(() => setLikeNotice(null), 4000);
      }
    } catch (err) {
      // Rollback on network or server error
      setIsLiked(previousIsLiked);
      setLikeCount(previousLikeCount);
      setLikeNotice({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Failed to update like status. Please try again.",
      });
      setTimeout(() => setLikeNotice(null), 4000);
    } finally {
      setIsLikeLoading(false);
    }
  };

  // Fetch video details by ID
  const fetchVideoDetails = async () => {
    if (!id) return;
    if (!/^[a-fA-F0-9]{24}$/.test(id)) {
      setError("Invalid video ID format.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setVideoLoadError(false);

    try {
      const res = await getVideoById(id, getStoredToken());
      if (res.success && res.video) {
        setVideo(res.video);
        if (res.locked || res.video.locked) {
          setAccessLock({
            locked: true,
            reason: res.accessDeniedReason || res.video.accessDeniedReason,
            message: res.accessMessage || "Upgrade your membership to watch this video.",
            requiredPlan: res.requiredPlan || res.video.requiredPlan,
          });
        } else {
          setAccessLock(null);
        }
        if (res.video.owner?._id) {
          fetchSubscription(res.video.owner._id);
        }
      } else {
        setError(res.message || "Video not found.");
      }
    } catch (err) {
      if (!(err instanceof ApiError && (err.status === 400 || err.status === 404))) {
        console.warn("Failed to load video:", err);
      }
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load video. Please ensure the backend server is running."
      );
    } finally {
      setLoading(false);
    }
  };

  // Fetch related videos (excluding current video)
  const fetchRelatedVideos = async () => {
    try {
      const res = await getVideos();
      if (res.success && res.videos) {
        setRelatedVideos(res.videos.filter((v) => v._id !== id));
      }
    } catch (err) {
      console.warn("Failed to load related videos:", err);
    }
  };

  useEffect(() => {
    fetchVideoDetails();
    fetchRelatedVideos();
    // Scroll to top when switching videos
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [id]);

  useEffect(() => {
    if (id && !authLoading) {
      fetchLikeStatus(id);
    }
  }, [id, authLoading, isAuthenticated, authContextToken]);

  useEffect(() => {
    if (video?.owner?._id && !authLoading) {
      fetchSubscription(video.owner._id);
    }
  }, [video?.owner?._id, authLoading, isAuthenticated, authContextToken]);

  // Ref to avoid redundant watch history tracking requests
  const recordedHistoryVideoIdRef = useRef<string | null>(null);

  // Automatically record video in watch history only for verified authenticated users
  useEffect(() => {
    if (!id || authLoading || !isAuthenticated || !authContextToken) return;
    if (recordedHistoryVideoIdRef.current !== id) {
      recordedHistoryVideoIdRef.current = id;
      addToHistory(id, authContextToken).catch((err) => {
        console.warn("Watch history record failed:", err?.message || err);
      });
    }
  }, [id, authLoading, isAuthenticated, authContextToken]);

  // Track server-side daily watch-time heartbeat every 15s while actively playing
  useEffect(() => {
    if (!id || !isPlaying || accessLock?.locked) return;
    const interval = setInterval(() => {
      sendWatchHeartbeat(id, 15, getStoredToken())
        .then((res) => {
          if (res.limitReached) {
            setIsPlaying(false);
            setAccessLock({
              locked: true,
              reason: "DAILY_WATCH_LIMIT_REACHED",
              message: `Daily watch limit (${res.dailyWatchMinutesLimit ?? ""} min) reached for your ${res.currentPlan.toUpperCase()} plan.`,
              requiredPlan: res.currentPlan === "free" ? "bronze" : "silver",
            });
          }
        })
        .catch(() => {});
    }, 15000);
    return () => clearInterval(interval);
  }, [id, isPlaying, accessLock?.locked]);

  const handleShare = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  // 1. Loading State Skeleton
  if (loading) {
    return <WatchPageSkeleton />;
  }

  // 2. Error / Not Found State
  if (error || !video) {
    return (
      <div className="mx-auto my-20 flex max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400">
          <AlertCircle className="h-8 w-8" />
        </div>
        <h2 className="mt-4 text-xl font-bold text-zinc-900 dark:text-white">
          Video Unavailable
        </h2>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          {error || "The requested video could not be found or has been removed."}
        </p>
        <div className="mt-6 flex items-center gap-3">
          <button
            onClick={fetchVideoDetails}
            className="inline-flex items-center gap-2 rounded-full bg-zinc-900 dark:bg-white dark:text-zinc-900 text-white px-5 py-2.5 text-sm font-semibold hover:bg-zinc-800 transition-colors"
          >
            <RefreshCw className="h-4 w-4" />
            Try Again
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

  const channelName = video.owner?.username || "CLIPOZA Creator";
  const fallbackAvatar =
    "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=120&q=80";

  return (
    <div className="mx-auto max-w-[1720px] p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col lg:flex-row gap-6">
        {/* ================= LEFT: MAIN VIDEO PLAYER & DETAILS ================= */}
        <div className="flex-1 min-w-0">
          {/* HTML5 Native Video Player */}
          <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black shadow-lg">
            {accessLock?.locked || video.locked || !video.videoUrl ? (
              <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#0F0F13] via-[#13080C] to-[#070709] text-zinc-200">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FF1538]/15 border border-[#FF1538]/40 text-[#FF4D6A] mb-3">
                  <Lock className="h-7 w-7" />
                </div>
                <span className="px-3 py-0.5 rounded-full bg-[#FF1538]/20 border border-[#FF1538]/40 text-[#FF6B84] text-[11px] font-bold uppercase tracking-wider mb-2">
                  {(accessLock?.requiredPlan || video.requiredPlan || "premium").toUpperCase()} Membership
                </span>
                <p className="text-lg font-bold text-white max-w-md">
                  {accessLock?.reason === "DAILY_WATCH_LIMIT_REACHED"
                    ? "Daily Watch Limit Reached"
                    : "Premium Content Locked"}
                </p>
                <p className="text-sm text-zinc-400 mt-1 max-w-md">
                  {accessLock?.message ||
                    "Upgrade your CLIPOZA membership to unlock this video and higher daily allowances."}
                </p>
                <Link
                  href="/plans"
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#FF1538] to-[#C80025] px-5 py-2.5 text-sm font-semibold text-white hover:brightness-110 shadow-[0_0_24px_rgba(255,21,56,0.35)]"
                >
                  <Crown className="h-4 w-4" />
                  Upgrade Membership
                </Link>
              </div>
            ) : videoLoadError ? (
              <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center text-zinc-400">
                <AlertCircle className="h-10 w-10 text-red-500 mb-2" />
                <p className="font-semibold text-white">Video Playback Error</p>
                <p className="text-sm mt-1 max-w-sm">
                  Unable to load the video stream from Cloudinary. Please check your network connection.
                </p>
                <button
                  onClick={() => setVideoLoadError(false)}
                  className="mt-4 rounded-full bg-red-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-700 transition-colors"
                >
                  Retry Player
                </button>
              </div>
            ) : (
              <video
                key={video.videoUrl}
                src={video.videoUrl}
                poster={video.thumbnailUrl}
                controls
                autoPlay
                playsInline
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onEnded={() => setIsPlaying(false)}
                onError={() => setVideoLoadError(true)}
                className="h-full w-full object-contain"
              >
                Your browser does not support the HTML5 video element.
              </video>
            )}
          </div>

          {/* Video Title */}
          <h1 className="mt-4 text-lg sm:text-xl font-bold leading-tight text-zinc-900 dark:text-zinc-50">
            {video.title}
          </h1>

          {/* Channel Bar & Action Buttons */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
            {/* Channel Info */}
            <div className="flex items-center gap-3">
              {video.owner?._id ? (
                <Link
                  href={`/channel/${video.owner._id}`}
                  className="shrink-0"
                >
                  <img
                    src={video.owner?.avatar || fallbackAvatar}
                    alt={channelName}
                    className="h-10 w-10 rounded-full object-cover border border-zinc-200 dark:border-zinc-700 hover:opacity-90 transition-opacity"
                  />
                </Link>
              ) : (
                <img
                  src={video.owner?.avatar || fallbackAvatar}
                  alt={channelName}
                  className="h-10 w-10 rounded-full object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
                />
              )}
              <div>
                {video.owner?._id ? (
                  <Link
                    href={`/channel/${video.owner._id}`}
                    className="font-semibold text-sm text-white leading-tight hover:underline inline-flex items-center gap-1.5"
                  >
                    <span>{video.owner?.displayName || channelName}</span>
                    {video.owner?.username && (
                      <span className="text-xs font-medium text-[#FF1538]">
                        @{video.owner.username}
                      </span>
                    )}
                  </Link>
                ) : (
                  <span className="font-semibold text-sm text-white leading-tight inline-block">
                    {channelName}
                  </span>
                )}
                <p className="text-xs text-[#A1A1AA]">
                  {formatCompactNumber(subscriberCount)}{" "}
                  {subscriberCount === 1 ? "subscriber" : "subscribers"}
                </p>
              </div>

              {/* Subscribe / Subscribed Button */}
              <div className="relative ml-2">
                {user?._id === video.owner?._id ? (
                  <span className="rounded-full bg-zinc-100 dark:bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Your Channel
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleSubscribeToggle}
                    disabled={isSubLoading}
                    className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-xs sm:text-sm font-semibold transition-all ${
                      isSubscribed
                        ? "bg-[#151515] hover:bg-white/10 text-zinc-200 border border-white/10"
                        : "bg-gradient-to-r from-[#FF1538] to-[#A90020] hover:opacity-90 text-white shadow-sm shadow-[#FF1538]/20"
                    } ${
                      isSubLoading
                        ? "opacity-75 cursor-not-allowed"
                        : "cursor-pointer"
                    }`}
                  >
                    {isSubscribed ? (
                      <>
                        <Check className="h-4 w-4 text-zinc-600 dark:text-zinc-300" />
                        <span>Subscribed</span>
                      </>
                    ) : (
                      <span>Subscribe</span>
                    )}
                  </button>
                )}

                {/* Sub Notice Notification */}
                {subNotice && (
                  <div
                    role="alert"
                    className="absolute top-full mt-2 left-0 z-30 flex items-center gap-1.5 rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 px-3 py-1.5 text-xs font-medium shadow-lg whitespace-nowrap animate-in fade-in zoom-in-95"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{subNotice}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Like, Share, Save Actions */}
            <div className="flex items-center gap-2">
              {/* Like / Dislike Pill Group with Notification Popup */}
              <div className="relative">
                <div className="flex items-center rounded-full bg-[#151515] border border-white/[0.08] overflow-hidden shadow-2xs">
                  <button
                    type="button"
                    onClick={handleLikeToggle}
                    disabled={isLikeLoading}
                    title={isLiked ? "Unlike" : "I like this"}
                    className={`flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors border-r border-white/10 ${
                      isLiked
                        ? "text-[#FF4D6A] font-semibold bg-[#FF1538]/20 hover:bg-[#FF1538]/30"
                        : "text-zinc-200 hover:bg-white/[0.08]"
                    } ${isLikeLoading ? "opacity-75 cursor-not-allowed" : "cursor-pointer"}`}
                  >
                    <ThumbsUp
                      className={`h-4 w-4 transition-transform ${
                        isLiked ? "fill-[#FF1538] text-[#FF1538] scale-110" : ""
                      }`}
                    />
                    <span>
                      {likeCount > 0 ? formatCompactNumber(likeCount) : "Like"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDislikeToggle}
                    disabled={isLikeLoading}
                    aria-pressed={isDisliked}
                    title={isDisliked ? "Remove dislike" : "I dislike this"}
                    className={`flex items-center px-3 py-2 text-xs sm:text-sm transition-colors ${
                      isDisliked
                        ? "text-white bg-white/15 font-semibold"
                        : "text-zinc-200 hover:bg-white/[0.08]"
                    } ${isLikeLoading ? "opacity-75 cursor-not-allowed" : "cursor-pointer"}`}
                  >
                    <ThumbsDown className={`h-4 w-4 ${isDisliked ? "fill-current" : ""}`} />
                  </button>
                </div>

                {/* Floating Notification for Login Required or Error */}
                {likeNotice && (
                  <div
                    role="alert"
                    className={`absolute top-full mt-2 left-0 z-30 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium shadow-lg whitespace-nowrap animate-in fade-in zoom-in-95 duration-150 ${
                      likeNotice.type === "error"
                        ? "bg-red-600 text-white dark:bg-red-700"
                        : "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                    }`}
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{likeNotice.message}</span>
                  </div>
                )}
              </div>

              {/* Share Button */}
              <button
                type="button"
                onClick={handleShare}
                className="flex items-center gap-1.5 rounded-full bg-[#151515] border border-white/[0.08] px-3.5 py-2 text-xs sm:text-sm font-medium text-zinc-200 hover:bg-white/[0.08] transition-colors shadow-2xs"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-green-600 dark:text-green-400" />
                    <span className="text-green-600 dark:text-green-400 font-semibold">
                      Copied!
                    </span>
                  </>
                ) : (
                  <>
                    <Share2 className="h-4 w-4" />
                    <span>Share</span>
                  </>
                )}
              </button>

              {/* Save Button */}
              <button
                type="button"
                onClick={() => setIsSaveModalOpen(true)}
                className="flex items-center gap-1.5 rounded-full bg-[#151515] border border-white/[0.08] px-3.5 py-2 text-xs sm:text-sm font-medium text-zinc-200 hover:bg-white/[0.08] transition-colors shadow-2xs"
              >
                <Bookmark className="h-4 w-4" />
                <span>Save</span>
              </button>

              {/* Secure Download Button */}
              <button
                type="button"
                disabled={isDownloading}
                onClick={async () => {
                  const tok = getStoredToken();
                  if (!tok) {
                    setDownloadNotice({
                      type: "error",
                      message: "Please sign in to download videos.",
                    });
                    return;
                  }
                  setIsDownloading(true);
                  setDownloadNotice(null);
                  try {
                    const idemKey =
                      typeof crypto !== "undefined" && crypto.randomUUID
                        ? `dl-${video._id}-${crypto.randomUUID()}`
                        : `dl-${video._id}-${Date.now()}`;
                    const res = await requestVideoDownload(video._id, tok, idemKey);
                    if (res.success && res.streamUrl) {
                      const a = document.createElement("a");
                      a.href = resolveBackendStreamUrl(res.streamUrl);
                      a.rel = "noopener";
                      document.body.appendChild(a);
                      a.click();
                      a.remove();
                      const remainingLabel =
                        res.quota.isUnlimited || res.quota.dailyRemaining === null
                          ? "Unlimited"
                          : `${res.quota.dailyRemaining}/${res.quota.dailyLimit}`;
                      setDownloadNotice({
                        type: "info",
                        message: res.duplicateWithin24h
                          ? `Re-downloading (no quota used). Daily remaining: ${remainingLabel}.`
                          : `Download started (${res.quota.planLabel} plan). Daily remaining: ${remainingLabel}.`,
                      });
                    }
                  } catch (err) {
                    setDownloadNotice({
                      type: "error",
                      message:
                        err instanceof Error ? err.message : "Failed to start download.",
                    });
                  } finally {
                    setIsDownloading(false);
                  }
                }}
                className="flex items-center gap-1.5 rounded-full bg-[#151515] border border-white/[0.08] px-3.5 py-2 text-xs sm:text-sm font-medium text-zinc-200 hover:bg-white/[0.08] transition-colors shadow-2xs disabled:opacity-50 cursor-pointer"
              >
                {isDownloading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>Download</span>
              </button>
            </div>
          </div>

          {downloadNotice && (
            <div
              className={`mt-3 rounded-xl border px-3.5 py-2 text-xs ${
                downloadNotice.type === "error"
                  ? "border-[#FF1538]/35 bg-[#FF1538]/10 text-[#FFB3BE]"
                  : "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
              }`}
            >
              {downloadNotice.message}
            </div>
          )}

          {/* Description Drawer Box */}
          <div className="mt-4 rounded-2xl bg-[#121212] border border-white/[0.08] p-4 text-sm transition-all shadow-2xs">
            <div className="flex flex-wrap items-center gap-2 font-semibold text-white">
              <span>{formatViews(video.views)}</span>
              <span>•</span>
              <span>{formatTimeAgo(video.createdAt)}</span>
              {video.category && (
                <>
                  <span>•</span>
                  <span className="rounded bg-[#151515] border border-white/[0.08] px-2 py-0.5 text-xs font-semibold text-[#FF1538]">
                    #{video.category}
                  </span>
                </>
              )}
            </div>

            <p
              className={`mt-2.5 whitespace-pre-wrap text-zinc-700 dark:text-zinc-300 leading-relaxed ${
                isDescExpanded ? "" : "line-clamp-3"
              }`}
            >
              {video.description || "No description provided for this video."}
            </p>

            {video.description && video.description.length > 120 && (
              <button
                type="button"
                onClick={() => setIsDescExpanded(!isDescExpanded)}
                className="mt-2 text-xs font-bold text-zinc-900 dark:text-white hover:underline block"
              >
                {isDescExpanded ? "Show less" : "...more"}
              </button>
            )}
          </div>

          {/* ================= COMMENTS & REPLIES SECTION ================= */}
          <CommentsSection videoId={video._id} />
        </div>

        {/* ================= RIGHT: RELATED VIDEOS FEED ================= */}
        <aside className="w-full lg:w-[380px] xl:w-[420px] shrink-0">
          <h3 className="font-bold text-base text-white mb-3.5 flex items-center gap-2">
            <Film className="h-4 w-4 text-[#FF1538]" />
            Related Videos
          </h3>

          {relatedVideos.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/10 p-6 text-center text-[#A1A1AA] text-sm">
              No other videos uploaded yet.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {relatedVideos.map((item) => (
                <CompactVideoCard key={item._id} video={item} />
              ))}
            </div>
          )}
        </aside>
      </div>

      {/* Save to Playlist Modal */}
      {id && (
        <SaveToPlaylistModal
          videoId={id}
          isOpen={isSaveModalOpen}
          onClose={() => setIsSaveModalOpen(false)}
        />
      )}
    </div>
  );
}

export default function WatchPage() {
  return (
    <Suspense fallback={<WatchPageSkeleton />}>
      <WatchContent />
    </Suspense>
  );
}
