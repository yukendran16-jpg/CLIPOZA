"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  BarChart3,
  Eye,
  ThumbsUp,
  MessageSquare,
  Users,
  Video as VideoIcon,
  Calendar,
  AlertCircle,
  RefreshCw,
  LogIn,
  ArrowLeft,
  Upload,
  Info,
  Trophy,
  Clock,
  ExternalLink,
  X,
} from "lucide-react";
import StudioShell from "@/components/StudioShell";
import StudioAnalyticsChart, {
  ChartMetricMode,
} from "@/components/StudioAnalyticsChart";
import { useAuth } from "@/context/AuthContext";
import {
  ApiError,
  getStudioAnalytics,
  StudioAnalyticsRange,
  StudioAnalyticsResponse,
} from "@/lib/api";
import { formatCompactNumber, formatDuration } from "@/lib/formatters";

const DATE_RANGES: { key: StudioAnalyticsRange; label: string }[] = [
  { key: "7d", label: "Last 7 days" },
  { key: "28d", label: "Last 28 days" },
  { key: "90d", label: "Last 90 days" },
  { key: "all", label: "All time" },
];

const FALLBACK_THUMBNAIL =
  "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=640&q=80";

function AnalyticsSkeleton() {
  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] bg-zinc-50 dark:bg-zinc-950 animate-pulse">
      <aside className="hidden lg:flex w-64 flex-col border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 gap-6 shrink-0">
        <div className="flex flex-col items-center gap-3 pt-2">
          <div className="h-24 w-24 rounded-full bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-4 w-32 rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-3 w-24 rounded bg-zinc-200 dark:bg-zinc-800" />
        </div>
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-10 w-full rounded-xl bg-zinc-200 dark:bg-zinc-800" />
          ))}
        </div>
      </aside>
      <div className="flex-1 p-5 sm:p-8 max-w-6xl mx-auto w-full space-y-6">
        <div className="flex items-center justify-between">
          <div className="h-8 w-52 rounded-lg bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-10 w-56 rounded-full bg-zinc-200 dark:bg-zinc-800" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
            />
          ))}
        </div>
        <div className="h-80 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800" />
        <div className="h-72 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800" />
      </div>
    </div>
  );
}

function StudioAnalyticsWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialVideoId = searchParams.get("videoId");

  const { user, token, isAuthenticated, loading: authLoading, sessionNotice } =
    useAuth();

  const [range, setRange] = useState<StudioAnalyticsRange>("28d");
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(
    initialVideoId
  );
  const [chartMode, setChartMode] = useState<ChartMetricMode>("views");
  const [showWatchEvents, setShowWatchEvents] = useState<boolean>(true);

  const [analytics, setAnalytics] = useState<StudioAnalyticsResponse | null>(
    null
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const paramVideoId = searchParams.get("videoId");
    setSelectedVideoId(paramVideoId || null);
  }, [searchParams]);

  const fetchAnalytics = useCallback(async () => {
    if (authLoading || !isAuthenticated || !token) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await getStudioAnalytics(token, {
        range,
        videoId: selectedVideoId,
      });

      if (res.success) {
        setAnalytics(res);
      } else {
        setError(res.message || "Unable to load Creator Studio analytics.");
      }
    } catch (err: unknown) {
      if (err instanceof ApiError && err.isAuthError) {
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load analytics data. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [authLoading, isAuthenticated, token, range, selectedVideoId]);

  useEffect(() => {
    if (!authLoading) {
      if (isAuthenticated && token) {
        fetchAnalytics();
      } else {
        setAnalytics(null);
        setLoading(false);
      }
    }
  }, [authLoading, isAuthenticated, token, fetchAnalytics]);

  const handleSelectVideo = (videoId: string | null) => {
    setSelectedVideoId(videoId);
    if (videoId) {
      router.replace(`/studio/analytics?videoId=${encodeURIComponent(videoId)}`, {
        scroll: false,
      });
    } else {
      router.replace("/studio/analytics", { scroll: false });
    }
  };

  // 1. Auth Loading Skeleton
  if (authLoading || (loading && !analytics && isAuthenticated)) {
    return <AnalyticsSkeleton />;
  }

  // 2. Guest Guard
  if (!isAuthenticated || !user) {
    return (
      <div className="mx-auto my-20 flex max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 mb-5 shadow-xs">
          <BarChart3 className="h-10 w-10" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
          Channel Analytics
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          {sessionNotice
            ? sessionNotice
            : "Sign in to view real-time views, engagement metrics, and per-video analytics."}
        </p>
        <div className="mt-6 flex items-center gap-3">
          <Link
            href="/login?redirect=/studio/analytics"
            className="inline-flex items-center gap-2 rounded-full bg-red-600 hover:bg-red-700 text-white px-6 py-2.5 text-sm font-semibold transition-colors shadow-sm"
          >
            <LogIn className="h-4 w-4" />
            <span>Sign In</span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-zinc-300 dark:border-zinc-700 px-5 py-2.5 text-sm font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to CLIPOZA</span>
          </Link>
        </div>
      </div>
    );
  }

  // 3. Error State
  if (error && !analytics) {
    return (
      <StudioShell
        activeNav="analytics"
        channel={{
          _id: user._id || "",
          username: user.username,
          avatar: user.avatar,
        }}
      >
        <div className="rounded-2xl border border-red-200 dark:border-red-900/40 bg-white dark:bg-zinc-900 p-10 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400 mb-4">
            <AlertCircle className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
            Analytics Unavailable
          </h2>
          <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400 max-w-md mx-auto">
            {error}
          </p>
          <div className="mt-5 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={fetchAnalytics}
              className="inline-flex items-center gap-2 rounded-full bg-red-600 hover:bg-red-700 text-white px-5 py-2 text-sm font-semibold transition-colors cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Retry</span>
            </button>
            {selectedVideoId && (
              <button
                type="button"
                onClick={() => handleSelectVideo(null)}
                className="rounded-full border border-zinc-300 dark:border-zinc-700 px-5 py-2 text-sm font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                View All Channel Videos
              </button>
            )}
          </div>
        </div>
      </StudioShell>
    );
  }

  if (!analytics) return <AnalyticsSkeleton />;

  const {
    channel,
    lifetime,
    rangeMetrics,
    timeline,
    topVideos,
    recentVideos,
    videos,
    selectedVideo,
    dataNotes,
  } = analytics;

  const activeRangeLabel =
    DATE_RANGES.find((r) => r.key === range)?.label || "Selected range";

  const kpiCards = selectedVideo
    ? [
        {
          label: "Video Lifetime Views",
          value: formatCompactNumber(selectedVideo.lifetime.views),
          subtext: `${selectedVideo.rangeMetrics.trackedViews.toLocaleString()} tracked in ${activeRangeLabel.toLowerCase()}`,
          icon: Eye,
          accent:
            "text-blue-600 bg-blue-50 dark:bg-blue-950/40 dark:text-blue-400",
        },
        {
          label: "Video Lifetime Likes",
          value: formatCompactNumber(selectedVideo.lifetime.likesCount),
          subtext: `${selectedVideo.rangeMetrics.likes.toLocaleString()} added in ${activeRangeLabel.toLowerCase()}`,
          icon: ThumbsUp,
          accent:
            "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-400",
        },
        {
          label: "Video Lifetime Comments",
          value: formatCompactNumber(selectedVideo.lifetime.commentsCount),
          subtext: `${selectedVideo.rangeMetrics.comments.toLocaleString()} posted in ${activeRangeLabel.toLowerCase()}`,
          icon: MessageSquare,
          accent:
            "text-purple-600 bg-purple-50 dark:bg-purple-950/40 dark:text-purple-400",
        },
        {
          label: "Tracked Views (Range)",
          value: formatCompactNumber(selectedVideo.rangeMetrics.trackedViews),
          subtext: `${selectedVideo.rangeMetrics.watchHistoryEvents.toLocaleString()} authenticated watch events`,
          icon: BarChart3,
          accent: "text-red-600 bg-red-50 dark:bg-red-950/40 dark:text-red-400",
        },
        {
          label: "Current Subscribers",
          value: formatCompactNumber(lifetime.currentSubscribers),
          subtext: "Channel-wide current total",
          icon: Users,
          accent:
            "text-amber-600 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-400",
        },
      ]
    : [
        {
          label: "Total Channel Views",
          value: formatCompactNumber(lifetime.totalViews),
          subtext: `${rangeMetrics.trackedViews.toLocaleString()} tracked in ${activeRangeLabel.toLowerCase()}`,
          icon: Eye,
          accent:
            "text-blue-600 bg-blue-50 dark:bg-blue-950/40 dark:text-blue-400",
        },
        {
          label: "Uploaded Videos",
          value: formatCompactNumber(lifetime.totalVideos),
          subtext: "Lifetime published total",
          icon: VideoIcon,
          accent: "text-red-600 bg-red-50 dark:bg-red-950/40 dark:text-red-400",
        },
        {
          label: "Total Likes",
          value: formatCompactNumber(lifetime.totalLikes),
          subtext: `${rangeMetrics.likes.toLocaleString()} likes in ${activeRangeLabel.toLowerCase()}`,
          icon: ThumbsUp,
          accent:
            "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-400",
        },
        {
          label: "Total Comments",
          value: formatCompactNumber(lifetime.totalComments),
          subtext: `${rangeMetrics.comments.toLocaleString()} comments in ${activeRangeLabel.toLowerCase()}`,
          icon: MessageSquare,
          accent:
            "text-purple-600 bg-purple-50 dark:bg-purple-950/40 dark:text-purple-400",
        },
        {
          label: "Current Subscribers",
          value: formatCompactNumber(lifetime.currentSubscribers),
          subtext: `${rangeMetrics.activeSubscribersJoined.toLocaleString()} active joined in range`,
          icon: Users,
          accent:
            "text-amber-600 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-400",
        },
      ];

  const hasTimelineViews = timeline.some(
    (p) => p.trackedViews > 0 || p.watchEvents > 0
  );
  const hasTimelineEngagement = timeline.some(
    (p) => p.likes > 0 || p.comments > 0
  );

  return (
    <StudioShell
      activeNav="analytics"
      channel={{
        _id: channel._id,
        username: channel.username,
        avatar: channel.avatar || user.avatar,
      }}
    >
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
            Channel analytics
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
            {selectedVideo
              ? `Inspecting performance for "${selectedVideo.title}"`
              : `Real MongoDB metrics for @${channel.username} — lifetime totals & date-filtered activity`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Scope Video Selector */}
          {videos.length > 0 && (
            <select
              aria-label="Select analytics scope"
              value={selectedVideoId || ""}
              onChange={(e) => handleSelectVideo(e.target.value || null)}
              className="max-w-xs rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs sm:text-sm font-medium text-zinc-800 dark:text-zinc-200 focus:border-red-500 focus:outline-none"
            >
              <option value="">All channel videos</option>
              {videos.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.title}
                </option>
              ))}
            </select>
          )}

          {/* Date Range Filter Buttons */}
          <div
            className="inline-flex items-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-1"
            role="group"
            aria-label="Analytics date range"
          >
            {DATE_RANGES.map((opt) => {
              const active = range === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setRange(opt.key)}
                  className={`rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? "bg-red-600 text-white shadow-2xs"
                      : "text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Refresh Error Notice (non-blocking when stale data exists) */}
      {error && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 px-4 py-3 text-xs sm:text-sm text-red-700 dark:text-red-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={fetchAnalytics}
            className="font-bold underline cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Selected Video Focus Banner */}
      {selectedVideo && (
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/60 dark:bg-blue-950/20 p-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src={selectedVideo.thumbnailUrl || FALLBACK_THUMBNAIL}
              alt={selectedVideo.title}
              className="h-16 w-28 shrink-0 rounded-lg object-cover bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                Single Video Analytics
              </p>
              <h2 className="text-sm sm:text-base font-bold text-zinc-900 dark:text-white truncate">
                {selectedVideo.title}
              </h2>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Uploaded{" "}
                {new Date(selectedVideo.createdAt).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}{" "}
                • {selectedVideo.category || "All"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={selectedVideo.videoType === "short" ? `/shorts?v=${selectedVideo._id}` : `/watch/${selectedVideo._id}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Watch</span>
            </Link>
            <button
              type="button"
              onClick={() => handleSelectVideo(null)}
              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span>Back to Channel</span>
            </button>
          </div>
        </section>
      )}

      {/* Empty Channel State */}
      {lifetime.totalVideos === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500 mb-4">
            <BarChart3 className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
            No video analytics yet
          </h2>
          <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
            Upload your first video to start collecting real view events, watch
            activity, likes, comments, and subscriber analytics.
          </p>
          <Link
            href="/upload"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-red-600 hover:bg-red-700 text-white px-5 py-2.5 text-sm font-semibold transition-colors"
          >
            <Upload className="h-4 w-4" />
            <span>Upload Video</span>
          </Link>
        </div>
      ) : (
        <>
          {/* 1. KPI Summary Cards */}
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4 ${
              loading ? "opacity-60 transition-opacity" : ""
            }`}
          >
            {kpiCards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="rounded-2xl border border-white/[0.08] bg-[#121212] p-4 shadow-2xs flex flex-col justify-between"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                      {card.label}
                    </span>
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-xl shrink-0 ${card.accent}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                  </div>
                  <div className="mt-2.5">
                    <p className="text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
                      {card.value}
                    </p>
                    <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                      {card.subtext}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 2. Daily Views & Engagement Chart + Honest Data Notes */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <section className="lg:col-span-2 rounded-2xl border border-white/[0.08] bg-[#121212] p-5 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
                <div>
                  <h2 className="text-base font-bold text-white">
                    {chartMode === "views"
                      ? "Tracked views & watch events over time"
                      : "Likes & comments over time"}
                  </h2>
                  <p className="text-xs text-[#A1A1AA] inline-flex items-center gap-1.5 mt-0.5">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>{activeRangeLabel} (UTC daily buckets)</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-xl border border-white/10 bg-[#151515] p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setChartMode("views")}
                      className={`rounded-lg px-3 py-1 font-semibold cursor-pointer ${
                        chartMode === "views"
                          ? "bg-[#FF1538] text-white"
                          : "text-[#A1A1AA] hover:text-white"
                      }`}
                    >
                      Views
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartMode("engagement")}
                      className={`rounded-lg px-3 py-1 font-semibold cursor-pointer ${
                        chartMode === "engagement"
                          ? "bg-[#FF1538] text-white"
                          : "text-[#A1A1AA] hover:text-white"
                      }`}
                    >
                      Likes & Comments
                    </button>
                  </div>

                  {chartMode === "views" && (
                    <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={showWatchEvents}
                        onChange={(e) => setShowWatchEvents(e.target.checked)}
                        className="rounded border-zinc-300 text-sky-600 focus:ring-sky-500"
                      />
                      <span>WatchHistory series</span>
                    </label>
                  )}
                </div>
              </div>

              {/* Useful Honest Empty / Tracking Start Banner */}
              {((chartMode === "views" && !hasTimelineViews) ||
                (chartMode === "engagement" && !hasTimelineEngagement)) && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 dark:border-amber-900/40 bg-amber-50/70 dark:bg-amber-950/20 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
                  <Info className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      {chartMode === "views"
                        ? "No timestamped view or watch events recorded in this date window."
                        : "No timestamped likes or comments recorded in this date window."}
                    </p>
                    <p className="mt-0.5 opacity-90">
                      {chartMode === "views"
                        ? "Daily view tracking uses ViewEvent records created when videos are watched after tracking was enabled. Lifetime totals above are not backfilled across historical dates."
                        : "Likes and comments with creation dates inside the selected range appear here automatically."}
                    </p>
                  </div>
                </div>
              )}

              <StudioAnalyticsChart
                timeline={timeline}
                mode={chartMode}
                showWatchEvents={showWatchEvents}
              />

              {/* Historical Tracking Explanation Footer */}
              <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 p-3 text-xs text-zinc-600 dark:text-zinc-400 space-y-1">
                <p>
                  <strong className="text-zinc-800 dark:text-zinc-200">
                    Tracked Views vs. Lifetime Views:
                  </strong>{" "}
                  {dataNotes.viewTrackingNote}
                </p>
                <p>
                  <strong className="text-zinc-800 dark:text-zinc-200">
                    WatchHistory Approximation Note:
                  </strong>{" "}
                  {dataNotes.watchHistoryNote}
                </p>
              </div>
            </section>

            {/* Right Column: Date-Filtered Snapshot & Subscriber Transparency */}
            <div className="space-y-6">
              <section className="rounded-2xl border border-white/[0.08] bg-[#121212] p-5 shadow-2xs space-y-4">
                <div className="border-b border-zinc-100 dark:border-zinc-800 pb-3">
                  <h2 className="text-base font-bold text-zinc-900 dark:text-white">
                    {activeRangeLabel} breakdown
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {selectedVideo ? "Selected video scope" : "All channel videos"}
                  </p>
                </div>

                <dl className="space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <dt className="text-zinc-600 dark:text-zinc-400">
                      Tracked views (ViewEvent)
                    </dt>
                    <dd className="font-bold text-zinc-900 dark:text-white">
                      {rangeMetrics.trackedViews.toLocaleString()}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-zinc-600 dark:text-zinc-400">
                      Authenticated watch events
                    </dt>
                    <dd className="font-bold text-sky-600 dark:text-sky-400">
                      {rangeMetrics.watchHistoryEvents.toLocaleString()}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-zinc-600 dark:text-zinc-400">
                      Likes received in range
                    </dt>
                    <dd className="font-bold text-emerald-600 dark:text-emerald-400">
                      {rangeMetrics.likes.toLocaleString()}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-zinc-600 dark:text-zinc-400">
                      Comments posted in range
                    </dt>
                    <dd className="font-bold text-amber-600 dark:text-amber-400">
                      {rangeMetrics.comments.toLocaleString()}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* Subscriber Analytics Card */}
              <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-2xs space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-zinc-900 dark:text-white">
                    Subscriber analytics
                  </h2>
                  <Users className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                </div>

                <div className="flex items-baseline justify-between pt-1">
                  <div>
                    <p className="text-2xl font-extrabold text-zinc-900 dark:text-white">
                      {lifetime.currentSubscribers.toLocaleString()}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Current channel subscribers
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-base font-bold text-zinc-800 dark:text-zinc-200">
                      {rangeMetrics.activeSubscribersJoined.toLocaleString()}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Active joined in range
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3 text-xs text-zinc-600 dark:text-zinc-400">
                  <Info className="h-4 w-4 shrink-0 text-zinc-500 mt-0.5" />
                  <span>{dataNotes.subscriberHistoryNote}</span>
                </div>
              </section>
            </div>
          </div>

          {/* 3. Top Performing & Recent Videos Overview */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Top Performing Videos */}
            <section className="rounded-2xl border border-white/[0.08] bg-[#121212] shadow-2xs overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
                <div className="flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-amber-500" />
                  <h2 className="text-base font-bold text-zinc-900 dark:text-white">
                    Top performing videos
                  </h2>
                </div>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  By lifetime views
                </span>
              </div>

              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {topVideos.map((vid, idx) => (
                  <button
                    key={vid._id}
                    type="button"
                    onClick={() => handleSelectVideo(vid._id)}
                    className={`w-full flex items-center gap-3.5 px-5 py-3.5 text-left transition-colors cursor-pointer ${
                      selectedVideoId === vid._id
                        ? "bg-blue-50/70 dark:bg-blue-950/30"
                        : "hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                    }`}
                  >
                    <span className="text-xs font-bold text-zinc-400 w-4 shrink-0">
                      #{idx + 1}
                    </span>
                    <div className="relative aspect-video w-24 shrink-0 overflow-hidden rounded-lg bg-zinc-900">
                      <img
                        src={vid.thumbnailUrl || FALLBACK_THUMBNAIL}
                        alt={vid.title}
                        className="h-full w-full object-cover"
                      />
                      {vid.duration > 0 && (
                        <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 py-0.5 text-[9px] font-semibold text-white">
                          {formatDuration(vid.duration)}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {vid.title}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                        {vid.views.toLocaleString()} lifetime views •{" "}
                        {vid.likesCount.toLocaleString()} likes •{" "}
                        {vid.commentsCount.toLocaleString()} comments
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* Recent Videos Performance */}
            <section className="rounded-2xl border border-white/[0.08] bg-[#121212] shadow-2xs overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-blue-500" />
                  <h2 className="text-base font-bold text-zinc-900 dark:text-white">
                    Recent video performance
                  </h2>
                </div>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  Newest uploads
                </span>
              </div>

              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {recentVideos.map((vid) => (
                  <button
                    key={vid._id}
                    type="button"
                    onClick={() => handleSelectVideo(vid._id)}
                    className={`w-full flex items-center gap-3.5 px-5 py-3.5 text-left transition-colors cursor-pointer ${
                      selectedVideoId === vid._id
                        ? "bg-blue-50/70 dark:bg-blue-950/30"
                        : "hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                    }`}
                  >
                    <div className="relative aspect-video w-24 shrink-0 overflow-hidden rounded-lg bg-zinc-900">
                      <img
                        src={vid.thumbnailUrl || FALLBACK_THUMBNAIL}
                        alt={vid.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {vid.title}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                        Uploaded{" "}
                        {new Date(vid.createdAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}{" "}
                        • {vid.views.toLocaleString()} views •{" "}
                        {vid.rangeTrackedViews.toLocaleString()} tracked in range
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* 4. Individual Video Performance Selector Table */}
          <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xs overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
              <div>
                <h2 className="text-base font-bold text-zinc-900 dark:text-white">
                  Individual video analytics
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Select any video below to inspect its lifetime totals and{" "}
                  {activeRangeLabel.toLowerCase()} timeline
                </p>
              </div>
              {selectedVideoId && (
                <button
                  type="button"
                  onClick={() => handleSelectVideo(null)}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline self-start sm:self-auto cursor-pointer"
                >
                  Clear video filter
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-100 dark:border-zinc-800 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-900">
                    <th className="py-3 px-5">Video</th>
                    <th className="py-3 px-3">Upload date</th>
                    <th className="py-3 px-3 text-right">Total views</th>
                    <th className="py-3 px-3 text-right">Tracked ({range})</th>
                    <th className="py-3 px-3 text-right">Likes</th>
                    <th className="py-3 px-3 text-right">Comments</th>
                    <th className="py-3 px-5 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-sm">
                  {videos.map((vid) => {
                    const isSelected = selectedVideoId === vid._id;
                    return (
                      <tr
                        key={vid._id}
                        className={
                          isSelected
                            ? "bg-blue-50/60 dark:bg-blue-950/20"
                            : "hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                        }
                      >
                        <td className="py-3 px-5">
                          <div className="flex items-center gap-3 min-w-[230px] max-w-md">
                            <img
                              src={vid.thumbnailUrl || FALLBACK_THUMBNAIL}
                              alt={vid.title}
                              className="h-12 w-20 shrink-0 rounded-md object-cover bg-zinc-900"
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                {vid.title}
                              </p>
                              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                {vid.videoType === "short" ? "Short • " : ""}
                                {vid.category || "All"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                          {new Date(vid.createdAt).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                          {vid.views.toLocaleString()}
                        </td>
                        <td className="py-3 px-3 text-right font-medium text-red-600 dark:text-red-400 whitespace-nowrap">
                          {vid.rangeTrackedViews.toLocaleString()}
                        </td>
                        <td className="py-3 px-3 text-right font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                          {vid.likesCount.toLocaleString()}
                        </td>
                        <td className="py-3 px-3 text-right font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                          {vid.commentsCount.toLocaleString()}
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              handleSelectVideo(isSelected ? null : vid._id)
                            }
                            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                              isSelected
                                ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                                : "border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                            }`}
                          >
                            {isSelected ? "Selected" : "View analytics"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </StudioShell>
  );
}

export default function StudioAnalyticsPage() {
  return (
    <Suspense fallback={<AnalyticsSkeleton />}>
      <StudioAnalyticsWorkspace />
    </Suspense>
  );
}

