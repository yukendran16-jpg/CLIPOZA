"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Home,
  Flame,
  Tv,
  History,
  Clock,
  ThumbsUp,
  Film,
  ListVideo,
  ChevronRight,
  PlaySquare,
  LayoutDashboard,
  MessageCircle,
  TrendingUp,
  Music2,
  Gamepad2,
  Clapperboard,
  Trophy,
  Radio,
  Library,
  Download,
  Crown,
  CreditCard,
  UserCircle,
  Settings,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ApiError, getUserPlaylists, PlaylistItem } from "@/lib/api";

interface SidebarProps {
  isCollapsed: boolean;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

interface SidebarNavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  isActive?: boolean;
  hoverIconClass: string;
  hoverGlowClass: string;
  activeAccentBarClass?: string;
}

export default function Sidebar({
  isCollapsed,
  isMobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const pathname = usePathname() ?? "";
  const searchParams = useSearchParams();
  const { user, token, isAuthenticated, loading: authLoading } = useAuth();

  // Hydration-safe guard so server HTML and initial client render match identically
  const [isMounted, setIsMounted] = useState<boolean>(false);
  const [customPlaylists, setCustomPlaylists] = useState<PlaylistItem[]>([]);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Fetch user's custom playlists only after hydration AND auth restoration completes
  useEffect(() => {
    if (!isMounted || authLoading || !isAuthenticated || !token) {
      setCustomPlaylists([]);
      return;
    }

    let isSubscribed = true;

    const fetchPlaylists = async () => {
      try {
        const res = await getUserPlaylists(token);
        if (isSubscribed && res.success && Array.isArray(res.playlists)) {
          const custom = res.playlists.filter(
            (p) => !p.isSystem && p.name !== "Watch Later" && !p.isDefaultWatchLater
          );
          setCustomPlaylists(custom);
        }
      } catch (err) {
        if (isSubscribed) {
          setCustomPlaylists([]);
        }
        if (!(err instanceof ApiError && err.isAuthError)) {
          console.warn("Sidebar playlists fetch non-fatal:", err);
        }
      }
    };

    fetchPlaylists();

    return () => {
      isSubscribed = false;
    };
  }, [isMounted, authLoading, isAuthenticated, token, pathname]);

  const activeCategory = isMounted ? searchParams?.get("category") ?? "" : "";
  const activeSearch = isMounted ? searchParams?.get("search") ?? "" : "";

  // Primary navigation items (MAIN)
  const mainItems: SidebarNavItem[] = [
    {
      label: "Home",
      href: "/",
      icon: Home,
      isActive: pathname === "/" && !activeCategory && !activeSearch,
      hoverIconClass: "group-hover:text-[#FF1538]",
      hoverGlowClass: "hover:shadow-[0_0_18px_rgba(255,21,56,0.20)]",
      activeAccentBarClass: "bg-[#FF1538] shadow-[0_0_10px_#FF1538]",
    },
    {
      label: "Shorts",
      href: "/shorts",
      icon: Flame,
      isActive: pathname === "/shorts",
      hoverIconClass: "group-hover:text-orange-400",
      hoverGlowClass: "hover:shadow-[0_0_18px_rgba(251,146,60,0.20)]",
      activeAccentBarClass: "bg-orange-400 shadow-[0_0_10px_#FB923C]",
    },
    {
      label: "Subscriptions",
      href: "/subscriptions",
      icon: Tv,
      isActive: pathname === "/subscriptions",
      hoverIconClass: "group-hover:text-rose-400",
      hoverGlowClass: "hover:shadow-[0_0_18px_rgba(251,113,133,0.18)]",
      activeAccentBarClass: "bg-rose-400 shadow-[0_0_10px_#FB7185]",
    },
  ];

  // Secondary library navigation items
  const rawUserId = user ? user._id || (user as { id?: string }).id || null : null;
  const resolvedUserId =
    isMounted && !authLoading && isAuthenticated ? rawUserId : null;
  const userChannelHref = resolvedUserId ? `/channel/${resolvedUserId}` : "/login";

  const isYourChannelActive = Boolean(
    resolvedUserId &&
      pathname.startsWith("/channel/") &&
      pathname.includes(resolvedUserId)
  );

  const libraryItems: SidebarNavItem[] = [
    {
      label: "Library",
      href: "/library",
      icon: Library,
      isActive: pathname === "/library",
      hoverIconClass: "group-hover:text-rose-400",
      hoverGlowClass: "hover:shadow-[0_0_18px_rgba(255,21,56,0.16)]",
    },
    {
      label: "Downloads",
      href: "/downloads",
      icon: Download,
      isActive: pathname === "/downloads",
      hoverIconClass: "group-hover:text-[#FF1538]",
      hoverGlowClass: "hover:shadow-[0_0_18px_rgba(255,21,56,0.20)]",
    },
    {
      label: "Subscription Plans",
      href: "/plans",
      icon: Crown,
      isActive: pathname === "/plans",
      hoverIconClass: "group-hover:text-amber-300",
      hoverGlowClass: "hover:shadow-[0_0_18px_rgba(251,191,36,0.20)]",
    },
    {
      label: "My Subscription",
      href: "/subscription",
      icon: CreditCard,
      isActive: pathname === "/subscription",
      hoverIconClass: "group-hover:text-emerald-300",
      hoverGlowClass: "hover:shadow-[0_0_18px_rgba(16,185,129,0.20)]",
    },
    {
      label: "History",
      href: "/history",
      icon: History,
      isActive: pathname === "/history",
      hoverIconClass: "group-hover:text-rose-400",
      hoverGlowClass: "hover:shadow-[0_0_18px_rgba(255,21,56,0.16)]",
    },
    {
      label: "Playlists",
      href: "/playlists",
      icon: ListVideo,
      isActive: pathname === "/playlists" || pathname === "/playlist",
      hoverIconClass: "group-hover:text-pink-400",
      hoverGlowClass: "hover:shadow-[0_0_18px_rgba(236,72,153,0.18)]",
    },
    {
      label: "Watch Later",
      href: "/playlist/watch-later",
      icon: Clock,
      isActive: pathname === "/playlist/watch-later",
      hoverIconClass: "group-hover:text-amber-400",
      hoverGlowClass: "hover:shadow-[0_0_18px_rgba(251,191,36,0.16)]",
    },
    {
      label: "Liked Videos",
      href: "/playlist/liked",
      icon: ThumbsUp,
      isActive: pathname === "/playlist/liked",
      hoverIconClass: "group-hover:text-[#FF1538]",
      hoverGlowClass: "hover:shadow-[0_0_18px_rgba(255,21,56,0.18)]",
    },
  ];

  const creatorItems: SidebarNavItem[] = [
    {
      label: "Your Channel",
      href: userChannelHref,
      icon: UserCircle,
      isActive: isYourChannelActive,
      hoverIconClass: "group-hover:text-rose-400",
      hoverGlowClass: "hover:shadow-[0_0_18px_rgba(255,21,56,0.18)]",
    },
    {
      label: "Creator Studio",
      href: "/studio",
      icon: LayoutDashboard,
      isActive: pathname.startsWith("/studio"),
      hoverIconClass: "group-hover:text-purple-400",
      hoverGlowClass: "hover:shadow-[0_0_18px_rgba(192,132,252,0.22)]",
      activeAccentBarClass: "bg-purple-300 shadow-[0_0_10px_#C084FC]",
    },
    {
      label: "Settings",
      href: "/settings",
      icon: Settings,
      isActive: pathname === "/settings",
      hoverIconClass: "group-hover:text-zinc-200",
      hoverGlowClass: "hover:shadow-[0_0_18px_rgba(255,255,255,0.14)]",
    },
    {
      label: "Messages",
      href: "/messages",
      icon: MessageCircle,
      isActive: pathname.startsWith("/messages"),
      hoverIconClass: "group-hover:text-cyan-400",
      hoverGlowClass: "hover:shadow-[0_0_18px_rgba(34,211,238,0.22)]",
      activeAccentBarClass: "bg-cyan-300 shadow-[0_0_10px_#22D3EE]",
    },
  ];

  const exploreItems: SidebarNavItem[] = [
    {
      label: "Trending",
      href: "/",
      icon: TrendingUp,
      isActive: false,
      hoverIconClass: "group-hover:text-[#FF1538]",
      hoverGlowClass: "hover:shadow-[0_0_18px_rgba(255,21,56,0.18)]",
    },
    {
      label: "Music",
      href: "/?category=Music",
      icon: Music2,
      isActive: pathname === "/" && activeCategory === "Music",
      hoverIconClass: "group-hover:text-pink-400",
      hoverGlowClass: "hover:shadow-[0_0_18px_rgba(244,114,182,0.22)]",
      activeAccentBarClass: "bg-pink-300 shadow-[0_0_10px_#F472B6]",
    },
    {
      label: "Gaming",
      href: "/?category=Gaming",
      icon: Gamepad2,
      isActive: pathname === "/" && activeCategory === "Gaming",
      hoverIconClass: "group-hover:text-blue-400",
      hoverGlowClass: "hover:shadow-[0_0_18px_rgba(96,165,250,0.22)]",
      activeAccentBarClass: "bg-blue-300 shadow-[0_0_10px_#60A5FA]",
    },
    {
      label: "Movies",
      href: "/?category=Entertainment",
      icon: Clapperboard,
      isActive: pathname === "/" && activeCategory === "Entertainment",
      hoverIconClass: "group-hover:text-rose-400",
      hoverGlowClass: "hover:shadow-[0_0_18px_rgba(251,113,133,0.18)]",
    },
    {
      label: "Sports",
      href: "/?category=Sports",
      icon: Trophy,
      isActive: pathname === "/" && activeCategory === "Sports",
      hoverIconClass: "group-hover:text-emerald-400",
      hoverGlowClass: "hover:shadow-[0_0_18px_rgba(52,211,153,0.18)]",
    },
    {
      label: "Live",
      href: "/?search=Live",
      icon: Radio,
      isActive: pathname === "/" && activeSearch.toLowerCase() === "live",
      hoverIconClass: "group-hover:text-[#FF1538]",
      hoverGlowClass: "hover:shadow-[0_0_18px_rgba(255,21,56,0.20)]",
    },
  ];

  // Guarantee initial server render and first client render use identical expanded layout
  const effectiveCollapsed = isMounted ? isCollapsed : false;
  const effectiveMobileOpen = isMounted ? isMobileOpen : false;

  const renderExpandedLink = (item: SidebarNavItem, compact = false) => {
    const Icon = item.icon;
    const isActive = Boolean(item.isActive);

    return (
      <Link
        key={item.label}
        href={item.href}
        onClick={onCloseMobile}
        className={`group relative flex items-center gap-3.5 rounded-xl px-3 ${
          compact ? "py-2" : "py-2.5"
        } text-sm font-medium transition-all duration-200 ease-out ${
          isActive
            ? "bg-gradient-to-r from-[#FF1538] via-[#E11D48] to-[#EC4899] font-semibold text-white shadow-[0_0_20px_rgba(255,21,56,0.32)]"
            : `text-[#A1A1AA] hover:translate-x-1 hover:bg-white/[0.06] hover:text-white ${item.hoverGlowClass}`
        }`}
      >
        {isActive && (
          <span
            aria-hidden="true"
            className={`absolute left-1 top-1/2 h-5 w-1 -translate-y-1/2 rounded-full ${
              item.activeAccentBarClass || "bg-white shadow-[0_0_10px_rgba(255,255,255,0.9)]"
            }`}
          />
        )}
        <Icon
          className={`h-5 w-5 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
            isActive ? "text-white" : `text-[#A1A1AA] ${item.hoverIconClass}`
          }`}
        />
        <span className="truncate">{item.label}</span>
      </Link>
    );
  };

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {effectiveMobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs md:hidden transition-opacity"
        />
      )}

      {/* Sidebar Container */}
      <aside
        data-testid="clipoza-sidebar"
        className={`fixed top-14 bottom-0 left-0 z-40 flex flex-col border-r border-white/[0.08] bg-[#0B0B0B]/82 backdrop-blur-xl transition-[width,transform,padding] duration-300 ease-out overflow-y-auto overflow-x-hidden ${
          /* Mobile drawer mode */
          effectiveMobileOpen
            ? "translate-x-0 w-64 shadow-2xl shadow-black/80 md:shadow-none"
            : "-translate-x-full md:translate-x-0"
        } ${
          /* Desktop collapsed vs expanded */
          effectiveCollapsed ? "md:w-[72px] px-1" : "md:w-60 px-3"
        }`}
      >
        {/* Subtle vertical gradient border highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-0 bottom-0 w-px bg-gradient-to-b from-[#FF1538]/40 via-purple-500/20 to-cyan-400/25"
        />

        {/* Collapsed Mode (Desktop Icon-only) */}
        {effectiveCollapsed ? (
          <div className="flex flex-col items-center gap-1 py-3">
            {mainItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className={`group relative flex h-16 w-full flex-col items-center justify-center rounded-xl p-1 text-center transition-all duration-200 ${
                    item.isActive
                      ? "bg-gradient-to-br from-[#FF1538] via-[#E11D48] to-[#EC4899] text-white shadow-[0_0_18px_rgba(255,21,56,0.35)]"
                      : `text-[#A1A1AA] hover:bg-white/[0.06] hover:text-white ${item.hoverGlowClass}`
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 transition-transform duration-200 group-hover:scale-110 ${
                      item.isActive ? "text-white" : item.hoverIconClass
                    }`}
                  />
                  <span className="mt-1.5 text-[10px] font-medium leading-none">
                    {item.label}
                  </span>
                </Link>
              );
            })}

            <div className="my-2 h-[1px] w-8 bg-gradient-to-r from-transparent via-[#FF1538]/40 to-transparent" />

            {/* Collapsed Library Links */}
            <Link
              href="/library"
              className={`group flex h-16 w-full flex-col items-center justify-center rounded-xl p-1 text-center transition-all duration-200 ${
                pathname === "/library"
                  ? "bg-gradient-to-br from-[#FF1538] via-[#E11D48] to-[#EC4899] text-white shadow-[0_0_18px_rgba(255,21,56,0.35)]"
                  : "text-[#A1A1AA] hover:bg-white/[0.06] hover:text-white"
              }`}
            >
              <Library className="h-5 w-5 transition-transform duration-200 group-hover:scale-110 group-hover:text-rose-400" />
              <span className="mt-1.5 text-[10px] font-medium leading-none">
                Library
              </span>
            </Link>

            <Link
              href="/downloads"
              className={`group flex h-16 w-full flex-col items-center justify-center rounded-xl p-1 text-center transition-all duration-200 ${
                pathname === "/downloads"
                  ? "bg-gradient-to-br from-[#FF1538] via-[#E11D48] to-[#EC4899] text-white shadow-[0_0_18px_rgba(255,21,56,0.35)]"
                  : "text-[#A1A1AA] hover:bg-white/[0.06] hover:text-white"
              }`}
            >
              <Download className="h-5 w-5 transition-transform duration-200 group-hover:scale-110 group-hover:text-[#FF1538]" />
              <span className="mt-1.5 text-[10px] font-medium leading-none">
                Downloads
              </span>
            </Link>

            <Link
              href="/plans"
              className={`group flex h-16 w-full flex-col items-center justify-center rounded-xl p-1 text-center transition-all duration-200 ${
                pathname === "/plans"
                  ? "bg-gradient-to-br from-[#FF1538] via-[#E11D48] to-[#EC4899] text-white shadow-[0_0_18px_rgba(255,21,56,0.35)]"
                  : "text-[#A1A1AA] hover:bg-white/[0.06] hover:text-white"
              }`}
            >
              <Crown className="h-5 w-5 transition-transform duration-200 group-hover:scale-110 group-hover:text-amber-300" />
              <span className="mt-1.5 text-[10px] font-medium leading-none">
                Plans
              </span>
            </Link>

            <Link
              href="/studio"
              className={`group flex h-16 w-full flex-col items-center justify-center rounded-xl p-1 text-center transition-all duration-200 ${
                pathname.startsWith("/studio")
                  ? "bg-gradient-to-br from-[#FF1538] via-[#E11D48] to-[#EC4899] text-white shadow-[0_0_18px_rgba(255,21,56,0.35)]"
                  : "text-[#A1A1AA] hover:bg-white/[0.06] hover:text-white hover:shadow-[0_0_16px_rgba(192,132,252,0.20)]"
              }`}
            >
              <LayoutDashboard className="h-5 w-5 transition-transform duration-200 group-hover:scale-110 group-hover:text-purple-400" />
              <span className="mt-1.5 text-[10px] font-medium leading-none">
                Studio
              </span>
            </Link>
          </div>
        ) : (
          /* Expanded Mode (Standard CLIPOZA Sidebar) */
          <div className="flex flex-col py-3">
            {/* MAIN Section */}
            <div className="px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-zinc-400">
              Main
            </div>
            <div className="mt-1 space-y-1">
              {mainItems.map((item) => renderExpandedLink(item))}
            </div>

            <div className="my-3 h-px bg-gradient-to-r from-[#FF1538]/40 via-purple-500/20 to-transparent" />

            {/* LIBRARY Section */}
            <div className="flex items-center justify-between px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-zinc-300">
              <span className="bg-gradient-to-r from-white to-zinc-400 bg-clip-text text-transparent">
                Library
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-[#FF4D6A]" />
            </div>

            <div className="mt-1 space-y-1">
              {libraryItems.map((item) => renderExpandedLink(item))}
            </div>

            <div className="my-3 h-px bg-gradient-to-r from-pink-500/35 via-cyan-400/20 to-transparent" />

            {/* EXPLORE & CREATOR Section */}
            <div className="flex items-center justify-between px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-zinc-300">
              <span className="bg-gradient-to-r from-white to-zinc-400 bg-clip-text text-transparent">
                Explore &amp; Creator
              </span>
            </div>
            <div className="mt-1 space-y-1">
              {creatorItems.map((item) => renderExpandedLink(item, true))}
              {exploreItems.map((item) => renderExpandedLink(item, true))}
            </div>

            {/* Custom User Playlists Sub-List (rendered after hydration + auth check when authenticated) */}
            {isMounted && !authLoading && isAuthenticated && customPlaylists.length > 0 && (
              <>
                <div className="my-3 h-px bg-gradient-to-r from-[#FF1538]/35 via-purple-500/20 to-transparent" />
                <div className="px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-zinc-300 flex items-center justify-between">
                  <span className="bg-gradient-to-r from-white to-zinc-400 bg-clip-text text-transparent">
                    Your Playlists
                  </span>
                  <span className="text-[10px] text-zinc-400">{customPlaylists.length}</span>
                </div>
                <div className="mt-1 space-y-0.5">
                  {customPlaylists.slice(0, 8).map((pl) => {
                    const isPlActive = pathname === `/playlist/${pl._id}`;
                    return (
                      <Link
                        key={pl._id}
                        href={`/playlist/${pl._id}`}
                        onClick={onCloseMobile}
                        className={`group relative flex items-center gap-3.5 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-200 ${
                          isPlActive
                            ? "bg-gradient-to-r from-[#FF1538] via-[#E11D48] to-[#EC4899] font-semibold text-white shadow-[0_0_20px_rgba(255,21,56,0.32)]"
                            : "text-[#A1A1AA] hover:translate-x-1 hover:bg-white/[0.06] hover:text-white"
                        }`}
                      >
                        <PlaySquare
                          className={`h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                            isPlActive ? "text-white" : "text-[#A1A1AA] group-hover:text-pink-400"
                          }`}
                        />
                        <span className="truncate">{pl.name}</span>
                      </Link>
                    );
                  })}
                  {customPlaylists.length > 8 && (
                    <Link
                      href="/playlists"
                      onClick={onCloseMobile}
                      className="block px-3 py-1.5 text-xs font-semibold text-[#FF1538] hover:underline"
                    >
                      Show all ({customPlaylists.length})
                    </Link>
                  )}
                </div>
              </>
            )}

            <div className="my-3 h-px bg-gradient-to-r from-white/15 to-transparent" />

            {/* Footer / Copyright info */}
            <div className="px-3 pt-2 text-[11px] text-[#A1A1AA] space-y-1">
              <p>About Press Copyright Contact us Creators Developers</p>
              <p className="font-semibold text-white">CLIPOZA</p>
              <p className="mt-0.5 text-[11px] text-[#FF1538]">Watch. Explore. Enjoy.</p>
              <p className="mt-1">© 2026 CLIPOZA</p>
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
