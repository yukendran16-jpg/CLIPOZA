"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  Film,
  ArrowLeft,
  Upload,
  Eye,
  ThumbsUp,
  Users,
  Video as VideoIcon,
  ExternalLink,
  AlertCircle,
  RefreshCw,
  LogIn,
  Clock,
  TrendingUp,
  UserPlus,
  MessageSquare
} from "lucide-react";
import StudioShell from "@/components/StudioShell";
import { useAuth } from "@/context/AuthContext";
import {
  ApiError,
  getStudioDashboard,
  StudioDashboardResponse
} from "@/lib/api";
import {
  formatCompactNumber,
  formatDuration,
  formatTimeAgo,
  formatViews
} from "@/lib/formatters";

function StudioSkeleton() {
  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] bg-zinc-50 dark:bg-zinc-950 animate-pulse">
      {/* Sidebar Skeleton */}
      <aside className="hidden lg:flex w-64 flex-col border-r border-white/[0.08] bg-[#1C1F29] p-5 gap-6 shrink-0">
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

      {/* Main Content Skeleton */}
      <div className="flex-1 p-5 sm:p-8 max-w-7xl mx-auto w-full space-y-6">
        <div className="flex items-center justify-between">
          <div className="h-8 w-52 rounded-lg bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-10 w-36 rounded-full bg-zinc-200 dark:bg-zinc-800" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5" />
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-96 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800" />
          <div className="h-96 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800" />
        </div>
      </div>
    </div>
  );
}

function CreatorStudioContent() {
  const {
    user,
    token,
    isAuthenticated,
    loading: authLoading,
    sessionNotice
  } = useAuth();

  const [dashboard, setDashboard] = useState<StudioDashboardResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDashboard = useCallback(async () => {
    if (authLoading || !isAuthenticated || !token) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await getStudioDashboard(token);
      if (res.success) {
        setDashboard(res);
      } else {
        setError(res.message || "Unable to load Creator Studio data.");
      }
    } catch (err: any) {
      if (err instanceof ApiError && err.isAuthError) {
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load Creator Studio dashboard. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [authLoading, isAuthenticated, token]);

  useEffect(() => {
    if (!authLoading) {
      if (isAuthenticated && token) {
        fetchDashboard();
      } else {
        setDashboard(null);
        setLoading(false);
      }
    }
  }, [authLoading, isAuthenticated, token, fetchDashboard]);

  // 1. Loading Skeleton
  if (authLoading || (loading && isAuthenticated)) {
    return <StudioSkeleton />;
  }

  // 2. Guest / Sign-In Required State
  if (!isAuthenticated) {
    return (
      <div className="mx-auto my-20 flex max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 mb-5 shadow-xs">
          <LayoutDashboard className="h-10 w-10" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
          Creator Studio
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          {sessionNotice
            ? sessionNotice
            : "Sign in to manage your channel, review video performance, and track real-time channel metrics."}
        </p>
        <div className="mt-6 flex items-center gap-3">
          <Link
            href="/login?redirect=/studio"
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

  // 3. Error State with Retry
  if (error || !dashboard) {
    return (
      <div className="mx-auto my-20 flex max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400 mb-4">
          <AlertCircle className="h-8 w-8" />
        </div>
        <h2 className="text-xl font-bold text-zinc-900 dark:text-white">
          Creator Studio Unavailable
        </h2>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          {error || "An error occurred while loading your Creator Studio dashboard."}
        </p>
        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={fetchDashboard}
            className="inline-flex items-center gap-2 rounded-full bg-red-600 hover:bg-red-700 text-white px-5 py-2.5 text-sm font-semibold transition-colors cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Try Again</span>
          </button>
          <Link
            href="/"
            className="rounded-full border border-zinc-300 dark:border-zinc-700 px-5 py-2.5 text-sm font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            Return to CLIPOZA
          </Link>
        </div>
      </div>
    );
  }

  const { channel, stats, latestVideo, recentVideos, recentActivity } = dashboard;
  const fallbackAvatar =
    "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80";
  const fallbackThumbnail =
    "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=640&q=80";

  const statCards = [
    {
      label: "Total Uploaded Videos",
      value: formatCompactNumber(stats.totalVideos),
      subtext:
        stats.totalVideos === 1
          ? "1 published video"
          : `${stats.totalVideos.toLocaleString()} published videos`,
      icon: VideoIcon,
      accent: "text-red-600 bg-red-50 dark:bg-red-950/40 dark:text-red-400"
    },
    {
      label: "Total Channel Views",
      value: formatCompactNumber(stats.totalViews),
      subtext: `${stats.totalViews.toLocaleString()} lifetime views`,
      icon: Eye,
      accent: "text-blue-600 bg-blue-50 dark:bg-blue-950/40 dark:text-blue-400"
    },
    {
      label: "Total Likes Received",
      value: formatCompactNumber(stats.totalLikes),
      subtext: `${stats.totalLikes.toLocaleString()} likes across videos`,
      icon: ThumbsUp,
      accent: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-400"
    },
    {
      label: "Current Subscribers",
      value: formatCompactNumber(stats.subscribersCount),
      subtext:
        stats.subscribersCount === 1
          ? "1 channel subscriber"
          : `${stats.subscribersCount.toLocaleString()} channel subscribers`,
      icon: Users,
      accent: "text-amber-600 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-400"
    }
  ];

  return (
    <StudioShell
      activeNav="dashboard"
      channel={{
        _id: channel._id,
        username: channel.username,
        avatar: channel.avatar || user?.avatar,
      }}
    >
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
                Channel dashboard
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                Real-time overview for @{channel.username}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/studio/content"
                className="inline-flex items-center gap-2 rounded-full border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 text-xs sm:text-sm font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <Film className="h-4 w-4" />
                <span>Manage Content</span>
              </Link>
              <Link
                href={`/channel/${channel._id}`}
                className="inline-flex items-center gap-2 rounded-full border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 text-xs sm:text-sm font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <ExternalLink className="h-4 w-4" />
                <span>View Channel</span>
              </Link>
              <Link
                href="/upload"
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] hover:opacity-90 text-white px-5 py-2 text-xs sm:text-sm font-semibold transition-opacity shadow-xs"
              >
                <Upload className="h-4 w-4" />
                <span>Upload Video</span>
              </Link>
            </div>
          </div>

          {/* ================= 1. KPI STAT CARDS ================= */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {statCards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="rounded-2xl border border-white/[0.08] bg-[#1C1F29] p-5 shadow-2xs transition-colors hover:border-[#8B5CF6]/40"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      {card.label}
                    </span>
                    <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.accent}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-3 text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
                    {card.value}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    {card.subtext}
                  </p>
                </div>
              );
            })}
          </div>

          {/* ================= 2. MAIN STUDIO GRID ================= */}
          {stats.totalVideos === 0 ? (
            /* Empty Creator State (0 uploaded videos) */
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 flex flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-10 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 mb-4">
                  <Upload className="h-8 w-8" />
                </div>
                <h2 className="text-xl font-bold text-zinc-900 dark:text-white">
                  Upload a video to get started
                </h2>
                <p className="mt-2 max-w-md text-sm text-zinc-600 dark:text-zinc-400">
                  Start sharing your story and building your audience. Your uploaded videos, view performance, and likes will appear here.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <Link
                    href="/upload"
                    className="inline-flex items-center gap-2 rounded-full bg-red-600 hover:bg-red-700 text-white px-6 py-2.5 text-sm font-semibold transition-colors shadow-xs"
                  >
                    <Upload className="h-4 w-4" />
                    <span>Upload videos</span>
                  </Link>
                  <Link
                    href={`/channel/${channel._id}`}
                    className="rounded-full border border-zinc-300 dark:border-zinc-700 px-5 py-2.5 text-sm font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                  >
                    Customize channel
                  </Link>
                </div>
              </div>

              {/* Channel Activity Column even when 0 videos */}
              <ChannelActivityPanel
                recentActivity={recentActivity}
                totalComments={stats.totalComments}
                fallbackAvatar={fallbackAvatar}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              {/* Left 2 Columns: Latest Video Performance + Recent Videos Table */}
              <div className="lg:col-span-2 space-y-6">
                {/* Latest Video Performance Card */}
                {latestVideo && (
                  <section className="rounded-2xl border border-white/[0.08] bg-[#1C1F29] p-5 shadow-2xs">
                    <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3 mb-4">
                      <div className="flex items-center gap-2">
                        <TrendingUp className="h-4 w-4 text-red-600" />
                        <h2 className="text-base font-bold text-zinc-900 dark:text-white">
                          Latest video performance
                        </h2>
                      </div>
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        Published {formatTimeAgo(latestVideo.createdAt)}
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-5">
                      <Link
                        href={
                          latestVideo.videoType === "short"
                            ? `/shorts?v=${latestVideo._id}`
                            : `/watch/${latestVideo._id}`
                        }
                        className="group relative aspect-video w-full sm:w-56 shrink-0 overflow-hidden rounded-xl bg-zinc-900"
                      >
                        <img
                          src={latestVideo.thumbnailUrl || fallbackThumbnail}
                          alt={latestVideo.title}
                          className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                        {latestVideo.duration > 0 && (
                          <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/85 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                            {formatDuration(latestVideo.duration)}
                          </span>
                        )}
                      </Link>

                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <span className="rounded-md bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                              {latestVideo.category || "All"}
                            </span>
                          </div>
                          <Link
                            href={
                              latestVideo.videoType === "short"
                                ? `/shorts?v=${latestVideo._id}`
                                : `/watch/${latestVideo._id}`
                            }
                          >
                            <h3 className="text-base font-bold text-zinc-900 dark:text-white hover:text-red-600 dark:hover:text-red-400 transition-colors line-clamp-2">
                              {latestVideo.title}
                            </h3>
                          </Link>
                        </div>

                        <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 p-3">
                          <div>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">
                              Views
                            </p>
                            <p className="text-sm sm:text-base font-bold text-zinc-900 dark:text-white">
                              {formatCompactNumber(latestVideo.views)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">
                              Likes
                            </p>
                            <p className="text-sm sm:text-base font-bold text-zinc-900 dark:text-white">
                              {formatCompactNumber(latestVideo.likesCount)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">
                              Comments
                            </p>
                            <p className="text-sm sm:text-base font-bold text-zinc-900 dark:text-white">
                              {formatCompactNumber(latestVideo.commentsCount)}
                            </p>
                          </div>
                        </div>

                        <div className="mt-3 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                          <span>
                            Share of channel views: <strong className="text-zinc-800 dark:text-zinc-200">{latestVideo.channelViewsSharePercent}%</strong>
                          </span>
                          <Link
                            href={
                              latestVideo.videoType === "short"
                                ? `/shorts?v=${latestVideo._id}`
                                : `/watch/${latestVideo._id}`
                            }
                            className="font-semibold text-red-600 dark:text-red-400 hover:underline inline-flex items-center gap-1"
                          >
                            <span>
                              {latestVideo.videoType === "short" ? "Watch Short" : "Watch video"}
                            </span>
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  </section>
                )}

                {/* Recent Uploaded Videos Table */}
                <section className="rounded-2xl border border-white/[0.08] bg-[#1C1F29] shadow-2xs overflow-hidden">
                  <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
                    <div>
                      <h2 className="text-base font-bold text-zinc-900 dark:text-white">
                        Recent uploaded videos
                      </h2>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Latest {recentVideos.length} of {stats.totalVideos} uploads
                      </p>
                    </div>
                    <Link
                      href="/studio/content"
                      className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      Manage all videos
                    </Link>
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-zinc-100 dark:border-zinc-800 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-900">
                          <th className="py-3 px-5">Video</th>
                          <th className="py-3 px-3">Date</th>
                          <th className="py-3 px-3 text-right">Views</th>
                          <th className="py-3 px-3 text-right">Likes</th>
                          <th className="py-3 px-5 text-right">Comments</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-sm">
                        {recentVideos.map((vid) => (
                          <tr
                            key={vid._id}
                            className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                          >
                            <td className="py-3.5 px-5">
                              <Link
                                href={
                                  vid.videoType === "short"
                                    ? `/shorts?v=${vid._id}`
                                    : `/watch/${vid._id}`
                                }
                                className="flex items-center gap-3 group"
                              >
                                <div className="relative aspect-video w-24 shrink-0 overflow-hidden rounded-lg bg-zinc-900">
                                  <img
                                    src={vid.thumbnailUrl || fallbackThumbnail}
                                    alt={vid.title}
                                    className="h-full w-full object-cover"
                                  />
                                  {vid.duration > 0 && (
                                    <span className="absolute bottom-1 right-1 rounded bg-black/85 px-1 py-0.5 text-[10px] font-semibold text-white">
                                      {formatDuration(vid.duration)}
                                    </span>
                                  )}
                                </div>
                                <div className="min-w-0 max-w-xs">
                                  <p className="font-semibold text-zinc-900 dark:text-zinc-100 truncate group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors">
                                    {vid.title}
                                  </p>
                                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                    {vid.category || "All"}
                                  </p>
                                </div>
                              </Link>
                            </td>
                            <td className="py-3.5 px-3 text-xs text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                              {new Date(vid.createdAt).toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                                year: "numeric"
                              })}
                            </td>
                            <td className="py-3.5 px-3 text-right font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                              {vid.views.toLocaleString()}
                            </td>
                            <td className="py-3.5 px-3 text-right font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                              {vid.likesCount.toLocaleString()}
                            </td>
                            <td className="py-3.5 px-5 text-right font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                              {vid.commentsCount.toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Video List */}
                  <div className="sm:hidden divide-y divide-zinc-100 dark:divide-zinc-800">
                    {recentVideos.map((vid) => (
                      <Link
                        key={vid._id}
                        href={
                          vid.videoType === "short"
                            ? `/shorts?v=${vid._id}`
                            : `/watch/${vid._id}`
                        }
                        className="flex items-start gap-3 p-4 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                      >
                        <div className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-lg bg-zinc-900">
                          <img
                            src={vid.thumbnailUrl || fallbackThumbnail}
                            alt={vid.title}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-zinc-900 dark:text-white line-clamp-2">
                            {vid.title}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                            <span>{formatViews(vid.views)}</span>
                            <span>•</span>
                            <span>{vid.likesCount} likes</span>
                            <span>•</span>
                            <span>{vid.commentsCount} comments</span>
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>
              </div>

              {/* Right Column: Recent Channel Activity + Quick Profile Summary */}
              <div className="space-y-6">
                <ChannelActivityPanel
                  recentActivity={recentActivity}
                  totalComments={stats.totalComments}
                  fallbackAvatar={fallbackAvatar}
                />

                {/* Channel Summary Card */}
                <section className="rounded-2xl border border-white/[0.08] bg-[#1C1F29] p-5 shadow-2xs">
                  <h2 className="text-sm font-bold text-zinc-900 dark:text-white mb-2">
                    About your channel
                  </h2>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed line-clamp-3">
                    {channel.channelDescription && channel.channelDescription.trim()
                      ? channel.channelDescription
                      : "No channel description set yet. Customize your channel profile to introduce viewers to your content."}
                  </p>
                  <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs">
                    <span className="text-zinc-500 dark:text-zinc-400 inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        Joined{" "}
                        {channel.createdAt
                          ? new Date(channel.createdAt).toLocaleDateString("en-US", {
                              month: "short",
                              year: "numeric"
                            })
                          : "Recently"}
                      </span>
                    </span>
                    <Link
                      href={`/channel/${channel._id}`}
                      className="font-semibold text-red-600 dark:text-red-400 hover:underline"
                    >
                      Customize channel
                    </Link>
                  </div>
                </section>
              </div>
            </div>
          )}
    </StudioShell>
  );
}

function ChannelActivityPanel({
  recentActivity,
  totalComments,
  fallbackAvatar
}: {
  recentActivity: StudioDashboardResponse["recentActivity"];
  totalComments: number;
  fallbackAvatar: string;
}) {
  return (
    <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-2xs">
      <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3 mb-4">
        <h2 className="text-base font-bold text-zinc-900 dark:text-white">
          Recent channel activity
        </h2>
        <span className="rounded-full bg-zinc-100 dark:bg-zinc-800 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
          {totalComments} {totalComments === 1 ? "comment" : "comments"}
        </span>
      </div>

      {recentActivity.length === 0 ? (
        <div className="py-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-400 mb-3">
            <MessageSquare className="h-6 w-6" />
          </div>
          <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            No recent activity yet
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            New subscribers and comments on your videos will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {recentActivity.map((item) => (
            <div
              key={item.id}
              className="flex items-start gap-3 pb-3 border-b last:border-b-0 last:pb-0 border-zinc-100 dark:border-zinc-800"
            >
              <Link href={`/channel/${item.actor._id}`} className="shrink-0">
                <img
                  src={item.actor.avatar || fallbackAvatar}
                  alt={item.actor.username}
                  className="h-8 w-8 rounded-full object-cover border border-zinc-200 dark:border-zinc-700"
                />
              </Link>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <Link
                    href={`/channel/${item.actor._id}`}
                    className="text-xs font-bold text-zinc-900 dark:text-zinc-100 hover:underline truncate"
                  >
                    @{item.actor.username}
                  </Link>
                  <span className="text-[10px] text-zinc-400 shrink-0">
                    {formatTimeAgo(item.createdAt)}
                  </span>
                </div>

                {item.type === "COMMENT" && item.video ? (
                  <>
                    <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-300 line-clamp-2">
                      &ldquo;{item.text}&rdquo;
                    </p>
                    <Link
                      href={
                        item.video.videoType === "short"
                          ? `/shorts?v=${item.video._id}`
                          : `/watch/${item.video._id}`
                      }
                      className="mt-1 inline-block text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline truncate max-w-full"
                    >
                      on {item.video.title}
                    </Link>
                  </>
                ) : (
                  <p className="mt-0.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium inline-flex items-center gap-1">
                    <UserPlus className="h-3 w-3" />
                    <span>Subscribed to your channel</span>
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default function StudioPage() {
  return (
    <Suspense fallback={<StudioSkeleton />}>
      <CreatorStudioContent />
    </Suspense>
  );
}
