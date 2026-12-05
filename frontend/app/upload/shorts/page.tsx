"use client";

import React, { useState, useRef, ChangeEvent, DragEvent, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Flame,
  Upload,
  Image as ImageIcon,
  CheckCircle,
  AlertCircle,
  X,
  Loader2,
  ArrowLeft,
  LogIn,
  Smartphone,
  Video as VideoIcon,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { uploadShort } from "@/lib/api";

const ALLOWED_SHORT_EXTENSIONS = [".mp4", ".mov", ".webm"];
const ALLOWED_IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"];
const MAX_SHORT_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB
const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export default function UploadShortPage() {
  const router = useRouter();
  const { token, isAuthenticated, loading: authLoading } = useAuth();

  // File & Preview States
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [videoMeta, setVideoMeta] = useState<{
    width: number;
    height: number;
    duration: number;
  } | null>(null);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [thumbnailPreviewUrl, setThumbnailPreviewUrl] = useState<string | null>(null);

  // Metadata States
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState("");

  // UI / Upload States
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [processingStatus, setProcessingStatus] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const videoInputRef = useRef<HTMLInputElement>(null);
  const thumbnailInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
      if (thumbnailPreviewUrl) URL.revokeObjectURL(thumbnailPreviewUrl);
    };
  }, [videoPreviewUrl, thumbnailPreviewUrl]);

  const handleSelectShortFile = (file: File) => {
    setErrorMessage(null);
    setSuccessMessage(null);

    const ext = "." + (file.name.split(".").pop()?.toLowerCase() || "");
    if (!ALLOWED_SHORT_EXTENSIONS.includes(ext)) {
      setErrorMessage(
        `Invalid Shorts format. Supported formats: ${ALLOWED_SHORT_EXTENSIONS.join(", ")}`
      );
      return;
    }

    if (file.size > MAX_SHORT_SIZE_BYTES) {
      setErrorMessage(
        `Video file exceeds 100MB limit (${(file.size / (1024 * 1024)).toFixed(1)}MB). Please choose a smaller file.`
      );
      return;
    }

    if (videoPreviewUrl) {
      URL.revokeObjectURL(videoPreviewUrl);
    }

    const preview = URL.createObjectURL(file);
    setVideoFile(file);
    setVideoPreviewUrl(preview);
    setVideoMeta(null);

    if (!title.trim()) {
      const nameWithoutExt =
        file.name.substring(0, file.name.lastIndexOf(".")) || file.name;
      setTitle(nameWithoutExt.replace(/[-_]/g, " ").slice(0, 100));
    }
  };

  const handleVideoLoadedMetadata = (
    e: React.SyntheticEvent<HTMLVideoElement>
  ) => {
    const el = e.currentTarget;
    setVideoMeta({
      width: el.videoWidth || 0,
      height: el.videoHeight || 0,
      duration: Math.round(el.duration || 0),
    });
  };

  const handleSelectThumbnailFile = (file: File) => {
    setErrorMessage(null);
    const ext = "." + (file.name.split(".").pop()?.toLowerCase() || "");
    if (!ALLOWED_IMAGE_EXTENSIONS.includes(ext)) {
      setErrorMessage(
        `Invalid thumbnail format. Supported formats: ${ALLOWED_IMAGE_EXTENSIONS.join(", ")}`
      );
      return;
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setErrorMessage(
        `Thumbnail image exceeds 10MB limit (${(file.size / (1024 * 1024)).toFixed(1)}MB).`
      );
      return;
    }
    if (thumbnailPreviewUrl) {
      URL.revokeObjectURL(thumbnailPreviewUrl);
    }
    setThumbnailFile(file);
    setThumbnailPreviewUrl(URL.createObjectURL(file));
  };

  const handleRemoveVideo = () => {
    if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    setVideoFile(null);
    setVideoPreviewUrl(null);
    setVideoMeta(null);
    if (videoInputRef.current) videoInputRef.current.value = "";
  };

  const handleRemoveThumbnail = () => {
    if (thumbnailPreviewUrl) URL.revokeObjectURL(thumbnailPreviewUrl);
    setThumbnailFile(null);
    setThumbnailPreviewUrl(null);
    if (thumbnailInputRef.current) thumbnailInputRef.current.value = "";
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleSelectShortFile(e.dataTransfer.files[0]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!videoFile) {
      setErrorMessage("Please select a vertical video file for your Short.");
      return;
    }

    if (!title.trim()) {
      setErrorMessage("Short title is required.");
      return;
    }

    if (!isAuthenticated || !token) {
      setErrorMessage("Your session has expired. Please sign in again.");
      return;
    }

    setIsUploading(true);
    setUploadProgress(0);
    setProcessingStatus("Preparing vertical Short...");

    try {
      const formData = new FormData();
      formData.append("video", videoFile);
      if (thumbnailFile) {
        formData.append("thumbnail", thumbnailFile);
      }
      formData.append("title", title.trim());
      formData.append("description", description.trim());
      formData.append("category", "All");
      formData.append("videoType", "short");
      if (tags.trim()) {
        formData.append("tags", tags.trim());
      }

      const res = await uploadShort(formData, token, (percent) => {
        setUploadProgress(percent);
        if (percent === 100) {
          setProcessingStatus(
            "Finalizing Short & generating vertical stream on Cloudinary..."
          );
        } else {
          setProcessingStatus(`Uploading Short... ${percent}%`);
        }
      });

      if (res.success && res.video) {
        setSuccessMessage("Short uploaded successfully! Redirecting to Shorts feed...");
        setProcessingStatus("Complete!");
        setTimeout(() => {
          router.push(`/shorts?v=${res.video._id}`);
        }, 900);
      } else {
        throw new Error(res.message || "Failed to upload Short.");
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred during upload."
      );
      setIsUploading(false);
      setProcessingStatus(null);
    }
  };

  if (authLoading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#FF1538]" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="mx-auto my-20 flex max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 mb-5 shadow-xs">
          <Flame className="h-10 w-10" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
          Sign in to upload Shorts
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Create and share vertical 9:16 short videos directly to the Shorts feed.
        </p>
        <div className="mt-6 flex items-center gap-3">
          <Link
            href="/login?redirect=/upload/shorts"
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] hover:opacity-90 text-white px-6 py-2.5 text-sm font-semibold transition-opacity shadow-sm"
          >
            <LogIn className="h-4 w-4" />
            <span>Sign In</span>
          </Link>
          <Link
            href="/shorts"
            className="inline-flex items-center gap-2 rounded-full border border-zinc-300 dark:border-zinc-700 px-5 py-2.5 text-sm font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Shorts</span>
          </Link>
        </div>
      </div>
    );
  }

  const isPortrait =
    videoMeta && videoMeta.width > 0 && videoMeta.height > 0
      ? videoMeta.height >= videoMeta.width
      : true;

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Header & Workflow Switcher */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#A90020]/15 px-3 py-1 text-xs font-bold text-[#A90020] mb-2">
            <Flame className="h-3.5 w-3.5" />
            <span>CLIPOZA Shorts</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Upload a Short
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#A1A1AA]">
            Dedicated vertical 9:16 uploader for MP4, MOV, and WebM clips (up to 100MB).
          </p>
        </div>

        <div className="inline-flex items-center rounded-xl border border-white/[0.08] bg-[#121212] p-1 self-start sm:self-auto">
          <Link
            href="/upload"
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-[#A1A1AA] hover:bg-white/[0.06] hover:text-white transition-colors"
          >
            <VideoIcon className="h-3.5 w-3.5" />
            <span>Standard Video</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#FF1538] to-[#A90020] text-white px-3 py-1.5 text-xs font-semibold shadow-xs">
            <Smartphone className="h-3.5 w-3.5" />
            <span>Short (9:16)</span>
          </span>
        </div>
      </div>

      {/* Feedback Banners */}
      {errorMessage && (
        <div className="mb-6 flex items-center gap-3 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div className="mb-6 flex items-center gap-3 rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle className="h-5 w-5 shrink-0" />
          <span className="font-medium">{successMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: 9:16 Vertical Dropzone & Phone Preview */}
        <div className="lg:col-span-5 flex flex-col items-center">
          <div className="w-full max-w-[300px]">
            {!videoPreviewUrl ? (
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => videoInputRef.current?.click()}
                className={`aspect-[9/16] w-full rounded-3xl border-2 border-dashed flex flex-col items-center justify-center p-6 text-center cursor-pointer transition-all ${
                  isDragging
                    ? "border-red-500 bg-red-50/70 dark:bg-red-950/30"
                    : "border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 hover:border-red-400 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/70"
                }`}
              >
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 mb-4">
                  <Upload className="h-8 w-8" />
                </div>
                <p className="text-sm font-bold text-zinc-900 dark:text-white">
                  Select vertical Short video
                </p>
                <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Drag & drop or click to browse
                </p>
                <div className="mt-4 space-y-1 text-[11px] text-zinc-400">
                  <p>Recommended aspect ratio: 9:16</p>
                  <p>Formats: MP4, MOV, WebM • Max 100MB</p>
                </div>
              </div>
            ) : (
              <div className="relative aspect-[9/16] w-full overflow-hidden rounded-3xl bg-black border border-zinc-800 shadow-lg">
                <video
                  src={videoPreviewUrl}
                  controls
                  playsInline
                  onLoadedMetadata={handleVideoLoadedMetadata}
                  className="h-full w-full object-contain"
                />
                {!isUploading && (
                  <button
                    type="button"
                    onClick={handleRemoveVideo}
                    aria-label="Remove selected Short video"
                    className="absolute top-3 right-3 rounded-full bg-black/75 p-2 text-white hover:bg-red-600 transition-colors cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}

            <input
              ref={videoInputRef}
              type="file"
              accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
              onChange={(e: ChangeEvent<HTMLInputElement>) => {
                if (e.target.files?.[0]) handleSelectShortFile(e.target.files[0]);
              }}
              className="hidden"
            />

            {videoMeta && (
              <div
                className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                  isPortrait
                    ? "border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-300"
                    : "border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/20 text-amber-800 dark:text-amber-300"
                }`}
              >
                {isPortrait ? (
                  <span>
                    Vertical video detected ({videoMeta.width}×{videoMeta.height},{" "}
                    {videoMeta.duration}s) — ready for 9:16 Shorts playback.
                  </span>
                ) : (
                  <span>
                    Landscape dimensions detected ({videoMeta.width}×{videoMeta.height}
                    ). 9:16 vertical videos look best in the Shorts feed.
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Short Metadata Form & Progress */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-2xl border border-white/[0.08] bg-[#121212] p-6 space-y-5 shadow-2xs">
            {/* Title */}
            <div>
              <label
                htmlFor="short-title"
                className="block text-xs font-bold uppercase tracking-wider text-[#A1A1AA] mb-1.5"
              >
                Title <span className="text-[#A90020]">*</span>
              </label>
              <input
                id="short-title"
                type="text"
                required
                maxLength={150}
                disabled={isUploading}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Add a catchy title for your Short..."
                className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-2.5 text-sm text-white placeholder-[#A1A1AA] focus:border-[#FF1538] focus:outline-none focus:ring-2 focus:ring-[#FF1538]/25"
              />
            </div>

            {/* Description */}
            <div>
              <label
                htmlFor="short-description"
                className="block text-xs font-bold uppercase tracking-wider text-[#A1A1AA] mb-1.5"
              >
                Description
              </label>
              <textarea
                id="short-description"
                rows={4}
                maxLength={2000}
                disabled={isUploading}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe your Short (optional)..."
                className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-2.5 text-sm text-white placeholder-[#A1A1AA] focus:border-[#FF1538] focus:outline-none focus:ring-2 focus:ring-[#FF1538]/25"
              />
            </div>

            {/* Tags */}
            <div>
              <label
                htmlFor="short-tags"
                className="block text-xs font-bold uppercase tracking-wider text-[#A1A1AA] mb-1.5"
              >
                Tags (comma separated)
              </label>
              <input
                id="short-tags"
                type="text"
                disabled={isUploading}
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="e.g. shorts, coding, tips"
                className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-2.5 text-sm text-white placeholder-[#A1A1AA] focus:border-[#FF1538] focus:outline-none focus:ring-2 focus:ring-[#FF1538]/25"
              />
            </div>

            {/* Optional Custom Thumbnail */}
            <div>
              <span className="block text-xs font-bold uppercase tracking-wider text-[#A1A1AA] mb-2">
                Optional Cover Thumbnail
              </span>
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 rounded-xl border border-white/[0.08] bg-[#151515] p-3.5">
                {thumbnailPreviewUrl ? (
                  <div className="relative h-28 w-16 shrink-0 overflow-hidden rounded-lg bg-zinc-900 border border-zinc-700">
                    <img
                      src={thumbnailPreviewUrl}
                      alt="Short cover thumbnail preview"
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="flex h-28 w-16 shrink-0 items-center justify-center rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-400">
                    <ImageIcon className="h-5 w-5" />
                  </div>
                )}

                <div className="space-y-2 flex-1">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {thumbnailFile
                      ? thumbnailFile.name
                      : "Leave empty to auto-generate a frame from your Short, or upload JPG/PNG/WEBP."}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={thumbnailInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      disabled={isUploading}
                      onChange={(e) => {
                        if (e.target.files?.[0])
                          handleSelectThumbnailFile(e.target.files[0]);
                      }}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={isUploading}
                      onClick={() => thumbnailInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      <span>
                        {thumbnailFile ? "Change thumbnail" : "Choose thumbnail"}
                      </span>
                    </button>
                    {thumbnailFile && !isUploading && (
                      <button
                        type="button"
                        onClick={handleRemoveThumbnail}
                        className="text-xs font-semibold text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Upload Progress Bar */}
            {isUploading && (
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  <span>{processingStatus || "Uploading..."}</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                  <div
                    className="h-full bg-gradient-to-r from-[#FF1538] to-[#A90020] transition-all duration-200"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Submit Actions */}
            <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/[0.08]">
              <Link
                href="/shorts"
                className="rounded-full border border-white/10 px-5 py-2.5 text-xs sm:text-sm font-semibold text-zinc-200 hover:bg-white/[0.06] transition-colors"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={isUploading || !videoFile}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] hover:opacity-90 text-white px-6 py-2.5 text-xs sm:text-sm font-semibold transition-opacity cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
              >
                {isUploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Flame className="h-4 w-4" />
                )}
                <span>{isUploading ? "Uploading..." : "Publish Short"}</span>
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}

