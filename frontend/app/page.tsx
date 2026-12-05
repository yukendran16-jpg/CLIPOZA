"use client";

import React, { Suspense, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { getVideos, searchUsers, PublicUserSearchItem, Video } from "@/lib/api";
import VideoCard from "@/components/VideoCard";
import { AlertCircle, Film, RefreshCw, UploadCloud, Search, X, Users } from "lucide-react";

const CATEGORIES = [
  "All",
  "Technology",
  "Gaming",
  "Education",
  "Music",
  "Sports",
  "Entertainment",
  "News",
  "Comedy",
  "Science"
];

function HomeFeedSkeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-4 gap-x-4 gap-y-8">
      {Array.from({ length: 8 }).map((_, idx) => (
        <div key={idx} className="flex flex-col gap-3 animate-pulse">
          <div className="aspect-video w-full rounded-2xl bg-[#242631]" />
          <div className="flex gap-3 px-1">
            <div className="h-9 w-9 rounded-full bg-[#242631] shrink-0" />
            <div className="flex flex-col gap-2 flex-1 pt-1">
              <div className="h-4 w-5/6 rounded bg-[#242631]" />
              <div className="h-3 w-1/2 rounded bg-[#242631]" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function HomeFeedContent() {
  const searchParams = useSearchParams();
  const searchQuery = searchParams.get("search") || "";

  const [videos, setVideos] = useState<Video[]>([]);
  const [matchedUsers, setMatchedUsers] = useState<PublicUserSearchItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const fetchVideoFeed = async (category: string, search: string) => {
    setLoading(true);
    setError(null);

    try {
      const [data, userData] = await Promise.all([
        getVideos({
          category: category !== "All" ? category : undefined,
          search: search || undefined
        }),
        search.trim()
          ? searchUsers(search).catch(() => ({ success: true, users: [] }))
          : Promise.resolve({ success: true, users: [] as PublicUserSearchItem[] })
      ]);

      startTransition(() => {
        setVideos(data.videos || []);
        setMatchedUsers(userData.users || []);
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to connect to the video service. Please make sure the backend is running."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVideoFeed(selectedCategory, searchQuery);
  }, [selectedCategory, searchQuery]);

  return (
    <div className="flex flex-col min-h-full pb-16">
      {/* 1. Category Filter Chips (Sticky under Navbar) */}
      <div className="sticky top-14 z-20 flex w-full items-center gap-2.5 overflow-x-auto bg-[#111318]/95 px-4 sm:px-6 py-3 backdrop-blur-md border-b border-white/[0.08] scrollbar-none">
        {CATEGORIES.map((category) => {
          const isSelected = selectedCategory === category;
          return (
            <button
              key={category}
              onClick={() => setSelectedCategory(category)}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-all ${isSelected
                  ? "bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] text-white shadow-sm shadow-[#8B5CF6]/20"
                  : "bg-[#242631] text-[#A1A1AA] hover:bg-white/10 hover:text-white border border-white/[0.06]"
                }`}
            >
              {category}
            </button>
          );
        })}
      </div>

      {/* 2. Main Video Feed Container */}
      <div className="flex-1 px-4 sm:px-6 pt-6">
        {/* Search Results Indicator */}
        {searchQuery && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-white">
                Results for:{" "}
                <span className="text-[#8B5CF6] font-extrabold">&quot;{searchQuery}&quot;</span>
              </h2>
              {!loading && !error && (
                <p className="mt-0.5 text-xs text-[#A1A1AA]">
                  {videos.length} {videos.length === 1 ? "video found" : "videos found"}
                  {selectedCategory !== "All" && ` in ${selectedCategory}`}
                </p>
              )}
            </div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#242631] px-3.5 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10 transition-colors"
            >
              <X className="h-3.5 w-3.5" />
              <span>Clear search</span>
            </Link>
          </div>
        )}

        {/* State A: Loading Skeletons */}
        {loading && <HomeFeedSkeleton />}

        {/* State B: Error Alert */}
        {!loading && error && (
          <div className="mx-auto my-16 max-w-lg rounded-2xl border border-red-200 bg-red-50/50 p-6 text-center dark:border-red-900/50 dark:bg-red-950/20 shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-900/50 dark:text-red-400">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Failed to Load Videos
            </h3>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              {error}
            </p>
            <button
              onClick={() => fetchVideoFeed(selectedCategory, searchQuery)}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-red-600 px-5 py-2 text-sm font-medium text-white hover:bg-red-700 transition-colors shadow-sm"
            >
              <RefreshCw className="h-4 w-4" />
              Try Again
            </button>
          </div>
        )}

        {/* State C: Empty State (No videos or channels found) */}
        {!loading && !error && videos.length === 0 && matchedUsers.length === 0 && (
          searchQuery ? (
            /* Dedicated Search Empty State */
            <div className="mx-auto my-20 flex max-w-md flex-col items-center justify-center text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#242631] text-[#8B5CF6] mb-2">
                <Search className="h-8 w-8 text-[#8B5CF6]" />
              </div>
              <h3 className="mt-4 text-lg font-bold text-white">
                No results found
              </h3>
              <p className="mt-1 text-sm text-[#A1A1AA] max-w-sm">
                No videos matched &quot;{searchQuery}&quot;. Try different keywords or check for spelling errors.
              </p>
              <div className="mt-6 flex items-center gap-3">
                <Link
                  href="/"
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] text-white px-5 py-2.5 text-sm font-semibold hover:opacity-90 transition-opacity shadow-sm shadow-[#8B5CF6]/20"
                >
                  Clear Search
                </Link>
                <Link
                  href="/upload"
                  className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#242631] px-5 py-2.5 text-sm font-semibold text-zinc-200 hover:bg-white/10 transition-colors"
                >
                  <UploadCloud className="h-4 w-4" />
                  <span>Upload a Video</span>
                </Link>
              </div>
            </div>
          ) : (
            /* Standard Homepage Empty State */
            <div className="mx-auto my-20 flex max-w-md flex-col items-center justify-center text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#242631] text-[#8B5CF6]">
                <Film className="h-8 w-8" />
              </div>
              <h3 className="mt-4 text-lg font-bold text-zinc-900 dark:text-zinc-100">
                No videos found
              </h3>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400 max-w-sm">
                {selectedCategory !== "All"
                  ? `There are no videos under the "${selectedCategory}" category yet.`
                  : "Be the first creator to share a video on your platform!"}
              </p>
              <Link
                href="/upload"
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 transition-opacity shadow-sm shadow-[#8B5CF6]/20"
              >
                <UploadCloud className="h-4 w-4" />
                <span>Upload a Video</span>
              </Link>
            </div>
          )
        )}

        {/* Matched Channels Section (User Search by @username) */}
        {!loading && !error && searchQuery && matchedUsers.length > 0 && (
          <section className="mb-8">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#A1A1AA]">
              <Users className="h-4 w-4 text-[#8B5CF6]" />
              <span>Channels matching &quot;{searchQuery}&quot;</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {matchedUsers.map((creator) => (
                <Link
                  key={creator._id}
                  href={`/channel/${creator._id}`}
                  className="flex items-center gap-3.5 rounded-2xl border border-white/[0.08] bg-[#1C1F29] p-3.5 hover:border-[#8B5CF6]/50 hover:bg-[#242631] transition-colors"
                >
                  <img
                    src={
                      creator.avatar ||
                      "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=100&q=80"
                    }
                    alt={creator.username}
                    className="h-12 w-12 shrink-0 rounded-full object-cover border border-white/15"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-white">
                      {creator.displayName || creator.username}
                    </p>
                    <p className="truncate text-xs font-semibold text-[#8B5CF6]">
                      @{creator.username}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#A1A1AA]">
                      {creator.subscribersCount || 0}{" "}
                      {(creator.subscribersCount || 0) === 1 ? "subscriber" : "subscribers"}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* State D: Populated Video Grid */}
        {!loading && !error && videos.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-4 gap-x-4 gap-y-8">
            {videos.map((video) => (
              <VideoCard key={video._id} video={video} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="p-6">
          <HomeFeedSkeleton />
        </div>
      }
    >
      <HomeFeedContent />
    </Suspense>
  );
}
