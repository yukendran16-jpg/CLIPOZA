"use client";

import React, { useState, useRef, useEffect, ChangeEvent, DragEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Upload,
  Video as VideoIcon,
  Image as ImageIcon,
  CheckCircle,
  AlertCircle,
  X,
  Loader2,
  Film,
  ArrowLeft,
  LogIn,
  FileVideo,
  Camera,
  Sparkles,
  RefreshCw
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { uploadVideo } from "@/lib/api";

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
  "Science"
];

const ALLOWED_VIDEO_EXTENSIONS = [".mp4", ".mkv", ".mov", ".avi", ".webm", ".m4v"];
const ALLOWED_IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"];
const ALLOWED_IMAGE_MIMES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
const MAX_VIDEO_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB
const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

interface ExtractedFrameOption {
  id: string;
  timeSeconds: number;
  previewUrl: string;
  blob: Blob;
}

export default function UploadPage() {
  const router = useRouter();
  const { user, token, isAuthenticated, loading: authLoading } = useAuth();

  // File States
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [thumbnailPreviewUrl, setThumbnailPreviewUrl] = useState<string | null>(null);
  const [thumbnailMode, setThumbnailMode] = useState<"default" | "custom" | "frame">("default");
  const [thumbnailError, setThumbnailError] = useState<string | null>(null);
  const [extractedFrames, setExtractedFrames] = useState<ExtractedFrameOption[]>([]);
  const [selectedFrameId, setSelectedFrameId] = useState<string | null>(null);
  const [isExtractingFrames, setIsExtractingFrames] = useState(false);
  const [frameError, setFrameError] = useState<string | null>(null);

  // Metadata States
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("All");
  const [tags, setTags] = useState("");

  // UI / Progress States
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [processingStatus, setProcessingStatus] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isDraggingVideo, setIsDraggingVideo] = useState(false);

  const videoInputRef = useRef<HTMLInputElement>(null);
  const thumbnailInputRef = useRef<HTMLInputElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    return () => {
      if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
      if (thumbnailPreviewUrl) URL.revokeObjectURL(thumbnailPreviewUrl);
    };
  }, [videoPreviewUrl, thumbnailPreviewUrl]);

  // Extract 4 candidate frame previews whenever a new videoPreviewUrl is loaded
  useEffect(() => {
    if (!videoPreviewUrl) {
      setExtractedFrames([]);
      setSelectedFrameId(null);
      setFrameError(null);
      return;
    }

    let cancelled = false;
    const tempVideo = document.createElement("video");
    tempVideo.muted = true;
    tempVideo.playsInline = true;
    tempVideo.preload = "auto";
    tempVideo.src = videoPreviewUrl;

    const extractFrames = async () => {
      setIsExtractingFrames(true);
      setFrameError(null);
      try {
        await new Promise<void>((resolve, reject) => {
          const timer = window.setTimeout(() => reject(new Error("Video metadata timed out.")), 10000);
          tempVideo.onloadeddata = () => {
            window.clearTimeout(timer);
            resolve();
          };
          tempVideo.onerror = () => {
            window.clearTimeout(timer);
            reject(new Error("Unable to decode this video for frame extraction in the browser."));
          };
        });

        if (cancelled) return;
        const duration = Number.isFinite(tempVideo.duration) && tempVideo.duration > 0 ? tempVideo.duration : 0;
        const width = tempVideo.videoWidth || 640;
        const height = tempVideo.videoHeight || 360;
        if (width <= 0 || height <= 0) {
          throw new Error("Video has no decodable visual track.");
        }

        const ratios = duration >= 1 ? [0.1, 0.3, 0.55, 0.8] : [0];
        const canvas = document.createElement("canvas");
        const targetW = Math.min(640, width);
        const targetH = Math.max(1, Math.round((targetW / width) * height));
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas 2D context unavailable.");

        const frames: ExtractedFrameOption[] = [];
        for (let i = 0; i < ratios.length; i++) {
          if (cancelled) return;
          const targetTime = Math.min(Math.max(0, duration * ratios[i]), Math.max(0, duration - 0.05));
          await new Promise<void>((resolve, reject) => {
            const seekTimer = window.setTimeout(() => reject(new Error("Frame seek timed out.")), 5000);
            tempVideo.onseeked = () => {
              window.clearTimeout(seekTimer);
              resolve();
            };
            tempVideo.onerror = () => {
              window.clearTimeout(seekTimer);
              reject(new Error("Frame seek failed."));
            };
            tempVideo.currentTime = targetTime;
          });

          ctx.drawImage(tempVideo, 0, 0, targetW, targetH);
          const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.9));
          if (blob && blob.size > 0) {
            frames.push({
              id: `frame-${i}-${Math.round(targetTime * 100)}`,
              timeSeconds: targetTime,
              previewUrl: canvas.toDataURL("image/jpeg", 0.9),
              blob
            });
          }
        }

        if (!cancelled) {
          setExtractedFrames(frames);
          if (frames.length === 0) {
            setFrameError("No frames could be extracted from this video.");
          }
        }
      } catch (err) {
        if (!cancelled) {
          setExtractedFrames([]);
          setFrameError(
            err instanceof Error
              ? err.message
              : "Unable to extract frames from this video. You can upload a custom image or use the default thumbnail."
          );
        }
      } finally {
        if (!cancelled) setIsExtractingFrames(false);
        tempVideo.removeAttribute("src");
        tempVideo.load();
      }
    };

    extractFrames();
    return () => {
      cancelled = true;
      tempVideo.removeAttribute("src");
      tempVideo.load();
    };
  }, [videoPreviewUrl]);

  // Return verified token from AuthContext only when authenticated
  const getStoredToken = (): string => {
    return isAuthenticated && token ? token : "";
  };

  // Video File Selection & Validation
  const handleSelectVideoFile = (file: File) => {
    setErrorMessage(null);

    const ext = "." + file.name.split(".").pop()?.toLowerCase();
    if (!ALLOWED_VIDEO_EXTENSIONS.includes(ext)) {
      setErrorMessage(
        `Invalid video file format. Supported formats: ${ALLOWED_VIDEO_EXTENSIONS.join(", ")}`
      );
      return;
    }

    if (file.size > MAX_VIDEO_SIZE_BYTES) {
      setErrorMessage(
        `Video file exceeds 100MB limit (${(file.size / (1024 * 1024)).toFixed(1)}MB). Please choose a smaller file.`
      );
      return;
    }

    if (videoPreviewUrl) {
      URL.revokeObjectURL(videoPreviewUrl);
    }
    setVideoFile(file);
    const preview = URL.createObjectURL(file);
    setVideoPreviewUrl(preview);

    // Auto-fill title from filename if title is currently empty
    if (!title.trim()) {
      const nameWithoutExt = file.name.substring(0, file.name.lastIndexOf(".")) || file.name;
      // Sanitize underscores or hyphens to spaces
      setTitle(nameWithoutExt.replace(/[-_]/g, " ").slice(0, 100));
    }
  };

  const onVideoFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleSelectVideoFile(e.target.files[0]);
    }
  };

  // Thumbnail File Selection & Validation
  const handleSelectThumbnailFile = (file: File) => {
    setErrorMessage(null);
    setThumbnailError(null);

    const ext = "." + (file.name.split(".").pop()?.toLowerCase() || "");
    const mime = String(file.type || "").toLowerCase();
    if (!ALLOWED_IMAGE_EXTENSIONS.includes(ext) || !ALLOWED_IMAGE_MIMES.includes(mime)) {
      const msg = `Invalid thumbnail format. Supported formats: ${ALLOWED_IMAGE_EXTENSIONS.join(", ")}`;
      setThumbnailError(msg);
      setErrorMessage(msg);
      return;
    }

    if (file.size <= 0 || file.size > MAX_IMAGE_SIZE_BYTES) {
      const msg =
        file.size <= 0
          ? "Thumbnail file is empty."
          : `Thumbnail image exceeds 10MB limit (${(file.size / (1024 * 1024)).toFixed(1)}MB).`;
      setThumbnailError(msg);
      setErrorMessage(msg);
      return;
    }

    if (thumbnailPreviewUrl) {
      URL.revokeObjectURL(thumbnailPreviewUrl);
    }
    setThumbnailFile(file);
    const preview = URL.createObjectURL(file);
    setThumbnailPreviewUrl(preview);
    setThumbnailMode("custom");
    setSelectedFrameId(null);
  };

  const handleSelectExtractedFrame = (frame: ExtractedFrameOption) => {
    setErrorMessage(null);
    setThumbnailError(null);
    if (thumbnailPreviewUrl) {
      URL.revokeObjectURL(thumbnailPreviewUrl);
    }
    const frameFile = new File([frame.blob], `video-frame-${Math.round(frame.timeSeconds)}s.jpg`, {
      type: "image/jpeg"
    });
    setThumbnailFile(frameFile);
    setThumbnailPreviewUrl(URL.createObjectURL(frameFile));
    setThumbnailMode("frame");
    setSelectedFrameId(frame.id);
  };

  const handleCaptureCurrentVideoFrame = async () => {
    const vid = previewVideoRef.current;
    if (!vid || vid.videoWidth <= 0 || vid.videoHeight <= 0) {
      setFrameError("Play or load the video preview before capturing a frame.");
      return;
    }
    try {
      setFrameError(null);
      const canvas = document.createElement("canvas");
      canvas.width = Math.min(1280, vid.videoWidth);
      canvas.height = Math.max(1, Math.round((canvas.width / vid.videoWidth) * vid.videoHeight));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable.");
      ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.92));
      if (!blob || blob.size <= 0) throw new Error("Failed to capture frame.");
      handleSelectExtractedFrame({
        id: `captured-${Date.now()}`,
        timeSeconds: vid.currentTime || 0,
        previewUrl: canvas.toDataURL("image/jpeg", 0.92),
        blob
      });
    } catch (err) {
      setFrameError(err instanceof Error ? err.message : "Failed to capture current video frame.");
    }
  };

  const onThumbnailFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleSelectThumbnailFile(e.target.files[0]);
    }
  };

  // Video Drag and Drop Handlers
  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingVideo(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingVideo(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingVideo(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleSelectVideoFile(e.dataTransfer.files[0]);
    }
  };

  // Remove Selected Video
  const handleRemoveVideo = () => {
    if (videoPreviewUrl) {
      URL.revokeObjectURL(videoPreviewUrl);
    }
    setVideoFile(null);
    setVideoPreviewUrl(null);
    setExtractedFrames([]);
    setFrameError(null);
    if (thumbnailMode === "frame") {
      handleRemoveThumbnail();
    }
    if (videoInputRef.current) {
      videoInputRef.current.value = "";
    }
  };

  // Remove Selected Thumbnail (reverts cleanly to Default Auto Thumbnail)
  const handleRemoveThumbnail = () => {
    if (thumbnailPreviewUrl) {
      URL.revokeObjectURL(thumbnailPreviewUrl);
    }
    setThumbnailFile(null);
    setThumbnailPreviewUrl(null);
    setSelectedFrameId(null);
    setThumbnailError(null);
    setThumbnailMode("default");
    if (thumbnailInputRef.current) {
      thumbnailInputRef.current.value = "";
    }
  };

  // Submit Upload to Backend API
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!videoFile) {
      setErrorMessage("Please select a video file to upload.");
      return;
    }

    if (!title.trim()) {
      setErrorMessage("Video title is required.");
      return;
    }

    const activeToken = getStoredToken();
    if (!activeToken) {
      setErrorMessage("Your session has expired. Please sign in again.");
      return;
    }

    setIsUploading(true);
    setUploadProgress(0);
    setProcessingStatus("Preparing video data...");

    try {
      const formData = new FormData();
      // Attach video using 'video' field name expected by Multer
      formData.append("video", videoFile);

      // Attach optional thumbnail using 'thumbnail' field name expected by Multer
      if (thumbnailFile) {
        formData.append("thumbnail", thumbnailFile);
      }

      formData.append("title", title.trim());
      formData.append("description", description.trim());
      formData.append("category", category || "All");
      if (tags.trim()) {
        formData.append("tags", tags.trim());
      }

      setProcessingStatus("Uploading video file to server...");

      const response = await uploadVideo(formData, activeToken, (percent) => {
        setUploadProgress(percent);
        if (percent >= 100) {
          setProcessingStatus("Processing video on Cloudinary & creating database record...");
        } else {
          setProcessingStatus(`Uploading: ${percent}%`);
        }
      });

      if (response.success && response.video) {
        setUploadProgress(100);
        setSuccessMessage("Video uploaded successfully! Redirecting to watch page...");
        setTimeout(() => {
          router.push(`/watch/${response.video._id}`);
        }, 1200);
      } else {
        setErrorMessage(response.message || "Upload completed but video details were not returned.");
        setIsUploading(false);
      }
    } catch (err: any) {
      console.error("Video upload failed:", err);
      setErrorMessage(
        err.message || "Failed to upload video. Please ensure the backend and Cloudinary are active."
      );
      setIsUploading(false);
    }
  };

  // Auth Loading Skeleton
  if (authLoading) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-4xl items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-red-600" />
          <p className="text-sm text-zinc-500">Checking authentication...</p>
        </div>
      </div>
    );
  }

  // Guest / Unauthenticated Prompt
  if (!isAuthenticated) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-lg flex-col items-center justify-center p-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400">
          <FileVideo className="h-8 w-8" />
        </div>
        <h2 className="mt-4 text-xl font-bold text-zinc-900 dark:text-white">
          Sign in to Upload Videos
        </h2>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Share your content with the community. You need to be logged in to upload and manage videos.
        </p>
        <div className="mt-6 flex items-center gap-3">
          <Link
            href="/login?redirect=/upload"
            className="flex items-center gap-2 rounded-full bg-red-600 hover:bg-red-700 text-white px-6 py-2.5 text-sm font-semibold transition-colors shadow-xs"
          >
            <LogIn className="h-4 w-4" />
            <span>Sign In</span>
          </Link>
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

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Page Header */}
      <div className="mb-6 flex items-center justify-between border-b border-white/[0.08] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400 transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
              Upload Video
            </h1>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 pl-10">
            Publish a new video to your channel @{user?.username}
          </p>
        </div>

        <Link
          href={user?._id ? `/channel/${user._id}` : "/"}
          className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
        >
          View Channel
        </Link>
      </div>

      {/* Error Banner */}
      {errorMessage && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/40 p-4 text-sm text-red-700 dark:text-red-400 animate-in fade-in"
        >
          <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold">Upload Error</p>
            <p className="mt-0.5 text-xs sm:text-sm">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-red-500 hover:text-red-700 dark:hover:text-red-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Success Banner */}
      {successMessage && (
        <div
          role="status"
          className="mb-6 flex items-center gap-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/40 p-4 text-sm text-emerald-700 dark:text-emerald-400 animate-in fade-in"
        >
          <CheckCircle className="h-5 w-5 shrink-0" />
          <p className="font-semibold">{successMessage}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* ================= STEP 1: VIDEO FILE DROPZONE ================= */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 mb-2">
            1. Video File <span className="text-red-500">*</span>
          </label>

          {!videoFile ? (
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => videoInputRef.current?.click()}
              className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 sm:p-12 text-center cursor-pointer transition-all ${
                isDraggingVideo
                  ? "border-red-500 bg-red-50/50 dark:bg-red-950/20"
                  : "border-zinc-300 dark:border-zinc-700 hover:border-zinc-400 dark:hover:border-zinc-600 bg-zinc-50/60 dark:bg-zinc-900/50"
              }`}
            >
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#FF1538]/20 text-[#FF1538] mb-4 shadow-xs">
                <Upload className="h-8 w-8" />
              </div>
              <p className="text-base font-semibold text-zinc-900 dark:text-white">
                Drag and drop video files to upload
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Your videos will be private until you publish them.
              </p>
              <button
                type="button"
                className="mt-4 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 px-5 py-2 text-xs sm:text-sm font-semibold hover:bg-zinc-800 transition-colors pointer-events-none"
              >
                Select Video File
              </button>
              <p className="mt-3 text-[11px] text-zinc-400">
                Supported: MP4, MKV, MOV, AVI, WEBM (Max 100MB)
              </p>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-4">
              {/* Video Player Preview */}
              <div className="relative aspect-video w-full sm:w-48 shrink-0 overflow-hidden rounded-xl bg-black">
                {videoPreviewUrl && (
                  <video
                    ref={previewVideoRef}
                    src={videoPreviewUrl}
                    controls
                    className="h-full w-full object-cover"
                  />
                )}
              </div>

              {/* Video File Info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <Film className="h-4 w-4 text-red-600 shrink-0" />
                  <p className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                    {videoFile.name}
                  </p>
                </div>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Size: {(videoFile.size / (1024 * 1024)).toFixed(2)} MB • Format:{" "}
                  {videoFile.type || "video/mp4"}
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isUploading}
                    onClick={() => videoInputRef.current?.click()}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50"
                  >
                    Change video
                  </button>
                  <span className="text-zinc-300 dark:text-zinc-700">•</span>
                  <button
                    type="button"
                    disabled={isUploading}
                    onClick={handleRemoveVideo}
                    className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline disabled:opacity-50"
                  >
                    Remove
                  </button>
                </div>
              </div>
            </div>
          )}

          <input
            ref={videoInputRef}
            type="file"
            accept="video/mp4,video/mkv,video/mov,video/avi,video/webm,video/x-matroska,video/quicktime"
            onChange={onVideoFileChange}
            className="hidden"
          />
        </div>

        {/* ================= STEP 2: VIDEO DETAILS ================= */}
        <div className="space-y-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 bg-white dark:bg-zinc-900/60 shadow-2xs">
          <label className="block text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
            2. Video Details
          </label>

          {/* Title Input */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Title <span className="text-red-500">*</span>
              </label>
              <span className={`text-[11px] ${title.length > 90 ? "text-red-500 font-bold" : "text-zinc-400"}`}>
                {title.length} / 100
              </span>
            </div>
            <input
              type="text"
              required
              maxLength={100}
              placeholder="Add a title that describes your video (required)"
              value={title}
              disabled={isUploading}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#151515] px-3.5 py-2.5 text-sm text-white placeholder-[#A1A1AA] focus:outline-none focus:border-[#FF1538] focus:ring-1 focus:ring-[#FF1538] transition-colors disabled:opacity-60"
            />
          </div>

          {/* Description Input */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Description
              </label>
              <span className={`text-[11px] ${description.length > 4500 ? "text-red-500 font-bold" : "text-zinc-400"}`}>
                {description.length} / 5000
              </span>
            </div>
            <textarea
              rows={4}
              maxLength={5000}
              placeholder="Tell viewers about your video..."
              value={description}
              disabled={isUploading}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#151515] p-3 text-sm text-white placeholder-[#A1A1AA] focus:outline-none focus:border-[#FF1538] focus:ring-1 focus:ring-[#FF1538] transition-colors resize-none disabled:opacity-60"
            />
          </div>

          {/* Category & Tags Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Category Dropdown */}
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Category
              </label>
              <select
                value={category}
                disabled={isUploading}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#151515] px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF1538] focus:ring-1 focus:ring-[#FF1538] transition-colors disabled:opacity-60 cursor-pointer"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Tags Input */}
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Tags (comma separated)
              </label>
              <input
                type="text"
                placeholder="e.g. music, tutorial, react"
                value={tags}
                disabled={isUploading}
                onChange={(e) => setTags(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#151515] px-3.5 py-2.5 text-sm text-white placeholder-[#A1A1AA] focus:outline-none focus:border-[#FF1538] focus:ring-1 focus:ring-[#FF1538] transition-colors disabled:opacity-60"
              />
            </div>
          </div>
        </div>

        {/* ================= STEP 3: THUMBNAIL / COVER IMAGE ================= */}
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 bg-white dark:bg-zinc-900/60 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                3. Thumbnail / Cover Image (Optional)
              </label>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Upload a custom cover image, pick a frame from your video, or use the default auto-generated thumbnail.
              </p>
            </div>
          </div>

          {/* Mode Selector Tabs */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isUploading}
              onClick={handleRemoveThumbnail}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                thumbnailMode === "default"
                  ? "bg-gradient-to-r from-[#FF1538] to-[#A90020] text-white"
                  : "border border-white/10 bg-[#151515] text-zinc-300 hover:bg-white/10"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Default Thumbnail
            </button>
            <button
              type="button"
              disabled={isUploading}
              onClick={() => thumbnailInputRef.current?.click()}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                thumbnailMode === "custom"
                  ? "bg-gradient-to-r from-[#FF1538] to-[#A90020] text-white"
                  : "border border-white/10 bg-[#151515] text-zinc-300 hover:bg-white/10"
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              Upload Image
            </button>
            <button
              type="button"
              disabled={isUploading || !videoFile}
              onClick={() => setThumbnailMode("frame")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 ${
                thumbnailMode === "frame"
                  ? "bg-gradient-to-r from-[#FF1538] to-[#A90020] text-white"
                  : "border border-white/10 bg-[#151515] text-zinc-300 hover:bg-white/10"
              }`}
            >
              <Camera className="h-3.5 w-3.5" />
              Select Video Frame
            </button>
          </div>

          {thumbnailError && (
            <div className="flex items-center gap-2 rounded-xl border border-[#FF1538]/40 bg-[#FF1538]/10 px-3.5 py-2.5 text-xs text-[#FFB3BE]">
              <AlertCircle className="h-4 w-4 shrink-0 text-[#FF4D6A]" />
              <span>{thumbnailError}</span>
            </div>
          )}

          {/* Active Custom/Frame Thumbnail Preview */}
          {thumbnailFile && thumbnailPreviewUrl ? (
            <div className="flex items-center gap-4 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 bg-zinc-50 dark:bg-zinc-900">
              <div className="relative aspect-video w-28 sm:w-40 shrink-0 overflow-hidden rounded-lg bg-black border border-white/10">
                <img
                  src={thumbnailPreviewUrl}
                  alt="Thumbnail preview"
                  data-testid="thumbnail-preview-img"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs sm:text-sm font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                  {thumbnailFile.name}
                </p>
                <p className="text-[11px] text-zinc-400">
                  {(thumbnailFile.size / (1024 * 1024)).toFixed(2)} MB •{" "}
                  {thumbnailMode === "frame" ? "Captured Video Frame" : "Custom Image"}
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isUploading}
                    onClick={() => thumbnailInputRef.current?.click()}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    Replace image
                  </button>
                  <span className="text-zinc-300 dark:text-zinc-700">•</span>
                  <button
                    type="button"
                    disabled={isUploading}
                    onClick={handleRemoveThumbnail}
                    className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    Remove (Use Default)
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div
              onClick={() => thumbnailInputRef.current?.click()}
              className="flex items-center gap-4 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 hover:border-zinc-400 dark:hover:border-zinc-600 p-4 cursor-pointer bg-zinc-50/50 dark:bg-zinc-800/40 transition-colors"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 shrink-0">
                <ImageIcon className="h-6 w-6" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs sm:text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                  {thumbnailMode === "default"
                    ? "Default auto-generated thumbnail active (or click to upload custom)"
                    : "Upload custom thumbnail"}
                </p>
                <p className="text-[11px] text-zinc-400">
                  JPG, JPEG, PNG, WEBP (Max 10MB)
                </p>
              </div>
              <button
                type="button"
                className="rounded-full border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 pointer-events-none"
              >
                Browse
              </button>
            </div>
          )}

          {/* Video Frame Selector Grid (when video is selected) */}
          {videoFile && (
            <div className="space-y-2.5 pt-2 border-t border-white/[0.06]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
                  <Camera className="h-3.5 w-3.5 text-[#FF4D6A]" />
                  Choose a frame from your video
                </p>
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={handleCaptureCurrentVideoFrame}
                  className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-[#1A1A1A] px-3 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-white/10 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="h-3 w-3" />
                  Capture Current Frame
                </button>
              </div>

              {isExtractingFrames && (
                <div className="flex items-center gap-2 text-xs text-zinc-400 py-2">
                  <Loader2 className="h-4 w-4 animate-spin text-[#FF1538]" />
                  <span>Generating video frame previews...</span>
                </div>
              )}

              {frameError && (
                <p className="text-xs text-amber-400">{frameError}</p>
              )}

              {extractedFrames.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {extractedFrames.map((frame, idx) => {
                    const isSelected = selectedFrameId === frame.id && thumbnailMode === "frame";
                    return (
                      <button
                        key={frame.id}
                        type="button"
                        data-testid={`video-frame-option-${idx}`}
                        disabled={isUploading}
                        onClick={() => handleSelectExtractedFrame(frame)}
                        className={`group relative aspect-video overflow-hidden rounded-lg border-2 transition-all cursor-pointer ${
                          isSelected
                            ? "border-[#FF1538] ring-2 ring-[#FF1538]/40"
                            : "border-white/10 hover:border-white/35"
                        }`}
                      >
                        <img
                          src={frame.previewUrl}
                          alt={`Frame ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          {frame.timeSeconds.toFixed(1)}s
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <input
            ref={thumbnailInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/jpg"
            onChange={onThumbnailFileChange}
            className="hidden"
          />
        </div>

        {/* ================= STEP 4: PROGRESS & SUBMIT ================= */}
        {isUploading && (
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 bg-zinc-50 dark:bg-zinc-900/80 shadow-sm animate-in fade-in">
            <div className="flex items-center justify-between text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
              <span className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-red-600" />
                {processingStatus || "Uploading video..."}
              </span>
              <span>{uploadProgress}%</span>
            </div>

            {/* Progress Bar */}
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#151515]">
              <div
                className="h-full bg-gradient-to-r from-[#FF1538] to-[#A90020] transition-all duration-300 rounded-full"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] text-zinc-400">
              Please do not close or refresh this tab while your video is uploading.
            </p>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/[0.08]">
          <Link
            href="/"
            className="rounded-full border border-white/10 px-5 py-2.5 text-xs sm:text-sm font-semibold text-zinc-200 hover:bg-white/[0.06] transition-colors"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={isUploading || !videoFile || !title.trim()}
            className="flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] hover:opacity-90 text-white px-6 py-2.5 text-xs sm:text-sm font-semibold transition-opacity shadow-sm shadow-[#FF1538]/20 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {isUploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Uploading...</span>
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" />
                <span>Publish Video</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

