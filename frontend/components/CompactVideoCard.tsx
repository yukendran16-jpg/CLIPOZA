"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Video } from "@/lib/api";
import { formatDuration, formatViews, formatTimeAgo } from "@/lib/formatters";

interface CompactVideoCardProps {
  video: Video;
}

export default function CompactVideoCard({ video }: CompactVideoCardProps) {
  const [imgError, setImgError] = useState(false);

  const fallbackThumbnail =
    "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=400&q=80";

  return (
    <div className="group flex gap-3 rounded-xl p-1.5 hover:bg-[#121212] transition-colors">
      {/* Thumbnail */}
      <Link
        href={`/watch/${video._id}`}
        className="relative aspect-video w-36 sm:w-40 shrink-0 overflow-hidden rounded-xl bg-[#151515] border border-white/[0.06] shadow-2xs cursor-pointer"
      >
        <img
          src={imgError || !video.thumbnailUrl ? fallbackThumbnail : video.thumbnailUrl}
          alt={video.title}
          loading="lazy"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
        />

        {video.duration > 0 && (
          <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 py-0.5 text-[10px] font-semibold text-white backdrop-blur-2xs">
            {formatDuration(video.duration)}
          </span>
        )}
      </Link>

      {/* Details */}
      <div className="flex flex-col min-w-0 flex-1 justify-start">
        <Link href={`/watch/${video._id}`} className="cursor-pointer">
          <h4
            title={video.title}
            className="line-clamp-2 text-xs sm:text-sm font-semibold leading-tight text-white group-hover:text-[#FF1538] transition-colors"
          >
            {video.title}
          </h4>
        </Link>

        {video.owner?._id ? (
          <Link
            href={`/channel/${video.owner._id}`}
            className="mt-1 text-xs text-[#A1A1AA] font-medium truncate hover:text-white transition-colors w-fit"
          >
            {video.owner?.username ? `@${video.owner.username}` : "CLIPOZA Creator"}
          </Link>
        ) : (
          <p className="mt-1 text-xs text-[#A1A1AA] font-medium truncate">
            {video.owner?.username ? `@${video.owner.username}` : "CLIPOZA Creator"}
          </p>
        )}

        <div className="mt-0.5 flex items-center gap-1 text-[11px] text-[#A1A1AA]">
          <span>{formatViews(video.views)}</span>
          <span>•</span>
          <span>{formatTimeAgo(video.createdAt)}</span>
        </div>
      </div>
    </div>
  );
}

