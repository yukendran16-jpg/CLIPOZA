"use client";

import React, { Suspense, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  getSubscriptionsFeed,
  getVideos,
  searchUsers,
  PublicUserSearchItem,
  Video,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import VideoCard from "@/components/VideoCard";
import {
  AlertCircle,
  Compass,
  Film,
  LogIn,
  RefreshCw,
  UploadCloud,
  Search,
  X,
  Users,
  Play,
  Flame,
  Sparkles,
  Tv,
} from "lucide-react";

const CATEGORIES = [
  "All",
  "Subscriptions",
  "Gaming",
  "Music",
  "Live",
  "Action-adventure games",
  "Recently uploaded",
  "Watched",
  "New to you",
  "Mixes",
  "Comedy",
  "Technology",
  "Sports",
  "Education",
  "Entertainment",
  "News",
  "Science"
];

const BACKEND_CATEGORY_MAP: Record<string, string | undefined> = {
  All: undefined,
  Subscriptions: undefined,
  Gaming: "Gaming",
  Music: "Music",
  Live: undefined,
  "Action-adventure games": "Gaming",
  "Recently uploaded": undefined,
  Watched: undefined,
  "New to you": undefined,
  Mixes: "Music",
  Comedy: "Comedy",
  Technology: "Technology",
  Sports: "Sports",
  Education: "Education",
  Entertainment: "Entertainment",
  News: "News",
  Science: "Science"
};

const HERO_SLIDES = [
  {
    badge: "STREAMING NOW",
    title: "CLIPOZA",
    tagline: "Watch. Explore. Enjoy.",
    description: "Discover trending creators, high-definition videos, and instant Shorts in a sleek dark cinema experience.",
    ctaLabel: "Watch Shorts",
    ctaHref: "/shorts",
  },
  {
    badge: "CREATOR STUDIO",
    title: "CLIPOZA",
    tagline: "Create. Share. Inspire.",
    description: "Upload widescreen videos or vertical 9:16 Shorts and track real-time analytics in Creator Studio.",
    ctaLabel: "Upload Video",
    ctaHref: "/upload",
  },
  {
    badge: "DIRECT MESSAGES",
    title: "CLIPOZA",
    tagline: "Connect. Chat. Grow.",
    description: "Follow your favorite @creators and message them directly in real time.",
    ctaLabel: "Open Messages",
    ctaHref: "/messages",
  }
];

function HomeFeedSkeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-4 gap-x-4 gap-y-8">
      {Array.from({ length: 8 }).map((_, idx) => (
        <div key={idx} className="flex flex-col gap-3 animate-pulse">
          <div className="aspect-video w-full rounded-2xl bg-[#151515]" />
          <div className="flex gap-3 px-1">
            <div className="h-9 w-9 rounded-full bg-[#151515] shrink-0" />
            <div className="flex flex-col gap-2 flex-1 pt-1">
              <div className="h-4 w-5/6 rounded bg-[#151515]" />
              <div className="h-3 w-1/2 rounded bg-[#151515]" />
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
  const urlCategory = searchParams.get("category") || "";
  const { token, isAuthenticated, loading: authLoading } = useAuth();

  const [videos, setVideos] = useState<Video[]>([]);
  const [subVideos, setSubVideos] = useState<Video[]>([]);
  const [matchedUsers, setMatchedUsers] = useState<PublicUserSearchItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState(urlCategory || "All");
  const [heroSlide, setHeroSlide] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  useEffect(() => {
    if (urlCategory && CATEGORIES.includes(urlCategory)) {
      setSelectedCategory(urlCategory);
    } else if (!urlCategory) {
      setSelectedCategory("All");
    }
  }, [urlCategory]);

  const deduplicateVideos = (list: Video[]): Video[] => {
    const seen = new Set<string>();
    return list.filter((v) => {
      if (!v?._id || seen.has(v._id)) return false;
      seen.add(v._id);
      return true;
    });
  };

  const fetchVideoFeed = async (category: string, search: string) => {
    setLoading(true);
    setError(null);

    try {
      if (category === "Subscriptions" && !search) {
        if (!isAuthenticated || !token) {
          startTransition(() => {
            setVideos([]);
            setSubVideos([]);
            setMatchedUsers([]);
          });
          return;
        }
        const feedRes = await getSubscriptionsFeed(token, 1, 20, "all");
        const deduped = deduplicateVideos(feedRes.videos || []);
        startTransition(() => {
          setVideos(deduped);
          setSubVideos([]);
          setMatchedUsers([]);
        });
        return;
      }

      const mappedCategory = BACKEND_CATEGORY_MAP[category];
      const [data, userData, subData] = await Promise.all([
        getVideos({
          category: mappedCategory,
          search: search || undefined
        }),
        search.trim()
          ? searchUsers(search).catch(() => ({ success: true, users: [] }))
          : Promise.resolve({ success: true, users: [] as PublicUserSearchItem[] }),
        category === "All" && !search.trim() && isAuthenticated && token
          ? getSubscriptionsFeed(token, 1, 4, "all").catch(() => ({ success: true, videos: [] as Video[] }))
          : Promise.resolve({ success: true, videos: [] as Video[] })
      ]);

      const recentSubs = deduplicateVideos(subData.videos || []);
      const subIdSet = new Set(recentSubs.map((v) => v._id));
      const mainVideos = deduplicateVideos(data.videos || []).filter(
        (v) => !subIdSet.has(v._id)
      );

      startTransition(() => {
        setSubVideos(recentSubs);
        setVideos(mainVideos);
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
    if (!authLoading) {
      fetchVideoFeed(selectedCategory, searchQuery);
    }
  }, [selectedCategory, searchQuery, authLoading, isAuthenticated, token]);

  const activeSlide = HERO_SLIDES[heroSlide] || HERO_SLIDES[0];

  return (
    <div className="flex flex-col min-h-full pb-16">
      {/* 1. Category Filter Chips (Sticky under Navbar) */}
      <div className="sticky top-14 z-20 flex w-full items-center gap-2.5 overflow-x-auto bg-[#080808]/95 px-4 sm:px-6 py-3 backdrop-blur-md border-b border-white/[0.08] scrollbar-none">
        {CATEGORIES.map((category) => {
          const isSelected = selectedCategory === category;
          return (
            <button
              key={category}
              onClick={() => setSelectedCategory(category)}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-all cursor-pointer ${
                isSelected
                  ? "bg-white text-black font-semibold shadow-sm"
                  : "bg-[#1A1A1A] text-white hover:bg-[#262626] border border-white/[0.06]"
              }`}
            >
              {category}
            </button>
          );
        })}
      </div>

      {/* 2. Main Video Feed Container */}
      <div className="flex-1 px-4 sm:px-6 pt-5">
        {/* Promotional Hero Banner */}
        {!searchQuery && (
          <section className="relative mb-7 overflow-hidden rounded-3xl border border-white/[0.08] bg-gradient-to-br from-[#080808] via-[#1C040A] to-[#3B0613] p-6 sm:p-8 lg:p-10 shadow-2xl">
            {/* Subtle Neon-Red Light Streaks & CSS Glow */}
            <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-[#FF1538]/20 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 left-1/4 h-56 w-56 rounded-full bg-[#A90020]/25 blur-3xl" />
            <div className="pointer-events-none absolute inset-y-0 right-10 w-px rotate-12 bg-gradient-to-b from-transparent via-[#FF1538]/40 to-transparent" />
            <div className="pointer-events-none absolute inset-y-0 right-28 w-px rotate-12 bg-gradient-to-b from-transparent via-[#FF1538]/20 to-transparent" />

            <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="max-w-xl space-y-3">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FF1538]/40 bg-[#FF1538]/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#FF4D6A]">
                  <Sparkles className="h-3 w-3" />
                  {activeSlide.badge}
                </span>
                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white">
                  {activeSlide.title}
                </h1>
                <p className="text-base sm:text-lg font-semibold text-zinc-200">
                  {activeSlide.tagline}
                </p>
                <p className="text-xs sm:text-sm text-[#A1A1AA] max-w-md leading-relaxed">
                  {activeSlide.description}
                </p>
                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <Link
                    href={activeSlide.ctaHref}
                    className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-[#FF1538]/25 hover:opacity-95 transition-opacity"
                  >
                    <Play className="h-4 w-4 fill-white" />
                    <span>{activeSlide.ctaLabel}</span>
                  </Link>
                  <Link
                    href="/shorts"
                    className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/40 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
                  >
                    <Flame className="h-4 w-4 text-[#FF1538]" />
                    <span>Trending Shorts</span>
                  </Link>
                </div>
              </div>

              {/* Stylized Right Play Visual */}
              <div className="hidden sm:flex items-center justify-center shrink-0 pr-2 lg:pr-6">
                <div className="relative flex h-36 w-56 lg:h-44 lg:w-68 items-center justify-center rounded-2xl border border-[#FF1538]/30 bg-black/60 shadow-2xl shadow-[#FF1538]/15 backdrop-blur-sm">
                  <div className="absolute inset-2 rounded-xl border border-white/[0.06] bg-gradient-to-tr from-[#151515] to-[#26060D]" />
                  <div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FF1538] to-[#A90020] shadow-lg shadow-[#FF1538]/40">
                    <Play className="h-8 w-8 fill-white text-white translate-x-0.5" />
                  </div>
                </div>
              </div>
            </div>

            {/* Carousel Indicators */}
            <div className="relative z-10 mt-6 flex items-center gap-2">
              {HERO_SLIDES.map((s, idx) => (
                <button
                  key={s.badge}
                  type="button"
                  onClick={() => setHeroSlide(idx)}
                  aria-label={`Hero slide ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    heroSlide === idx
                      ? "w-8 bg-[#FF1538]"
                      : "w-2 bg-white/25 hover:bg-white/50"
                  }`}
                />
              ))}
            </div>
          </section>
        )}
        {/* Search Results Indicator */}
        {searchQuery && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-white">
                Results for:{" "}
                <span className="text-[#FF1538] font-extrabold">&quot;{searchQuery}&quot;</span>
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
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#151515] px-3.5 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10 transition-colors"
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
        {!loading && !error && videos.length === 0 && subVideos.length === 0 && matchedUsers.length === 0 && (
          selectedCategory === "Subscriptions" && !searchQuery ? (
            !isAuthenticated ? (
              <div className="mx-auto my-16 flex max-w-md flex-col items-center justify-center rounded-3xl border border-white/[0.08] bg-[#121212] p-8 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FF1538]/15 text-[#FF4D6A]">
                  <Tv className="h-7 w-7" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-white">
                  Sign in for your Subscriptions feed
                </h3>
                <p className="mt-1 text-xs sm:text-sm text-[#A1A1AA]">
                  Follow your favorite creators and see their latest uploads right here.
                </p>
                <div className="mt-5 flex items-center gap-3">
                  <Link
                    href="/login?redirect=/?category=Subscriptions"
                    className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] px-5 py-2.5 text-sm font-semibold text-white"
                  >
                    <LogIn className="h-4 w-4" />
                    Sign In
                  </Link>
                  <button
                    type="button"
                    onClick={() => setSelectedCategory("All")}
                    className="rounded-full border border-white/10 bg-[#1A1A1A] px-5 py-2.5 text-sm font-semibold text-zinc-200 hover:bg-white/10 cursor-pointer"
                  >
                    Discover Creators
                  </button>
                </div>
              </div>
            ) : (
              <div
                data-testid="discover-creators-empty"
                className="mx-auto my-16 flex max-w-md flex-col items-center justify-center rounded-3xl border border-white/[0.08] bg-[#121212] p-8 text-center"
              >
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FF1538]/15 text-[#FF4D6A]">
                  <Compass className="h-7 w-7" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-white">
                  Discover Creators
                </h3>
                <p className="mt-1 text-xs sm:text-sm text-[#A1A1AA]">
                  You haven&apos;t subscribed to any channels yet. Explore trending videos and subscribe to creators to build your feed.
                </p>
                <div className="mt-5 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory("All")}
                    className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
                  >
                    <Compass className="h-4 w-4" />
                    Browse All Videos
                  </button>
                  <Link
                    href="/subscriptions"
                    className="rounded-full border border-white/10 bg-[#1A1A1A] px-5 py-2.5 text-sm font-semibold text-zinc-200 hover:bg-white/10"
                  >
                    Subscriptions Hub
                  </Link>
                </div>
              </div>
            )
          ) : searchQuery ? (
            /* Dedicated Search Empty State */
            <div className="mx-auto my-20 flex max-w-md flex-col items-center justify-center text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#151515] text-[#FF1538] mb-2">
                <Search className="h-8 w-8 text-[#FF1538]" />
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
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] text-white px-5 py-2.5 text-sm font-semibold hover:opacity-90 transition-opacity shadow-sm shadow-[#FF1538]/20"
                >
                  Clear Search
                </Link>
                <Link
                  href="/upload"
                  className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#151515] px-5 py-2.5 text-sm font-semibold text-zinc-200 hover:bg-white/10 transition-colors"
                >
                  <UploadCloud className="h-4 w-4" />
                  <span>Upload a Video</span>
                </Link>
              </div>
            </div>
          ) : (
            /* Standard Homepage Empty State */
            <div className="mx-auto my-20 flex max-w-md flex-col items-center justify-center text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#151515] text-[#FF1538]">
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
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 transition-opacity shadow-sm shadow-[#FF1538]/20"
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
              <Users className="h-4 w-4 text-[#FF1538]" />
              <span>Channels matching &quot;{searchQuery}&quot;</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {matchedUsers.map((creator) => (
                <Link
                  key={creator._id}
                  href={`/channel/${creator._id}`}
                  className="flex items-center gap-3.5 rounded-2xl border border-white/[0.08] bg-[#121212] p-3.5 hover:border-[#FF1538]/50 hover:bg-[#151515] transition-colors"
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
                    <p className="truncate text-xs font-semibold text-[#FF1538]">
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

        {/* From Your Subscriptions Strip (Home "All" view for logged-in users) */}
        {!loading && !error && selectedCategory === "All" && !searchQuery && subVideos.length > 0 && (
          <section className="mb-9" data-testid="home-subscriptions-strip">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base sm:text-lg font-bold text-white">
                <Tv className="h-4 w-4 text-[#FF1538]" />
                <span>From Your Subscriptions</span>
              </h2>
              <Link
                href="/subscriptions"
                className="text-xs font-semibold text-[#FF4D6A] hover:underline"
              >
                View all →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-8">
              {subVideos.map((video) => (
                <VideoCard key={video._id} video={video} />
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
