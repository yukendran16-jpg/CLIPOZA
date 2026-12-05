"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  MessageSquare,
  Search,
  Reply,
  Trash2,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  LogIn,
  ArrowLeft,
  X,
  Send,
  Loader2,
  Filter,
  ChevronLeft,
  ChevronRight,
  CornerDownRight,
} from "lucide-react";
import StudioShell from "@/components/StudioShell";
import { useAuth } from "@/context/AuthContext";
import {
  ApiError,
  deleteStudioComment,
  getStudioComments,
  replyToStudioComment,
  StudioCommentDateRange,
  StudioCommentItem,
  StudioCommentSort,
  StudioCommentTypeFilter,
  StudioCommentVideoOption,
} from "@/lib/api";
import { formatTimeAgo } from "@/lib/formatters";

const FALLBACK_AVATAR =
  "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80";

const FALLBACK_THUMBNAIL =
  "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=640&q=80";

function CommentsSkeleton() {
  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] bg-zinc-50 dark:bg-zinc-950 animate-pulse">
      <aside className="hidden lg:flex w-64 flex-col border-r border-white/[0.08] bg-[#121212] p-5 gap-6 shrink-0">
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
        <div className="h-8 w-56 rounded-lg bg-zinc-200 dark:bg-zinc-800" />
        <div className="h-16 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800" />
        <div className="h-96 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800" />
      </div>
    </div>
  );
}

function StudioCommentsWorkspace() {
  const { user, token, isAuthenticated, loading: authLoading, sessionNotice } =
    useAuth();

  const [comments, setComments] = useState<StudioCommentItem[]>([]);
  const [videos, setVideos] = useState<StudioCommentVideoOption[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Filters
  const [searchInput, setSearchInput] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");
  const [videoFilter, setVideoFilter] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<StudioCommentTypeFilter>("all");
  const [dateRange, setDateRange] = useState<StudioCommentDateRange>("all");
  const [sortOrder, setSortOrder] = useState<StudioCommentSort>("newest");

  // Inline Reply Editor State
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState<string>("");
  const [replyError, setReplyError] = useState<string | null>(null);
  const [submittingReply, setSubmittingReply] = useState<boolean>(false);

  // Delete Confirmation Modal State
  const [deletingComment, setDeletingComment] =
    useState<StudioCommentItem | null>(null);
  const [deleting, setDeleting] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchComments = useCallback(async () => {
    if (authLoading || !isAuthenticated || !token) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await getStudioComments(token, {
        search: debouncedSearch || undefined,
        videoId: videoFilter || undefined,
        type: typeFilter,
        range: dateRange,
        sort: sortOrder,
        page,
        limit: 12,
      });

      if (res.success) {
        const nextComments = res.comments || [];
        if (nextComments.length === 0 && page > 1) {
          setPage((p) => Math.max(1, p - 1));
          return;
        }
        setComments(nextComments);
        setVideos(res.videos || []);
        setTotalCount(res.totalCount ?? res.count ?? 0);
        setTotalPages(res.totalPages || 1);
      } else {
        setError(res.message || "Failed to load channel comments.");
      }
    } catch (err: unknown) {
      if (err instanceof ApiError && err.isAuthError) {
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load channel comments right now."
      );
    } finally {
      setLoading(false);
    }
  }, [
    authLoading,
    isAuthenticated,
    token,
    debouncedSearch,
    videoFilter,
    typeFilter,
    dateRange,
    sortOrder,
    page,
  ]);

  useEffect(() => {
    if (!authLoading) {
      if (isAuthenticated && token) {
        fetchComments();
      } else {
        setComments([]);
        setLoading(false);
      }
    }
  }, [authLoading, isAuthenticated, token, fetchComments]);

  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    Boolean(videoFilter) ||
    typeFilter !== "all" ||
    dateRange !== "all" ||
    sortOrder !== "newest";

  const resetFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setVideoFilter("");
    setTypeFilter("all");
    setDateRange("all");
    setSortOrder("newest");
    setPage(1);
  };

  // Inline Reply Handlers
  const openInlineReply = (commentId: string) => {
    if (replyingToId === commentId) {
      setReplyingToId(null);
      setReplyText("");
      setReplyError(null);
    } else {
      setReplyingToId(commentId);
      setReplyText("");
      setReplyError(null);
    }
  };

  const handleSubmitReply = async (e: React.FormEvent, targetId: string) => {
    e.preventDefault();
    if (!token) return;

    const trimmed = replyText.trim();
    if (!trimmed) {
      setReplyError("Please enter a reply before submitting.");
      return;
    }

    setSubmittingReply(true);
    setReplyError(null);

    try {
      const res = await replyToStudioComment(targetId, trimmed, token);
      if (res.success && res.reply) {
        setFeedback({
          type: "success",
          message: "Reply posted successfully.",
        });
        setReplyingToId(null);
        setReplyText("");
        setSubmittingReply(false);
        await fetchComments();
      } else {
        setReplyError(res.message || "Failed to post reply.");
        setSubmittingReply(false);
      }
    } catch (err: unknown) {
      if (err instanceof ApiError && err.isAuthError) {
        setSubmittingReply(false);
        return;
      }
      setReplyError(
        err instanceof Error ? err.message : "Unable to post reply right now."
      );
      setSubmittingReply(false);
    }
  };

  // Delete Handlers
  const openDeleteModal = (comment: StudioCommentItem) => {
    setDeletingComment(comment);
    setDeleteError(null);
  };

  const closeDeleteModal = () => {
    if (deleting) return;
    setDeletingComment(null);
    setDeleteError(null);
  };

  const handleConfirmDelete = async () => {
    if (!deletingComment || !token) return;

    setDeleting(true);
    setDeleteError(null);

    try {
      const res = await deleteStudioComment(deletingComment._id, token);
      if (res.success) {
        setFeedback({
          type: "success",
          message: res.message || "Comment deleted successfully.",
        });
        setDeleting(false);
        setDeletingComment(null);
        await fetchComments();
      } else {
        setDeleteError(res.message || "Failed to delete comment.");
        setDeleting(false);
      }
    } catch (err: unknown) {
      if (err instanceof ApiError && err.isAuthError) {
        setDeleting(false);
        return;
      }
      setDeleteError(
        err instanceof Error ? err.message : "Unable to delete comment right now."
      );
      setDeleting(false);
    }
  };

  // 1. Initial Auth Loading
  if (authLoading) {
    return <CommentsSkeleton />;
  }

  // 2. Guest Guard
  if (!isAuthenticated || !user) {
    return (
      <div className="mx-auto my-20 flex max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 mb-5 shadow-xs">
          <MessageSquare className="h-10 w-10" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
          Channel Comments
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          {sessionNotice
            ? sessionNotice
            : "Sign in to read, search, reply to, and moderate comments on your uploaded videos."}
        </p>
        <div className="mt-6 flex items-center gap-3">
          <Link
            href="/login?redirect=/studio/comments"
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

  return (
    <>
      <StudioShell
        activeNav="comments"
        channel={{
          _id: user._id || "",
          username: user.username,
          avatar: user.avatar,
        }}
      >
        {/* Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
              Channel comments
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
              Review conversations, reply directly, and moderate comments across your
              videos ({totalCount} {totalCount === 1 ? "comment" : "comments"})
            </p>
          </div>

          <button
            type="button"
            onClick={fetchComments}
            className="inline-flex items-center gap-2 rounded-full border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 text-xs sm:text-sm font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors self-start sm:self-auto cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Refresh</span>
          </button>
        </div>

        {/* Action Feedback Banner */}
        {feedback && (
          <div
            role="status"
            className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
              feedback.type === "success"
                ? "border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300"
                : "border-red-200 dark:border-red-900/50 bg-red-50/80 dark:bg-red-950/30 text-red-700 dark:text-red-300"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {feedback.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span className="truncate font-medium">{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss notification"
              className="rounded-lg p-1 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Search, Filter & Sort Controls */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#121212] p-4 shadow-2xs">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            {/* Search Input */}
            <div className="relative md:col-span-4">
              <Search className="h-4 w-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search comment text..."
                aria-label="Search comments"
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 pl-10 pr-9 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput("")}
                  aria-label="Clear comment search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Video Filter */}
            <div className="md:col-span-3">
              <div className="relative flex items-center">
                <Filter className="h-3.5 w-3.5 text-zinc-400 absolute left-3 pointer-events-none" />
                <select
                  aria-label="Filter by video"
                  value={videoFilter}
                  onChange={(e) => {
                    setVideoFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 pl-8 pr-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:border-red-500 focus:outline-none"
                >
                  <option value="">All videos</option>
                  {videos.map((v) => (
                    <option key={v._id} value={v._id}>
                      {v.title} ({v.commentCount})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Type Filter */}
            <div className="md:col-span-2">
              <select
                aria-label="Filter by comment type"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value as StudioCommentTypeFilter);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:border-red-500 focus:outline-none"
              >
                <option value="all">All types</option>
                <option value="top-level">Top-level only</option>
                <option value="replies">Replies only</option>
              </select>
            </div>

            {/* Date Range Filter */}
            <div className="md:col-span-2">
              <select
                aria-label="Filter by date range"
                value={dateRange}
                onChange={(e) => {
                  setDateRange(e.target.value as StudioCommentDateRange);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:border-red-500 focus:outline-none"
              >
                <option value="all">All dates</option>
                <option value="7d">Last 7 days</option>
                <option value="28d">Last 28 days</option>
                <option value="90d">Last 90 days</option>
              </select>
            </div>

            {/* Sort Order */}
            <div className="md:col-span-1">
              <select
                aria-label="Sort comments"
                value={sortOrder}
                onChange={(e) => {
                  setSortOrder(e.target.value as StudioCommentSort);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:border-red-500 focus:outline-none"
              >
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
              </select>
            </div>
          </div>

          {hasActiveFilters && (
            <div className="mt-3 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>
                Showing {comments.length} of {totalCount} matching{" "}
                {totalCount === 1 ? "comment" : "comments"}
              </span>
              <button
                type="button"
                onClick={resetFilters}
                className="font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          )}
        </section>

        {/* Comments List / States */}
        {loading ? (
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4 animate-pulse">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="flex items-start gap-4 py-3 border-b last:border-b-0 border-zinc-100 dark:border-zinc-800"
              >
                <div className="h-10 w-10 rounded-full bg-zinc-200 dark:bg-zinc-800 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-44 rounded bg-zinc-200 dark:bg-zinc-800" />
                  <div className="h-4 w-3/4 rounded bg-zinc-200 dark:bg-zinc-800" />
                </div>
                <div className="h-14 w-24 rounded-lg bg-zinc-200 dark:bg-zinc-800 hidden sm:block" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-200 dark:border-red-900/40 bg-white dark:bg-zinc-900 p-10 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400 mb-4">
              <AlertCircle className="h-7 w-7" />
            </div>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
              Unable to load comments
            </h2>
            <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400 max-w-md mx-auto">
              {error}
            </p>
            <button
              type="button"
              onClick={fetchComments}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-red-600 hover:bg-red-700 text-white px-5 py-2 text-sm font-semibold transition-colors cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Retry</span>
            </button>
          </div>
        ) : comments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-12 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500 mb-4">
              <MessageSquare className="h-7 w-7" />
            </div>
            {hasActiveFilters ? (
              <>
                <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
                  No matching comments found
                </h2>
                <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                  Try clearing your search query or adjusting the video, type, or
                  date range filters.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-5 inline-flex items-center gap-2 rounded-full border border-zinc-300 dark:border-zinc-700 px-5 py-2 text-sm font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  Reset filters
                </button>
              </>
            ) : (
              <>
                <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
                  No comments on your channel yet
                </h2>
                <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                  Viewer comments and your replies on uploaded videos will appear
                  here for quick moderation.
                </p>
                <Link
                  href="/studio/content"
                  className="mt-5 inline-flex items-center gap-2 rounded-full border border-zinc-300 dark:border-zinc-700 px-5 py-2 text-sm font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  Go to Channel Content
                </Link>
              </>
            )}
          </div>
        ) : (
          <section className="rounded-2xl border border-white/[0.08] bg-[#121212] shadow-2xs overflow-hidden divide-y divide-white/[0.06]">
            {comments.map((item) => {
              const isReplying = replyingToId === item._id;

              return (
                <div
                  key={item._id}
                  className="p-4 sm:p-5 hover:bg-zinc-50/60 dark:hover:bg-zinc-800/20 transition-colors space-y-3"
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    {/* Left: Commenter Avatar, Text, Thread Context & Actions */}
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      {item.user._id ? (
                        <Link
                          href={`/channel/${item.user._id}`}
                          className="shrink-0"
                        >
                          <img
                            src={item.user.avatar || FALLBACK_AVATAR}
                            alt={item.user.username}
                            className="h-10 w-10 rounded-full object-cover border border-zinc-200 dark:border-zinc-700"
                          />
                        </Link>
                      ) : (
                        <img
                          src={FALLBACK_AVATAR}
                          alt={item.user.username}
                          className="h-10 w-10 rounded-full object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
                        />
                      )}

                      <div className="min-w-0 flex-1 space-y-1.5">
                        {/* Author + Badges + Timestamp */}
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={`font-bold ${
                              item.isCreatorComment
                                ? "rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 px-2 py-0.5 text-[11px]"
                                : "text-zinc-900 dark:text-zinc-100"
                            }`}
                          >
                            @{item.user.username}
                          </span>
                          {item.isReply && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 dark:bg-blue-950/40 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-400">
                              <CornerDownRight className="h-3 w-3" />
                              Reply
                            </span>
                          )}
                          {!item.isReply && item.repliesCount > 0 && (
                            <span className="rounded-full bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold text-zinc-600 dark:text-zinc-300">
                              {item.repliesCount}{" "}
                              {item.repliesCount === 1 ? "reply" : "replies"}
                            </span>
                          )}
                          <span className="text-zinc-400">•</span>
                          <time
                            dateTime={item.createdAt}
                            title={new Date(item.createdAt).toLocaleString()}
                            className="text-zinc-500 dark:text-zinc-400"
                          >
                            {formatTimeAgo(item.createdAt)} (
                            {new Date(item.createdAt).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                            )
                          </time>
                        </div>

                        {/* Parent Context Quote for Replies */}
                        {item.isReply && item.parentComment && (
                          <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-1.5 text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1">
                            Replying to{" "}
                            <strong className="text-zinc-700 dark:text-zinc-300">
                              @{item.parentComment.user?.username || "user"}
                            </strong>
                            : &ldquo;{item.parentComment.text}&rdquo;
                          </div>
                        )}

                        {/* Comment Body */}
                        <p className="text-sm text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap break-words">
                          {item.text}
                        </p>

                        {/* Action Buttons */}
                        <div className="pt-1 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openInlineReply(item._id)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-zinc-700 px-3 py-1 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                          >
                            <Reply className="h-3.5 w-3.5" />
                            <span>{isReplying ? "Cancel reply" : "Reply"}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openDeleteModal(item)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-red-200 dark:border-red-900/50 px-3 py-1 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete</span>
                          </button>

                          {item.video && (
                            <Link
                              href={
                                item.video.videoType === "short"
                                  ? `/shorts?v=${item.video._id}`
                                  : `/watch/${item.video._id}`
                              }
                              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>View on video</span>
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right: Video Thumbnail & Title */}
                    {item.video && (
                      <Link
                        href={
                          item.video.videoType === "short"
                            ? `/shorts?v=${item.video._id}`
                            : `/watch/${item.video._id}`
                        }
                        className="flex items-center gap-2.5 md:w-64 shrink-0 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950 p-2 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
                      >
                        <img
                          src={item.video.thumbnailUrl || FALLBACK_THUMBNAIL}
                          alt={item.video.title}
                          className="h-12 w-20 shrink-0 rounded-md object-cover bg-zinc-900"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-2">
                            {item.video.title}
                          </p>
                        </div>
                      </Link>
                    )}
                  </div>

                  {/* Inline Reply Editor */}
                  {isReplying && (
                    <form
                      onSubmit={(e) => handleSubmitReply(e, item._id)}
                      className="ml-0 sm:ml-13 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                        <span>
                          Replying as <strong>@{user.username}</strong> to{" "}
                          <strong>@{item.user.username}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => openInlineReply(item._id)}
                          aria-label="Close reply box"
                          className="rounded p-0.5 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {replyError && (
                        <p className="text-xs font-medium text-red-600 dark:text-red-400">
                          {replyError}
                        </p>
                      )}

                      <textarea
                        rows={2}
                        maxLength={1000}
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Write a public creator reply..."
                        aria-label="Creator reply text"
                        className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-white focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                      />

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openInlineReply(item._id)}
                          disabled={submittingReply}
                          className="rounded-full border border-zinc-300 dark:border-zinc-700 px-3.5 py-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={submittingReply || !replyText.trim()}
                          className="inline-flex items-center gap-1.5 rounded-full bg-red-600 hover:bg-red-700 text-white px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {submittingReply ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                          <span>{submittingReply ? "Posting..." : "Post reply"}</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })}

            {/* Pagination Footer */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-5 py-3.5 text-xs text-zinc-500 dark:text-zinc-400 bg-zinc-50/50 dark:bg-zinc-900">
                <span>
                  Page {page} of {totalPages} ({totalCount} total comments)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-1.5 font-semibold text-zinc-700 dark:text-zinc-300 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Previous</span>
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-1.5 font-semibold text-zinc-700 dark:text-zinc-300 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </section>
        )}
      </StudioShell>

      {/* ================= DELETE COMMENT CONFIRMATION MODAL ================= */}
      {deletingComment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-comment-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#121212] p-6 shadow-2xl space-y-5">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-100 dark:bg-red-950/50 text-red-600 dark:text-red-400">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h2
                  id="delete-comment-modal-title"
                  className="text-lg font-bold text-zinc-900 dark:text-white"
                >
                  Delete this comment?
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                  {deletingComment.repliesCount > 0
                    ? `This comment has ${deletingComment.repliesCount} ${
                        deletingComment.repliesCount === 1 ? "reply" : "replies"
                      }. Deleting it will permanently remove both the comment and all its replies.`
                    : "This comment will be permanently removed from your video."}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3.5 space-y-1">
              <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                @{deletingComment.user.username}
                {deletingComment.video ? ` • ${deletingComment.video.title}` : ""}
              </p>
              <p className="text-sm text-zinc-800 dark:text-zinc-200 line-clamp-3">
                {deletingComment.text}
              </p>
            </div>

            {deleteError && (
              <div className="flex items-center gap-2 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={closeDeleteModal}
                disabled={deleting}
                className="rounded-full border border-zinc-300 dark:border-zinc-700 px-5 py-2 text-xs sm:text-sm font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="inline-flex items-center gap-2 rounded-full bg-red-600 hover:bg-red-700 text-white px-5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{deleting ? "Deleting..." : "Delete comment"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function StudioCommentsPage() {
  return (
    <Suspense fallback={<CommentsSkeleton />}>
      <StudioCommentsWorkspace />
    </Suspense>
  );
}

