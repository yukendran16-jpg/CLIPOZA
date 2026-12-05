"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bookmark, Check, MoreVertical, Share2, User } from "lucide-react";
import { Video } from "@/lib/api";
import { formatDuration, formatViews, formatTimeAgo } from "@/lib/formatters";
import SaveToPlaylistModal from "@/components/SaveToPlaylistModal";

interface VideoCardProps {
  video: Video;
}

export default function VideoCard({ video }: VideoCardProps) {
  const [imgError, setImgError] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [menuOpen]);

  // Fallback placeholder thumbnail
  const fallbackThumbnail =
    "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=640&q=80";

  // Fallback placeholder avatar
  const fallbackAvatar =
    "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=100&q=80";

  const displayName = video.owner?.displayName || video.owner?.username || "CLIPOZA Creator";
  const handle = video.owner?.username ? `@${video.owner.username}` : "";

  const handleCopyLink = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}/watch/${video._id}`
        : `/watch/${video._id}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => {
      setCopied(false);
      setMenuOpen(false);
    }, 1000);
  };

  return (
    <>
      <div className="group flex flex-col gap-3 rounded-2xl bg-[#151515]/95 border border-white/[0.06] p-2.5 hover:border-[#FF1538]/45 hover:bg-[#191919] hover:shadow-[0_0_24px_rgba(255,21,56,0.14),0_0_32px_rgba(147,51,234,0.10)] transition-all duration-300 shadow-sm">
        {/* Clickable Thumbnail with Duration Badge */}
        <Link
          href={`/watch/${video._id}`}
          className="relative aspect-video w-full overflow-hidden rounded-xl bg-[#0B0B0B] border border-white/[0.06]"
        >
          <img
            src={imgError || !video.thumbnailUrl ? fallbackThumbnail : video.thumbnailUrl}
            alt={video.title}
            loading="lazy"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />

          {/* Subtle gradient accent on hover (no particles over thumbnail) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#FF1538]/15 via-transparent to-purple-500/15 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
          />

          {/* Video Duration Badge */}
          {video.duration > 0 && (
            <span className="absolute bottom-2 right-2 rounded-md bg-black/85 px-1.5 py-0.5 text-[11px] font-semibold tracking-wide text-white border border-white/10">
              {formatDuration(video.duration)}
            </span>
          )}
        </Link>

        {/* Video Metadata (Avatar + Details + 3-dot Menu) */}
        <div className="flex gap-2.5 px-0.5 pb-1 relative">
          {/* Creator Channel Avatar */}
          <Link
            href={video.owner?._id ? `/channel/${video.owner._id}` : `/watch/${video._id}`}
            onClick={(e) => e.stopPropagation()}
            className="shrink-0"
          >
            <img
              src={
                avatarError || !video.owner?.avatar
                  ? fallbackAvatar
                  : video.owner.avatar
              }
              alt={displayName}
              onError={() => setAvatarError(true)}
              className="h-9 w-9 rounded-full object-cover border border-white/15 hover:border-[#FF1538]/60 transition-colors"
            />
          </Link>

          {/* Title, Creator Display Name & @username, Views & Date */}
          <div className="flex flex-col min-w-0 flex-1">
            <Link href={`/watch/${video._id}`}>
              <h3
                title={video.title}
                className="line-clamp-2 text-sm font-semibold leading-snug text-white group-hover:text-[#FF4D6A] transition-colors"
              >
                {video.title}
              </h3>
            </Link>

            {video.owner?._id ? (
              <Link
                href={`/channel/${video.owner._id}`}
                onClick={(e) => e.stopPropagation()}
                className="mt-1 flex items-center gap-1.5 text-xs truncate w-fit group/creator"
              >
                <span className="font-medium text-zinc-300 group-hover/creator:text-white truncate">
                  {displayName}
                </span>
                {handle && displayName !== video.owner?.username && (
                  <span className="text-[#FF4D6A] truncate">{handle}</span>
                )}
                {handle && displayName === video.owner?.username && (
                  <span className="text-[#A1A1AA] group-hover/creator:text-white truncate">
                    {handle}
                  </span>
                )}
              </Link>
            ) : (
              <p className="mt-1 text-xs text-[#A1A1AA] font-medium truncate">
                {handle || displayName}
              </p>
            )}

            <div className="flex items-center gap-1.5 text-xs text-[#A1A1AA] mt-0.5">
              <span>{formatViews(video.views)}</span>
              <span>•</span>
              <span>{formatTimeAgo(video.createdAt)}</span>
            </div>
          </div>

          {/* Three-dot Action Menu */}
          <div className="relative shrink-0" ref={menuRef}>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setMenuOpen((prev) => !prev);
              }}
              aria-label="Video options"
              className="flex h-7 w-7 items-center justify-center rounded-full text-[#A1A1AA] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <MoreVertical className="h-4 w-4" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 bottom-8 z-30 w-44 rounded-xl border border-white/10 bg-[#1A1A1A] py-1 shadow-2xl">
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setMenuOpen(false);
                    setSaveModalOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-zinc-200 hover:bg-white/[0.08] hover:text-white cursor-pointer"
                >
                  <Bookmark className="h-3.5 w-3.5 text-[#FF1538]" />
                  <span>Save to playlist</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-zinc-200 hover:bg-white/[0.08] hover:text-white cursor-pointer"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Share2 className="h-3.5 w-3.5 text-[#A1A1AA]" />
                  )}
                  <span>{copied ? "Link copied!" : "Copy video link"}</span>
                </button>
                {video.owner?._id && (
                  <Link
                    href={`/channel/${video.owner._id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-zinc-200 hover:bg-white/[0.08] hover:text-white"
                  >
                    <User className="h-3.5 w-3.5 text-[#A1A1AA]" />
                    <span>Go to channel</span>
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {saveModalOpen && (
        <SaveToPlaylistModal
          isOpen={saveModalOpen}
          videoId={video._id}
          onClose={() => setSaveModalOpen(false)}
        />
      )}
    </>
  );
}

