"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Film,
  Search,
  Upload,
  Pencil,
  Trash2,
  Eye,
  ThumbsUp,
  MessageSquare,
  Globe,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  LogIn,
  ArrowLeft,
  X,
  Image as ImageIcon,
  Loader2,
  Filter,
  ChevronLeft,
  ChevronRight,
  BarChart3,
  Flame,
} from "lucide-react";
import StudioShell from "@/components/StudioShell";
import { useAuth } from "@/context/AuthContext";
import {
  ApiError,
  deleteStudioVideo,
  getStudioVideos,
  StudioContentVideo,
  updateStudioVideo,
} from "@/lib/api";
import { formatCompactNumber, formatDuration } from "@/lib/formatters";

const CATEGORIES = [
  "All",
  "Music",
  "Gaming",
  "News",
  "Education",
  "Entertainment",
  "Technology",
  "Sports",
  "Comedy",
  "Science",
];

const VISIBILITY_OPTIONS = [
  { value: "All", label: "All visibility" },
  { value: "public", label: "Public" },
];

const SORT_OPTIONS: { value: "newest" | "oldest" | "views"; label: string }[] = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "views", label: "Most viewed" },
];

const ALLOWED_IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"];
const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const FALLBACK_THUMBNAIL =
  "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=640&q=80";

function ContentSkeleton() {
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
        <div className="flex items-center justify-between">
          <div className="h-8 w-52 rounded-lg bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-10 w-36 rounded-full bg-zinc-200 dark:bg-zinc-800" />
        </div>
        <div className="h-16 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800" />
        <div className="h-96 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800" />
      </div>
    </div>
  );
}

function StudioContentManager() {
  const { user, token, isAuthenticated, loading: authLoading, sessionNotice } =
    useAuth();

  const [videos, setVideos] = useState<StudioContentVideo[]>([]);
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
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [visibilityFilter, setVisibilityFilter] = useState<string>("All");
  const [videoTypeFilter, setVideoTypeFilter] = useState<"all" | "normal" | "short">("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "views">("newest");

  // Edit Modal State
  const [editingVideo, setEditingVideo] = useState<StudioContentVideo | null>(
    null
  );
  const [editTitle, setEditTitle] = useState<string>("");
  const [editDescription, setEditDescription] = useState<string>("");
  const [editCategory, setEditCategory] = useState<string>("All");
  const [editTags, setEditTags] = useState<string>("");
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [thumbnailPreview, setThumbnailPreview] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState<boolean>(false);
  const thumbnailInputRef = useRef<HTMLInputElement | null>(null);

  // Delete Modal State
  const [deletingVideo, setDeletingVideo] = useState<StudioContentVideo | null>(
    null
  );
  const [deleting, setDeleting] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Clean up object URL for thumbnail preview on change/unmount
  useEffect(() => {
    return () => {
      if (thumbnailPreview && thumbnailPreview.startsWith("blob:")) {
        URL.revokeObjectURL(thumbnailPreview);
      }
    };
  }, [thumbnailPreview]);

  const fetchVideos = useCallback(async () => {
    if (authLoading || !isAuthenticated || !token) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await getStudioVideos(token, {
        search: debouncedSearch || undefined,
        category: categoryFilter,
        visibility: visibilityFilter,
        videoType: videoTypeFilter,
        sort: sortBy,
        page,
        limit: 12,
      });

      if (res.success) {
        setVideos(res.videos || []);
        setTotalCount(res.totalCount ?? res.count ?? 0);
        setTotalPages(res.totalPages || 1);
      } else {
        setError(res.message || "Failed to load your videos.");
      }
    } catch (err: unknown) {
      if (err instanceof ApiError && err.isAuthError) {
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load your uploaded videos. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [
    authLoading,
    isAuthenticated,
    token,
    debouncedSearch,
    categoryFilter,
    visibilityFilter,
    videoTypeFilter,
    sortBy,
    page,
  ]);

  useEffect(() => {
    if (!authLoading) {
      if (isAuthenticated && token) {
        fetchVideos();
      } else {
        setVideos([]);
        setLoading(false);
      }
    }
  }, [authLoading, isAuthenticated, token, fetchVideos]);

  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    categoryFilter !== "All" ||
    visibilityFilter !== "All" ||
    videoTypeFilter !== "all" ||
    sortBy !== "newest";

  const resetFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setCategoryFilter("All");
    setVisibilityFilter("All");
    setVideoTypeFilter("all");
    setSortBy("newest");
    setPage(1);
  };

  // Edit Handlers
  const openEditModal = (video: StudioContentVideo) => {
    setEditingVideo(video);
    setEditTitle(video.title || "");
    setEditDescription(video.description || "");
    setEditCategory(video.category || "All");
    setEditTags(Array.isArray(video.tags) ? video.tags.join(", ") : "");
    setThumbnailFile(null);
    setThumbnailPreview(null);
    setEditError(null);
  };

  const closeEditModal = () => {
    if (savingEdit) return;
    if (thumbnailPreview && thumbnailPreview.startsWith("blob:")) {
      URL.revokeObjectURL(thumbnailPreview);
    }
    setEditingVideo(null);
    setThumbnailFile(null);
    setThumbnailPreview(null);
    setEditError(null);
  };

  const handleThumbnailSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const hasValidExtension = ALLOWED_IMAGE_EXTENSIONS.some((ext) =>
      lowerName.endsWith(ext)
    );
    if (!hasValidExtension && !file.type.startsWith("image/")) {
      setEditError("Please choose a valid image file (.jpg, .jpeg, .png, .webp).");
      return;
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setEditError("Thumbnail image must be 10 MB or smaller.");
      return;
    }

    if (thumbnailPreview && thumbnailPreview.startsWith("blob:")) {
      URL.revokeObjectURL(thumbnailPreview);
    }

    setEditError(null);
    setThumbnailFile(file);
    setThumbnailPreview(URL.createObjectURL(file));
  };

  const handleClearNewThumbnail = () => {
    if (thumbnailPreview && thumbnailPreview.startsWith("blob:")) {
      URL.revokeObjectURL(thumbnailPreview);
    }
    setThumbnailFile(null);
    setThumbnailPreview(null);
    if (thumbnailInputRef.current) {
      thumbnailInputRef.current.value = "";
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVideo || !token) return;

    const trimmedTitle = editTitle.trim();
    if (!trimmedTitle) {
      setEditError("Video title cannot be empty.");
      return;
    }

    setSavingEdit(true);
    setEditError(null);

    try {
      const res = await updateStudioVideo(
        editingVideo._id,
        {
          title: trimmedTitle,
          description: editDescription.trim(),
          category: editCategory,
          tags: editTags,
          thumbnailFile,
        },
        token
      );

      if (res.success && res.video) {
        setVideos((prev) =>
          prev.map((item) => (item._id === res.video._id ? res.video : item))
        );
        setFeedback({
          type: "success",
          message: `Updated "${res.video.title}" successfully.`,
        });
        setSavingEdit(false);
        setEditingVideo(null);
        setThumbnailFile(null);
        if (thumbnailPreview && thumbnailPreview.startsWith("blob:")) {
          URL.revokeObjectURL(thumbnailPreview);
        }
        setThumbnailPreview(null);
      } else {
        setEditError(res.message || "Failed to update video.");
        setSavingEdit(false);
      }
    } catch (err: unknown) {
      if (err instanceof ApiError && err.isAuthError) {
        setSavingEdit(false);
        return;
      }
      setEditError(
        err instanceof Error ? err.message : "Failed to save video changes."
      );
      setSavingEdit(false);
    }
  };

  // Delete Handlers
  const openDeleteModal = (video: StudioContentVideo) => {
    setDeletingVideo(video);
    setDeleteError(null);
  };

  const closeDeleteModal = () => {
    if (deleting) return;
    setDeletingVideo(null);
    setDeleteError(null);
  };

  const handleConfirmDelete = async () => {
    if (!deletingVideo || !token) return;

    setDeleting(true);
    setDeleteError(null);

    try {
      const res = await deleteStudioVideo(deletingVideo._id, token);
      if (res.success) {
        const deletedTitle = deletingVideo.title;
        const wasLastOnPage = videos.length === 1 && page > 1;
        setVideos((prev) => prev.filter((v) => v._id !== deletingVideo._id));
        setTotalCount((prev) => Math.max(0, prev - 1));
        setFeedback({
          type: "success",
          message: `Deleted "${deletedTitle}" permanently.`,
        });
        setDeleting(false);
        setDeletingVideo(null);
        if (wasLastOnPage) {
          setPage((p) => Math.max(1, p - 1));
        }
      } else {
        setDeleteError(res.message || "Failed to delete video.");
        setDeleting(false);
      }
    } catch (err: unknown) {
      if (err instanceof ApiError && err.isAuthError) {
        setDeleting(false);
        return;
      }
      setDeleteError(
        err instanceof Error ? err.message : "Unable to delete video right now."
      );
      setDeleting(false);
    }
  };

  // 1. Initial Auth Loading
  if (authLoading) {
    return <ContentSkeleton />;
  }

  // 2. Guest / Unauthenticated Guard
  if (!isAuthenticated || !user) {
    return (
      <div className="mx-auto my-20 flex max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 mb-5 shadow-xs">
          <Film className="h-10 w-10" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
          Channel Content
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          {sessionNotice
            ? sessionNotice
            : "Sign in to manage your uploaded videos, update thumbnails, and edit video details."}
        </p>
        <div className="mt-6 flex items-center gap-3">
          <Link
            href="/login?redirect=/studio/content"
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
        activeNav="content"
        channel={{
          _id: user._id || "",
          username: user.username,
          avatar: user.avatar,
        }}
      >
        {/* Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
              Channel content
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
              Manage your uploaded videos, thumbnails, and metadata ({totalCount}{" "}
              {totalCount === 1 ? "video" : "videos"})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            <Link
              href="/upload/shorts"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 text-xs sm:text-sm font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shadow-xs"
            >
              <Flame className="h-4 w-4 text-red-600" />
              <span>Upload Short</span>
            </Link>
            <Link
              href="/upload"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] hover:opacity-90 text-white px-5 py-2.5 text-xs sm:text-sm font-semibold transition-opacity shadow-xs"
            >
              <Upload className="h-4 w-4" />
              <span>Upload Video</span>
            </Link>
          </div>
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

        {/* Search & Filters Bar */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#121212] p-4 shadow-2xs">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            {/* Search Input */}
            <div className="relative md:col-span-4">
              <Search className="h-4 w-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Filter by title, description, or tags..."
                aria-label="Search creator videos"
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 pl-10 pr-9 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Type Filter (All / Normal / Shorts) */}
            <div className="md:col-span-2">
              <select
                aria-label="Filter by content type"
                value={videoTypeFilter}
                onChange={(e) => {
                  setVideoTypeFilter(e.target.value as "all" | "normal" | "short");
                  setPage(1);
                }}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:border-red-500 focus:outline-none"
              >
                <option value="all">All types</option>
                <option value="normal">Normal videos</option>
                <option value="short">Shorts</option>
              </select>
            </div>

            {/* Category Filter */}
            <div className="md:col-span-2">
              <div className="relative flex items-center">
                <Filter className="h-3.5 w-3.5 text-zinc-400 absolute left-3 pointer-events-none" />
                <select
                  aria-label="Filter by category"
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 pl-8 pr-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:border-red-500 focus:outline-none"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat === "All" ? "All categories" : cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Visibility Filter */}
            <div className="md:col-span-2">
              <select
                aria-label="Filter by visibility"
                value={visibilityFilter}
                onChange={(e) => {
                  setVisibilityFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:border-red-500 focus:outline-none"
              >
                {VISIBILITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Sort Selector */}
            <div className="md:col-span-2">
              <select
                aria-label="Sort videos"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as "newest" | "oldest" | "views");
                  setPage(1);
                }}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:border-red-500 focus:outline-none"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {hasActiveFilters && (
            <div className="mt-3 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>
                Showing {videos.length} matching{" "}
                {videos.length === 1 ? "video" : "videos"}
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

        {/* Content List / States */}
        {loading ? (
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4 animate-pulse">
            {[1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className="flex items-center gap-4 py-2 border-b last:border-b-0 border-zinc-100 dark:border-zinc-800"
              >
                <div className="h-16 w-28 rounded-lg bg-zinc-200 dark:bg-zinc-800 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-2/3 rounded bg-zinc-200 dark:bg-zinc-800" />
                  <div className="h-3 w-1/3 rounded bg-zinc-200 dark:bg-zinc-800" />
                </div>
                <div className="h-8 w-20 rounded-lg bg-zinc-200 dark:bg-zinc-800" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-200 dark:border-red-900/40 bg-white dark:bg-zinc-900 p-10 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400 mb-4">
              <AlertCircle className="h-7 w-7" />
            </div>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
              Unable to load your videos
            </h2>
            <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400 max-w-md mx-auto">
              {error}
            </p>
            <button
              type="button"
              onClick={fetchVideos}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-red-600 hover:bg-red-700 text-white px-5 py-2 text-sm font-semibold transition-colors cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Retry</span>
            </button>
          </div>
        ) : videos.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-12 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500 mb-4">
              <Film className="h-7 w-7" />
            </div>
            {hasActiveFilters ? (
              <>
                <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
                  No matching videos found
                </h2>
                <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                  Try adjusting your search keywords, category, or visibility
                  filters.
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
                  You haven&apos;t uploaded any videos yet
                </h2>
                <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                  Upload your first video to manage titles, descriptions,
                  thumbnails, and track viewer engagement here.
                </p>
                <Link
                  href="/upload"
                  className="mt-5 inline-flex items-center gap-2 rounded-full bg-red-600 hover:bg-red-700 text-white px-5 py-2.5 text-sm font-semibold transition-colors"
                >
                  <Upload className="h-4 w-4" />
                  <span>Upload your first video</span>
                </Link>
              </>
            )}
          </div>
        ) : (
          <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xs overflow-hidden">
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-100 dark:border-zinc-800 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-900">
                    <th className="py-3 px-5">Video</th>
                    <th className="py-3 px-3">Visibility</th>
                    <th className="py-3 px-3">Upload date</th>
                    <th className="py-3 px-3 text-right">Views</th>
                    <th className="py-3 px-3 text-right">Likes</th>
                    <th className="py-3 px-3 text-right">Comments</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-sm">
                  {videos.map((vid) => (
                    <tr
                      key={vid._id}
                      className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-5">
                        <div className="flex items-start gap-3.5 min-w-[260px] max-w-md">
                          <Link
                            href={vid.videoType === "short" ? `/shorts?v=${vid._id}` : `/watch/${vid._id}`}
                            className="relative aspect-video w-32 shrink-0 overflow-hidden rounded-lg bg-zinc-900 group"
                          >
                            <img
                              src={vid.thumbnailUrl || FALLBACK_THUMBNAIL}
                              alt={vid.title}
                              className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                            />
                            {vid.videoType === "short" && (
                              <span className="absolute top-1 left-1 inline-flex items-center gap-0.5 rounded bg-red-600/95 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                                <Flame className="h-2.5 w-2.5" />
                                Short
                              </span>
                            )}
                            {vid.duration > 0 && (
                              <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 py-0.5 text-[10px] font-semibold text-white">
                                {formatDuration(vid.duration)}
                              </span>
                            )}
                          </Link>
                          <div className="min-w-0 flex-1">
                            <Link
                              href={vid.videoType === "short" ? `/shorts?v=${vid._id}` : `/watch/${vid._id}`}
                              className="font-semibold text-zinc-900 dark:text-zinc-100 hover:text-red-600 dark:hover:text-red-400 line-clamp-1 transition-colors"
                            >
                              {vid.title}
                            </Link>
                            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1">
                              {vid.description || "No description"}
                            </p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              {vid.videoType === "short" ? (
                                <span className="inline-flex items-center gap-1 rounded-md bg-red-50 dark:bg-red-950/40 px-2 py-0.5 text-[10px] font-bold text-red-600 dark:text-red-400">
                                  <Flame className="h-2.5 w-2.5" />
                                  Short
                                </span>
                              ) : (
                                <span className="rounded-md bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold text-zinc-600 dark:text-zinc-300">
                                  Video
                                </span>
                              )}
                              <span className="rounded-md bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold text-zinc-600 dark:text-zinc-300">
                                {vid.category || "All"}
                              </span>
                              {vid.tags &&
                                vid.tags.slice(0, 2).map((tag) => (
                                  <span
                                    key={tag}
                                    className="rounded-md bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 px-1.5 py-0.5 text-[10px] text-zinc-500 dark:text-zinc-400"
                                  >
                                    #{tag}
                                  </span>
                                ))}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          <Globe className="h-3.5 w-3.5" />
                          <span>Public</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                        {new Date(vid.createdAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </td>
                      <td className="py-3.5 px-3 text-right font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                        {formatCompactNumber(vid.views)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                        {formatCompactNumber(vid.likesCount)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                        {formatCompactNumber(vid.commentsCount)}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <Link
                            href={vid.videoType === "short" ? `/shorts?v=${vid._id}` : `/watch/${vid._id}`}
                            title={vid.videoType === "short" ? "Watch Short" : "Watch video"}
                            aria-label={`Watch ${vid.title}`}
                            className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white transition-colors"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </Link>
                          <Link
                            href={`/studio/analytics?videoId=${vid._id}`}
                            title="Video analytics"
                            aria-label={`Analytics for ${vid.title}`}
                            className="rounded-lg p-2 text-zinc-500 hover:bg-purple-50 hover:text-purple-600 dark:text-zinc-400 dark:hover:bg-purple-950/40 dark:hover:text-purple-400 transition-colors"
                          >
                            <BarChart3 className="h-4 w-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => openEditModal(vid)}
                            title="Edit video"
                            aria-label={`Edit ${vid.title}`}
                            className="rounded-lg p-2 text-zinc-600 hover:bg-blue-50 hover:text-blue-600 dark:text-zinc-300 dark:hover:bg-blue-950/40 dark:hover:text-blue-400 transition-colors cursor-pointer"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openDeleteModal(vid)}
                            title="Delete video"
                            aria-label={`Delete ${vid.title}`}
                            className="rounded-lg p-2 text-zinc-600 hover:bg-red-50 hover:text-red-600 dark:text-zinc-300 dark:hover:bg-red-950/40 dark:hover:text-red-400 transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-zinc-100 dark:divide-zinc-800">
              {videos.map((vid) => (
                <div key={vid._id} className="p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <Link
                      href={vid.videoType === "short" ? `/shorts?v=${vid._id}` : `/watch/${vid._id}`}
                      className="relative aspect-video w-32 shrink-0 overflow-hidden rounded-lg bg-zinc-900"
                    >
                      <img
                        src={vid.thumbnailUrl || FALLBACK_THUMBNAIL}
                        alt={vid.title}
                        className="h-full w-full object-cover"
                      />
                      {vid.videoType === "short" && (
                        <span className="absolute top-1 left-1 inline-flex items-center gap-0.5 rounded bg-red-600/95 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                          Short
                        </span>
                      )}
                      {vid.duration > 0 && (
                        <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 py-0.5 text-[10px] font-semibold text-white">
                          {formatDuration(vid.duration)}
                        </span>
                      )}
                    </Link>

                    <div className="min-w-0 flex-1">
                      <Link
                        href={vid.videoType === "short" ? `/shorts?v=${vid._id}` : `/watch/${vid._id}`}
                        className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-2 hover:text-red-600"
                      >
                        {vid.title}
                      </Link>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                          <Globe className="h-3 w-3" />
                          Public
                        </span>
                        {vid.videoType === "short" && (
                          <>
                            <span>•</span>
                            <span className="font-semibold text-red-600 dark:text-red-400">Short</span>
                          </>
                        )}
                        <span>•</span>
                        <span>{vid.category || "All"}</span>
                        <span>•</span>
                        <span>
                          {new Date(vid.createdAt).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <div className="flex items-center gap-4 text-xs text-zinc-600 dark:text-zinc-400">
                      <span className="inline-flex items-center gap-1">
                        <Eye className="h-3.5 w-3.5" />
                        {formatCompactNumber(vid.views)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ThumbsUp className="h-3.5 w-3.5" />
                        {formatCompactNumber(vid.likesCount)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="h-3.5 w-3.5" />
                        {formatCompactNumber(vid.commentsCount)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(vid)}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openDeleteModal(vid)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-900/50 px-2.5 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination Footer */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-zinc-100 dark:border-zinc-800 px-5 py-3 text-xs text-zinc-500 dark:text-zinc-400">
                <span>
                  Page {page} of {totalPages} ({totalCount} total)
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

      {/* ================= EDIT VIDEO MODAL ================= */}
      {editingVideo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-video-modal-title"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 px-6 py-4 sticky top-0 bg-white dark:bg-zinc-900 z-10">
              <div>
                <h2
                  id="edit-video-modal-title"
                  className="text-lg font-bold text-zinc-900 dark:text-white"
                >
                  Edit video details
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Update metadata or replace your video thumbnail
                </p>
              </div>
              <button
                type="button"
                onClick={closeEditModal}
                disabled={savingEdit}
                aria-label="Close edit modal"
                className="rounded-full p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6 space-y-5">
              {editError && (
                <div className="flex items-center gap-2.5 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs sm:text-sm text-red-700 dark:text-red-300">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{editError}</span>
                </div>
              )}

              {/* Title */}
              <div>
                <label
                  htmlFor="studio-edit-title"
                  className="block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5"
                >
                  Title <span className="text-red-600">*</span>
                </label>
                <input
                  id="studio-edit-title"
                  type="text"
                  required
                  maxLength={150}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-white focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                  placeholder="Enter a descriptive video title"
                />
              </div>

              {/* Description */}
              <div>
                <label
                  htmlFor="studio-edit-description"
                  className="block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5"
                >
                  Description
                </label>
                <textarea
                  id="studio-edit-description"
                  rows={4}
                  maxLength={2000}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-white focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20 resize-y"
                  placeholder="Tell viewers about your video"
                />
              </div>

              {/* Category & Tags */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="studio-edit-category"
                    className="block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5"
                  >
                    Category
                  </label>
                  <select
                    id="studio-edit-category"
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-white focus:border-red-500 focus:outline-none"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="studio-edit-tags"
                    className="block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5"
                  >
                    Tags (comma separated)
                  </label>
                  <input
                    id="studio-edit-tags"
                    type="text"
                    value={editTags}
                    onChange={(e) => setEditTags(e.target.value)}
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-white focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                    placeholder="e.g. nextjs, tutorial, coding"
                  />
                </div>
              </div>

              {/* Thumbnail Replacement */}
              <div>
                <span className="block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-2">
                  Thumbnail
                </span>
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950 p-3.5">
                  <div className="relative aspect-video w-40 shrink-0 overflow-hidden rounded-lg bg-zinc-900 border border-zinc-200 dark:border-zinc-700">
                    <img
                      src={
                        thumbnailPreview ||
                        editingVideo.thumbnailUrl ||
                        FALLBACK_THUMBNAIL
                      }
                      alt="Video thumbnail preview"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="space-y-2 flex-1">
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">
                      {thumbnailFile
                        ? `Selected: ${thumbnailFile.name}`
                        : "Replace the current thumbnail with a custom JPG, PNG, or WEBP image (max 10 MB)."}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={thumbnailInputRef}
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                        onChange={handleThumbnailSelect}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => thumbnailInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <ImageIcon className="h-3.5 w-3.5" />
                        <span>
                          {thumbnailFile ? "Change image" : "Replace thumbnail"}
                        </span>
                      </button>
                      {thumbnailFile && (
                        <button
                          type="button"
                          onClick={handleClearNewThumbnail}
                          className="text-xs font-semibold text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                        >
                          Keep current
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={closeEditModal}
                  disabled={savingEdit}
                  className="rounded-full border border-zinc-300 dark:border-zinc-700 px-5 py-2 text-xs sm:text-sm font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex items-center gap-2 rounded-full bg-red-600 hover:bg-red-700 text-white px-6 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  {savingEdit && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{savingEdit ? "Saving..." : "Save changes"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= DELETE CONFIRMATION MODAL ================= */}
      {deletingVideo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-video-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-2xl space-y-5">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-100 dark:bg-red-950/50 text-red-600 dark:text-red-400">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h2
                  id="delete-video-modal-title"
                  className="text-lg font-bold text-zinc-900 dark:text-white"
                >
                  Permanently delete video?
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                  This action cannot be undone. The video file, thumbnail, likes,
                  and comments for this upload will be removed permanently.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3">
              <img
                src={deletingVideo.thumbnailUrl || FALLBACK_THUMBNAIL}
                alt={deletingVideo.title}
                className="h-14 w-24 shrink-0 rounded-md object-cover bg-zinc-900"
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  {deletingVideo.title}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {formatCompactNumber(deletingVideo.views)} views •{" "}
                  {deletingVideo.category || "All"}
                </p>
              </div>
            </div>

            {deleteError && (
              <div className="flex items-center gap-2 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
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
                <span>{deleting ? "Deleting..." : "Delete permanently"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function StudioContentPage() {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <StudioContentManager />
    </Suspense>
  );
}
