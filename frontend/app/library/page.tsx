"use client";

import React from "react";
import Link from "next/link";
import {
  Library,
  History,
  ListVideo,
  Clock,
  ThumbsUp,
  Download,
  Crown,
  ChevronRight,
} from "lucide-react";

const LIBRARY_CARDS = [
  {
    title: "Watch History",
    description: "Pick up right where you left off on recently watched videos.",
    href: "/history",
    icon: History,
    accent: "text-rose-400 bg-rose-500/15",
  },
  {
    title: "Downloads",
    description: "View your downloaded videos, remaining daily quota, and retries.",
    href: "/downloads",
    icon: Download,
    accent: "text-[#FF4D6A] bg-[#FF1538]/15",
  },
  {
    title: "Subscription Plans",
    description: "Compare Free, Bronze, Silver, and Gold daily download allowances.",
    href: "/plans",
    icon: Crown,
    accent: "text-amber-300 bg-amber-500/15",
  },
  {
    title: "Playlists",
    description: "Browse and organize your custom video collections.",
    href: "/playlists",
    icon: ListVideo,
    accent: "text-pink-400 bg-pink-500/15",
  },
  {
    title: "Watch Later",
    description: "Videos saved to watch whenever you have time.",
    href: "/playlist/watch-later",
    icon: Clock,
    accent: "text-amber-400 bg-amber-500/15",
  },
  {
    title: "Liked Videos",
    description: "Revisit every video and Short you gave a thumbs up.",
    href: "/playlist/liked",
    icon: ThumbsUp,
    accent: "text-emerald-400 bg-emerald-500/15",
  },
];

export default function LibraryPage() {
  return (
    <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8 py-8 pb-16">
      <div className="mb-8 flex items-center gap-3 border-b border-white/[0.08] pb-4">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FF1538] to-[#A90020] text-white shadow-lg shadow-[#FF1538]/25">
          <Library className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-white">Library</h1>
          <p className="text-xs sm:text-sm text-zinc-400">
            Quick access to your watch history, saved playlists, downloads, and plan.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {LIBRARY_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.href}
              href={card.href}
              className="group flex items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#131313] p-5 transition-all hover:border-[#FF1538]/40 hover:bg-[#191919]"
            >
              <div className="flex items-start gap-4">
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${card.accent}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white group-hover:text-[#FF4D6A] transition-colors">
                    {card.title}
                  </h2>
                  <p className="mt-1 text-xs text-zinc-400 leading-relaxed">
                    {card.description}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500 group-hover:translate-x-1 group-hover:text-white transition-all" />
            </Link>
          );
        })}
      </div>
    </div>
  );
}

