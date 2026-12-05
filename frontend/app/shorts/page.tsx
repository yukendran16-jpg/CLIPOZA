"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Flame,
  ThumbsUp,
  MessageSquare,
  Share2,
  Volume2,
  VolumeX,
  Play,
  Pause,
  ChevronUp,
  ChevronDown,
  X,
  AlertCircle,
  RefreshCw,
  Upload,
  Check,
  Bell,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  ApiError,
  getShortsFeed,
  getSubscriptionStatus,
  getVideoById,
  getVideoLikeStatus,
  ShortFeedItem,
  subscribeToChannel,
  toggleVideoLike,
  unsubscribeFromChannel,
} from "@/lib/api";
import CommentsSection from "@/components/CommentsSection";
import { formatCompactNumber, formatTimeAgo } from "@/lib/formatters";

const FALLBACK_AVATAR =
  "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=100&q=80";

function ShortsSkeleton() {
  return (
    <div className="flex h-[calc(100vh-3.5rem)] items-center justify-center bg-[#080808] p-4 animate-pulse">
      <div className="relative aspect-[9/16] h-full max-h-[820px] w-full max-w-[420px] rounded-2xl bg-[#151515]" />
    </div>
  );
}

function ShortsFeedWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const targetShortId = searchParams.get("v");

  const { user, token, isAuthenticated } = useAuth();

  const [shorts, setShorts] = useState<ShortFeedItem[]>([]);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Player controls
  const [isMuted, setIsMuted] = useState<boolean>(true);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [showComments, setShowComments] = useState<boolean>(false);
  const [showFullDesc, setShowFullDesc] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Active Short interactive states (likes & subscription)
  const [likeMap, setLikeMap] = useState<
    Record<string, { liked: boolean; count: number }>
  >({});
  const [subMap, setSubMap] = useState<
    Record<string, { isSubscribed: boolean; subscriberCount: number }>
  >({});
  const [likePending, setLikePending] = useState<boolean>(false);
  const [subPending, setSubPending] = useState<boolean>(false);

  const videoRefs = useRef<Map<string, HTMLVideoElement>>(new Map());
  const trackedViewsRef = useRef<Set<string>>(new Set());
  const wheelLockRef = useRef<number>(0);
  const touchStartYRef = useRef<number | null>(null);

  const loadShortsPage = useCallback(
    async (pageNum: number, append: boolean) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setError(null);
      }

      try {
        const res = await getShortsFeed({ page: pageNum, limit: 8 }, token);
        if (!res.success) {
          throw new Error(res.message || "Failed to load Shorts feed.");
        }

        const incoming = res.shorts || [];
        setPage(res.page || pageNum);
        setHasMore(Boolean(res.hasMore));

        setShorts((prev) => {
          const merged = append
            ? [
                ...prev,
                ...incoming.filter(
                  (item) => !prev.some((existing) => existing._id === item._id)
                ),
              ]
            : incoming;

          if (!append && targetShortId) {
            const idx = merged.findIndex((s) => s._id === targetShortId);
            if (idx >= 0) {
              setActiveIndex(idx);
            }
          }
          return merged;
        });

        setLikeMap((prev) => {
          const next = { ...prev };
          for (const item of incoming) {
            if (!next[item._id]) {
              next[item._id] = {
                liked: Boolean(item.isLiked),
                count: item.likesCount || 0,
              };
            }
          }
          return next;
        });
      } catch (err: unknown) {
        if (!append) {
          setError(
            err instanceof Error ? err.message : "Failed to load Shorts feed."
          );
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [token, targetShortId]
  );

  useEffect(() => {
    loadShortsPage(1, false);
  }, [loadShortsPage]);

  const activeShort = shorts[activeIndex] || null;

  // Fetch additional page proactively when approaching the end of loaded Shorts
  useEffect(() => {
    if (
      hasMore &&
      !loadingMore &&
      !loading &&
      shorts.length > 0 &&
      activeIndex >= shorts.length - 2
    ) {
      loadShortsPage(page + 1, true);
    }
  }, [activeIndex, shorts.length, hasMore, loadingMore, loading, page, loadShortsPage]);

  // Synchronize playback: play active Short, pause & rewind inactive ones
  useEffect(() => {
    setIsPaused(false);
    setShowFullDesc(false);

    videoRefs.current.forEach((videoEl, id) => {
      if (!activeShort || id !== activeShort._id) {
        videoEl.pause();
        try {
          videoEl.currentTime = 0;
        } catch {}
      } else {
        videoEl.muted = isMuted;
        const playPromise = videoEl.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(() => {
            // Autoplay blocked by browser policy until user interaction
            setIsPaused(true);
          });
        }
      }
    });
  }, [activeShort?._id]);

  // Keep mute state synced on the active element
  useEffect(() => {
    if (!activeShort) return;
    const el = videoRefs.current.get(activeShort._id);
    if (el) {
      el.muted = isMuted;
    }
  }, [isMuted, activeShort]);

  // Record view & ViewEvent + hydrate live like/subscription state for active Short
  useEffect(() => {
    if (!activeShort) return;
    const shortId = activeShort._id;
    const ownerId = activeShort.owner?._id;
    let cancelled = false;

    const hydrateActiveShort = async () => {
      // Increment views once per Short per viewer session using existing getVideoById endpoint
      if (!trackedViewsRef.current.has(shortId)) {
        trackedViewsRef.current.add(shortId);
        getVideoById(shortId)
          .then((res) => {
            if (!cancelled && res.success && res.video) {
              setShorts((prev) =>
                prev.map((s) =>
                  s._id === shortId ? { ...s, views: res.video.views } : s
                )
              );
            }
          })
          .catch(() => {});
      }

      if (isAuthenticated && token) {
        getVideoLikeStatus(shortId, token)
          .then((res) => {
            if (!cancelled && res.success) {
              setLikeMap((prev) => ({
                ...prev,
                [shortId]: { liked: res.isLiked, count: res.likeCount },
              }));
            }
          })
          .catch(() => {});
      }

      if (ownerId) {
        getSubscriptionStatus(ownerId, token || undefined)
          .then((res) => {
            if (!cancelled && res.success) {
              setSubMap((prev) => ({
                ...prev,
                [ownerId]: {
                  isSubscribed: res.isSubscribed,
                  subscriberCount: res.subscriberCount,
                },
              }));
            }
          })
          .catch(() => {});
      }
    };

    hydrateActiveShort();
    return () => {
      cancelled = true;
    };
  }, [activeShort?._id, activeShort?.owner?._id, isAuthenticated, token]);

  const goNext = useCallback(() => {
    setActiveIndex((prev) => (prev < shorts.length - 1 ? prev + 1 : prev));
  }, [shorts.length]);

  const goPrev = useCallback(() => {
    setActiveIndex((prev) => (prev > 0 ? prev - 1 : prev));
  }, []);

  // Keyboard navigation (ArrowUp / ArrowDown / Space)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === "ArrowDown") {
        e.preventDefault();
        goNext();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        goPrev();
      } else if (e.key === " ") {
        e.preventDefault();
        if (activeShort) {
          const el = videoRefs.current.get(activeShort._id);
          if (el) {
            if (el.paused) {
              el.play().catch(() => {});
              setIsPaused(false);
            } else {
              el.pause();
              setIsPaused(true);
            }
          }
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goNext, goPrev, activeShort]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (showComments) return;
    const now = Date.now();
    if (now - wheelLockRef.current < 450) return;
    if (Math.abs(e.deltaY) < 25) return;

    wheelLockRef.current = now;
    if (e.deltaY > 0) goNext();
    else goPrev();
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (showComments || touchStartYRef.current === null) return;
    const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
    const diff = touchStartYRef.current - endY;
    touchStartYRef.current = null;
    if (Math.abs(diff) < 45) return;
    if (diff > 0) goNext();
    else goPrev();
  };

  const handleTogglePlayPause = () => {
    if (!activeShort) return;
    const el = videoRefs.current.get(activeShort._id);
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
      setIsPaused(false);
    } else {
      el.pause();
      setIsPaused(true);
    }
  };

  const handleLike = async () => {
    if (!activeShort || likePending) return;
    if (!isAuthenticated || !token) {
      router.push(`/login?redirect=${encodeURIComponent(`/shorts?v=${activeShort._id}`)}`);
      return;
    }

    setLikePending(true);
    try {
      const res = await toggleVideoLike(activeShort._id, token);
      if (res.success) {
        setLikeMap((prev) => ({
          ...prev,
          [activeShort._id]: { liked: res.isLiked, count: res.likeCount },
        }));
      }
    } catch (err) {
      if (!(err instanceof ApiError && err.isAuthError)) {
        console.warn("Shorts like error:", err);
      }
    } finally {
      setLikePending(false);
    }
  };

  const handleSubscribe = async () => {
    if (!activeShort?.owner?._id || subPending) return;
    const channelId = activeShort.owner._id;
    if (!isAuthenticated || !token) {
      router.push(`/login?redirect=${encodeURIComponent(`/shorts?v=${activeShort._id}`)}`);
      return;
    }

    const currentlySub = subMap[channelId]?.isSubscribed || false;
    setSubPending(true);
    try {
      const res = currentlySub
        ? await unsubscribeFromChannel(channelId, token)
        : await subscribeToChannel(channelId, token);
      if (res.success) {
        setSubMap((prev) => ({
          ...prev,
          [channelId]: {
            isSubscribed: res.isSubscribed,
            subscriberCount: res.subscriberCount,
          },
        }));
      }
    } catch (err) {
      if (!(err instanceof ApiError && err.isAuthError)) {
        console.warn("Shorts subscribe error:", err);
      }
    } finally {
      setSubPending(false);
    }
  };

  const handleShare = async () => {
    if (!activeShort || typeof window === "undefined") return;
    const shareUrl = `${window.location.origin}/shorts?v=${activeShort._id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(activeShort._id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {}
  };

  if (loading) {
    return <ShortsSkeleton />;
  }

  if (error) {
    return (
      <div className="mx-auto my-20 flex max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400 mb-4">
          <AlertCircle className="h-8 w-8" />
        </div>
        <h1 className="text-xl font-bold text-zinc-900 dark:text-white">
          Unable to load Shorts
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{error}</p>
        <button
          type="button"
          onClick={() => loadShortsPage(1, false)}
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] hover:opacity-90 text-white px-5 py-2.5 text-sm font-semibold transition-opacity cursor-pointer"
        >
          <RefreshCw className="h-4 w-4" />
          <span>Try Again</span>
        </button>
      </div>
    );
  }

  if (shorts.length === 0) {
    return (
      <div className="mx-auto my-20 flex max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-[#151515] text-[#FF1538] mb-5">
          <Flame className="h-10 w-10" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
          No Shorts uploaded yet
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Upload a vertical 9:16 video clip to launch the Shorts feed.
        </p>
        <div className="mt-6 flex items-center gap-3">
          <Link
            href="/upload/shorts"
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] hover:opacity-90 text-white px-6 py-2.5 text-sm font-semibold transition-opacity shadow-xs"
          >
            <Upload className="h-4 w-4" />
            <span>Upload a Short</span>
          </Link>
          <Link
            href="/"
            className="rounded-full border border-zinc-300 dark:border-zinc-700 px-5 py-2.5 text-sm font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            Back Home
          </Link>
        </div>
      </div>
    );
  }

  const activeLikes = activeShort
    ? likeMap[activeShort._id] || {
        liked: Boolean(activeShort.isLiked),
        count: activeShort.likesCount || 0,
      }
    : { liked: false, count: 0 };

  const activeOwnerId = activeShort?.owner?._id || "";
  const isOwnShort =
    Boolean(user && activeOwnerId) &&
    (user?._id === activeOwnerId || (user as { id?: string })?.id === activeOwnerId);
  const activeSub = activeOwnerId ? subMap[activeOwnerId] : undefined;

  return (
    <div
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`relative flex h-[calc(100vh-3.5rem)] w-full items-center justify-center bg-transparent overflow-hidden px-2 py-3 sm:px-6 ${
        showComments ? "" : "touch-none overscroll-y-contain"
      }`}
    >
      <div className="flex h-full w-full max-w-6xl items-center justify-center gap-5">
        {/* ================= VERTICAL 9:16 PLAYER + ACTION RAIL ================= */}
        <div className="relative flex h-full items-center justify-center gap-3 sm:gap-5">
          {/* Player Frame */}
          <div className="relative aspect-[9/16] h-full max-h-[840px] max-w-[calc(100vw-4.5rem)] sm:max-w-[440px] overflow-hidden rounded-2xl bg-black shadow-2xl border border-zinc-800/80">
            {/* Render only active + adjacent (+/-1) videos so browser doesn't load every video simultaneously */}
            {shorts.map((shortItem, idx) => {
              if (Math.abs(idx - activeIndex) > 1) return null;
              const isCurrent = idx === activeIndex;

              return (
                <video
                  key={shortItem._id}
                  ref={(el) => {
                    if (el) videoRefs.current.set(shortItem._id, el);
                    else videoRefs.current.delete(shortItem._id);
                  }}
                  src={shortItem.videoUrl}
                  poster={shortItem.thumbnailUrl}
                  loop
                  playsInline
                  preload={isCurrent ? "auto" : "metadata"}
                  muted={isMuted}
                  onClick={isCurrent ? handleTogglePlayPause : undefined}
                  onPlay={() => {
                    if (isCurrent) setIsPaused(false);
                  }}
                  onPause={() => {
                    if (isCurrent) setIsPaused(true);
                  }}
                  className={`absolute inset-0 h-full w-full object-contain bg-black cursor-pointer transition-opacity duration-200 ${
                    isCurrent
                      ? "opacity-100 pointer-events-auto z-10"
                      : "opacity-0 pointer-events-none z-0"
                  }`}
                />
              );
            })}

            {/* Top Player Controls Overlay */}
            {activeShort && (
              <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between pointer-events-none">
                <div className="flex items-center gap-2 pointer-events-auto">
                  <button
                    type="button"
                    onClick={handleTogglePlayPause}
                    aria-label={isPaused ? "Play Short" : "Pause Short"}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs hover:bg-black/80 transition-colors cursor-pointer"
                  >
                    {isPaused ? (
                      <Play className="h-4 w-4 fill-white translate-x-0.5" />
                    ) : (
                      <Pause className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsMuted((m) => !m)}
                    aria-label={isMuted ? "Unmute Short" : "Mute Short"}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs hover:bg-black/80 transition-colors cursor-pointer"
                  >
                    {isMuted ? (
                      <VolumeX className="h-4 w-4" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </button>
                </div>

                <Link
                  href="/upload/shorts"
                  className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-xs hover:bg-[#FF1538] transition-colors"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload Short</span>
                </Link>
              </div>
            )}

            {/* Center Paused Feedback */}
            {isPaused && (
              <button
                type="button"
                onClick={handleTogglePlayPause}
                aria-label="Resume Short playback"
                className="absolute inset-0 z-15 flex items-center justify-center bg-black/20 cursor-pointer"
              >
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-xs">
                  <Play className="h-8 w-8 fill-white translate-x-0.5" />
                </span>
              </button>
            )}

            {/* Bottom Creator & Metadata Overlay */}
            {activeShort && (
              <div className="absolute inset-x-0 bottom-0 z-20 bg-linear-to-t from-black/90 via-black/50 to-transparent p-4 pt-12 text-white">
                {/* Creator Row */}
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <Link
                    href={`/channel/${activeOwnerId}`}
                    className="flex items-center gap-2.5 min-w-0 group"
                  >
                    <img
                      src={activeShort.owner?.avatar || FALLBACK_AVATAR}
                      alt={activeShort.owner?.username || "Creator"}
                      className="h-9 w-9 rounded-full object-cover border border-white/30 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate group-hover:underline">
                        @{activeShort.owner?.username || "creator"}
                      </p>
                      <p className="text-[11px] text-zinc-300">
                        {formatCompactNumber(activeShort.views || 0)} views •{" "}
                        {formatTimeAgo(activeShort.createdAt)}
                      </p>
                    </div>
                  </Link>

                  {!isOwnShort && activeOwnerId && (
                    <button
                      type="button"
                      disabled={subPending}
                      onClick={handleSubscribe}
                      className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors shrink-0 cursor-pointer ${
                        activeSub?.isSubscribed
                          ? "bg-white/20 text-white hover:bg-white/30"
                          : "bg-white text-zinc-950 hover:bg-zinc-200"
                      }`}
                    >
                      {activeSub?.isSubscribed && <Bell className="h-3.5 w-3.5" />}
                      <span>
                        {activeSub?.isSubscribed ? "Subscribed" : "Subscribe"}
                      </span>
                    </button>
                  )}
                </div>

                {/* Title & Description */}
                <h1 className="text-sm font-bold leading-snug line-clamp-2">
                  {activeShort.title}
                </h1>
                {activeShort.description && (
                  <button
                    type="button"
                    onClick={() => setShowFullDesc((v) => !v)}
                    className={`mt-1 text-left text-xs text-zinc-200/90 hover:text-white cursor-pointer ${
                      showFullDesc ? "" : "line-clamp-2"
                    }`}
                  >
                    {activeShort.description}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Right Action Bar (Like, Comment, Share, Prev/Next) */}
          {activeShort && (
            <div className="flex flex-col items-center justify-end gap-4 h-full max-h-[840px] pb-4 text-white">
              {/* Prev / Next Navigation Buttons */}
              <div className="flex flex-col gap-2 mb-auto pt-2">
                <button
                  type="button"
                  disabled={activeIndex === 0}
                  onClick={goPrev}
                  aria-label="Previous Short"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-800/90 hover:bg-zinc-700 disabled:opacity-30 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronUp className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  disabled={activeIndex >= shorts.length - 1 && !hasMore}
                  onClick={goNext}
                  aria-label="Next Short"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-800/90 hover:bg-zinc-700 disabled:opacity-30 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronDown className="h-5 w-5" />
                </button>
              </div>

              {/* Like Button */}
              <button
                type="button"
                disabled={likePending}
                onClick={handleLike}
                aria-label={activeLikes.liked ? "Unlike Short" : "Like Short"}
                className="flex flex-col items-center gap-1 group cursor-pointer"
              >
                <span
                  className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors ${
                    activeLikes.liked
                      ? "bg-gradient-to-r from-[#FF1538] to-[#A90020] text-white"
                      : "bg-[#151515] text-white group-hover:bg-white/15"
                  }`}
                >
                  <ThumbsUp
                    className={`h-5 w-5 ${activeLikes.liked ? "fill-white" : ""}`}
                  />
                </span>
                <span className="text-xs font-semibold text-zinc-200">
                  {formatCompactNumber(activeLikes.count)}
                </span>
              </button>

              {/* Comments Toggle */}
              <button
                type="button"
                onClick={() => setShowComments((c) => !c)}
                aria-label="Toggle Short comments"
                className="flex flex-col items-center gap-1 group cursor-pointer"
              >
                <span
                  className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors ${
                    showComments
                      ? "bg-white text-zinc-950"
                      : "bg-zinc-800/90 text-white group-hover:bg-zinc-700"
                  }`}
                >
                  <MessageSquare className="h-5 w-5" />
                </span>
                <span className="text-xs font-semibold text-zinc-200">
                  {formatCompactNumber(activeShort.commentsCount || 0)}
                </span>
              </button>

              {/* Share Button */}
              <button
                type="button"
                onClick={handleShare}
                aria-label="Copy Short link"
                className="flex flex-col items-center gap-1 group cursor-pointer"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-zinc-800/90 text-white group-hover:bg-zinc-700 transition-colors">
                  {copiedId === activeShort._id ? (
                    <Check className="h-5 w-5 text-emerald-400" />
                  ) : (
                    <Share2 className="h-5 w-5" />
                  )}
                </span>
                <span className="text-xs font-semibold text-zinc-200">
                  {copiedId === activeShort._id ? "Copied" : "Share"}
                </span>
              </button>

              <span className="text-[11px] font-medium text-zinc-400 pt-1">
                {activeIndex + 1} / {shorts.length}
              </span>
            </div>
          )}
        </div>

        {/* ================= COMMENTS DRAWER (DESKTOP SIDE / MOBILE SHEET) ================= */}
        {showComments && activeShort && (
          <aside className="fixed inset-x-0 bottom-0 z-40 h-[72vh] rounded-t-3xl border-t border-white/[0.08] bg-[#121212] shadow-2xl lg:static lg:h-full lg:max-h-[840px] lg:w-[400px] lg:rounded-2xl lg:border flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5 shrink-0">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-[#FF1538]" />
                <h2 className="text-sm font-bold text-white">
                  Comments
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowComments(false)}
                aria-label="Close comments panel"
                className="rounded-full p-1.5 text-[#A1A1AA] hover:bg-white/[0.08] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <CommentsSection
                videoId={activeShort._id}
                redirectPath={`/shorts?v=${activeShort._id}`}
                onCountChange={(nextCount) => {
                  const sid = activeShort._id;
                  setShorts((prev) =>
                    prev.map((s) =>
                      s._id === sid ? { ...s, commentsCount: nextCount } : s
                    )
                  );
                }}
              />
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

export default function ShortsPage() {
  return (
    <Suspense fallback={<ShortsSkeleton />}>
      <ShortsFeedWorkspace />
    </Suspense>
  );
}
