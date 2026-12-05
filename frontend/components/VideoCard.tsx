"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Video } from "@/lib/api";
import { formatDuration, formatViews, formatTimeAgo } from "@/lib/formatters";

interface VideoCardProps {
  video: Video;
}

export default function VideoCard({ video }: VideoCardProps) {
  const [imgError, setImgError] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  // Fallback placeholder thumbnail
  const fallbackThumbnail =
    "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=640&q=80";

  // Fallback placeholder avatar
  const fallbackAvatar =
    "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=100&q=80";

  const channelName = video.owner?.username || "CLIPOZA Creator";

  return (
    <div className="group flex flex-col gap-3 cursor-pointer">
      {/* Clickable Thumbnail with Duration Badge */}
      <Link
        href={`/watch/${video._id}`}
        className="relative aspect-video w-full overflow-hidden rounded-2xl bg-[#242631] border border-white/[0.06] shadow-xs"
      >
        <img
          src={imgError || !video.thumbnailUrl ? fallbackThumbnail : video.thumbnailUrl}
          alt={video.title}
          loading="lazy"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
        />

        {/* Video Duration Badge */}
        {video.duration > 0 && (
          <span className="absolute bottom-2 right-2 rounded-md bg-black/80 px-1.5 py-0.5 text-xs font-semibold tracking-wide text-white backdrop-blur-xs">
            {formatDuration(video.duration)}
          </span>
        )}
      </Link>

      {/* Video Metadata (Avatar + Details) */}
      <div className="flex gap-3 px-0.5">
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
            alt={channelName}
            onError={() => setAvatarError(true)}
            className="h-9 w-9 rounded-full object-cover border border-white/15 hover:opacity-90 transition-opacity"
          />
        </Link>

        {/* Title, Channel Name, Views & Date */}
        <div className="flex flex-col min-w-0 flex-1">
          <Link href={`/watch/${video._id}`}>
            <h3
              title={video.title}
              className="line-clamp-2 text-sm font-semibold leading-snug text-white group-hover:text-[#8B5CF6] transition-colors"
            >
              {video.title}
            </h3>
          </Link>

          {video.owner?._id ? (
            <Link
              href={`/channel/${video.owner._id}`}
              onClick={(e) => e.stopPropagation()}
              className="mt-1 text-xs text-[#A1A1AA] font-medium truncate hover:text-white transition-colors inline-block w-fit"
            >
              {video.owner?.username ? `@${video.owner.username}` : channelName}
            </Link>
          ) : (
            <p className="mt-1 text-xs text-[#A1A1AA] font-medium truncate">
              {video.owner?.username ? `@${video.owner.username}` : channelName}
            </p>
          )}

          <div className="flex items-center gap-1.5 text-xs text-[#A1A1AA] mt-0.5">
            <span>{formatViews(video.views)}</span>
            <span>•</span>
            <span>{formatTimeAgo(video.createdAt)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

