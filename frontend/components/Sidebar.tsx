"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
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
  MessageCircle
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ApiError, getUserPlaylists, PlaylistItem } from "@/lib/api";

interface SidebarProps {
  isCollapsed: boolean;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

export default function Sidebar({
  isCollapsed,
  isMobileOpen,
  onCloseMobile
}: SidebarProps) {
  const pathname = usePathname() ?? "";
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
          // Exclude default watch later which is already accessible in library items
          const custom = res.playlists.filter(
            (p) => !p.isSystem && p.name !== "Watch Later" && !p.isDefaultWatchLater
          );
          setCustomPlaylists(custom);
        }
      } catch (err) {
        if (isSubscribed) {
          setCustomPlaylists([]);
        }
        // AuthContext handles 401 token cleanup via centralized event; avoid console noise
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

  // Primary navigation items (universal)
  const mainItems = [
    { label: "Home", href: "/", icon: Home, isActive: pathname === "/" },
    { label: "Shorts", href: "/shorts", icon: Flame, isActive: pathname === "/shorts" },
    { label: "Subscriptions", href: "/subscriptions", icon: Tv, isActive: pathname === "/subscriptions" },
    { label: "Messages", href: "/messages", icon: MessageCircle, isActive: pathname.startsWith("/messages") }
  ];

  // Secondary library navigation items
  // Keep href & active states deterministic until both hydration AND auth initialization finish
  const rawUserId = user ? user._id || (user as { id?: string }).id || null : null;
  const resolvedUserId =
    isMounted && !authLoading && isAuthenticated ? rawUserId : null;
  const userChannelHref = resolvedUserId ? `/channel/${resolvedUserId}` : "/login";

  const isYourVideosActive = Boolean(
    resolvedUserId &&
      pathname.startsWith("/channel/") &&
      pathname.includes(resolvedUserId)
  );

  const libraryItems = [
    { label: "History", href: "/history", icon: History, isActive: pathname === "/history" },
    {
      label: "Playlists",
      href: "/playlists",
      icon: ListVideo,
      isActive: pathname === "/playlists" || pathname === "/playlist"
    },
    {
      label: "Watch Later",
      href: "/playlist/watch-later",
      icon: Clock,
      isActive: pathname === "/playlist/watch-later"
    },
    {
      label: "Liked Videos",
      href: "/playlist/liked",
      icon: ThumbsUp,
      isActive: pathname === "/playlist/liked"
    },
    {
      label: "Your Videos",
      href: userChannelHref,
      icon: Film,
      isActive: isYourVideosActive
    },
    {
      label: "Creator Studio",
      href: "/studio",
      icon: LayoutDashboard,
      isActive: pathname.startsWith("/studio")
    }
  ];

  // Guarantee initial server render and first client render use identical expanded layout
  const effectiveCollapsed = isMounted ? isCollapsed : false;
  const effectiveMobileOpen = isMounted ? isMobileOpen : false;

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {effectiveMobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs md:hidden transition-opacity"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed top-14 bottom-0 left-0 z-40 flex flex-col border-r border-white/[0.08] bg-[#111318] transition-all duration-200 overflow-y-auto ${
          /* Mobile drawer mode */
          effectiveMobileOpen
            ? "translate-x-0 w-64 shadow-xl md:shadow-none"
            : "-translate-x-full md:translate-x-0"
        } ${
          /* Desktop collapsed vs expanded */
          effectiveCollapsed ? "md:w-[72px] px-1" : "md:w-60 px-3"
        }`}
      >
        {/* Collapsed Mode (Desktop Icon-only) */}
        {effectiveCollapsed ? (
          <div className="flex flex-col items-center gap-1 py-3">
            {mainItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className={`flex h-16 w-full flex-col items-center justify-center rounded-xl p-1 text-center transition-colors ${
                    item.isActive
                      ? "text-[#8B5CF6] bg-[#242631]"
                      : "text-[#A1A1AA] hover:bg-white/[0.06] hover:text-white"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="mt-1.5 text-[10px] font-medium leading-none">
                    {item.label}
                  </span>
                </Link>
              );
            })}

            <div className="my-2 h-[1px] w-8 bg-white/[0.08]" />

            {/* Collapsed Library Links */}
            <Link
              href="/playlists"
              className={`flex h-16 w-full flex-col items-center justify-center rounded-xl p-1 text-center transition-colors ${
                pathname === "/playlists" || pathname === "/playlist"
                  ? "text-[#8B5CF6] bg-[#242631]"
                  : "text-[#A1A1AA] hover:bg-white/[0.06] hover:text-white"
              }`}
            >
              <ListVideo className={`h-5 w-5 ${pathname.startsWith("/playlist") || pathname === "/playlists" ? "text-[#8B5CF6]" : ""}`} />
              <span className="mt-1.5 text-[10px] font-medium leading-none">
                Playlists
              </span>
            </Link>

            <Link
              href="/history"
              className={`flex h-16 w-full flex-col items-center justify-center rounded-xl p-1 text-center transition-colors ${
                pathname === "/history"
                  ? "text-[#8B5CF6] bg-[#242631]"
                  : "text-[#A1A1AA] hover:bg-white/[0.06] hover:text-white"
              }`}
            >
              <History className={`h-5 w-5 ${pathname === "/history" ? "text-[#8B5CF6]" : ""}`} />
              <span className="mt-1.5 text-[10px] font-medium leading-none">
                You
              </span>
            </Link>

            <Link
              href="/studio"
              className={`flex h-16 w-full flex-col items-center justify-center rounded-xl p-1 text-center transition-colors ${
                pathname.startsWith("/studio")
                  ? "text-[#8B5CF6] bg-[#242631]"
                  : "text-[#A1A1AA] hover:bg-white/[0.06] hover:text-white"
              }`}
            >
              <LayoutDashboard className={`h-5 w-5 ${pathname.startsWith("/studio") ? "text-[#8B5CF6]" : ""}`} />
              <span className="mt-1.5 text-[10px] font-medium leading-none">
                Studio
              </span>
            </Link>
          </div>
        ) : (
          /* Expanded Mode (Standard CLIPOZA Sidebar) */
          <div className="flex flex-col py-3">
            {/* Main Links */}
            <div className="space-y-1">
              {mainItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    onClick={onCloseMobile}
                    className={`flex items-center gap-4 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                      item.isActive
                        ? "bg-[#242631] font-semibold text-white border border-white/[0.08]"
                        : "text-[#A1A1AA] hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    <Icon className={`h-5 w-5 ${item.isActive ? "text-[#8B5CF6]" : ""}`} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>

            <div className="my-3 border-t border-white/[0.08]" />

            {/* Library / "You" Header - Clean DIV header matching YouTube specification */}
            <div className="flex items-center justify-between px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
              <span>You</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </div>

            {/* Library Links */}
            <div className="mt-1 space-y-1">
              {libraryItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    onClick={onCloseMobile}
                    className={`flex items-center gap-4 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                      item.isActive
                        ? "bg-[#242631] font-semibold text-white border border-white/[0.08]"
                        : "text-[#A1A1AA] hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    <Icon className={`h-5 w-5 ${item.isActive ? "text-[#8B5CF6]" : "text-[#A1A1AA]"}`} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>

            {/* Custom User Playlists Sub-List (rendered after hydration + auth check when authenticated) */}
            {isMounted && !authLoading && isAuthenticated && customPlaylists.length > 0 && (
              <>
                <div className="my-3 border-t border-white/[0.08]" />
                <div className="px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#A1A1AA] flex items-center justify-between">
                  <span>Your Playlists</span>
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
                        className={`flex items-center gap-3.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                          isPlActive
                            ? "bg-[#242631] font-semibold text-white border border-white/[0.08]"
                            : "text-[#A1A1AA] hover:bg-white/[0.06] hover:text-white"
                        }`}
                      >
                        <PlaySquare className={`h-4 w-4 shrink-0 ${isPlActive ? "text-[#8B5CF6]" : "text-[#A1A1AA]"}`} />
                        <span className="truncate">{pl.name}</span>
                      </Link>
                    );
                  })}
                  {customPlaylists.length > 8 && (
                    <Link
                      href="/playlists"
                      onClick={onCloseMobile}
                      className="block px-3 py-1.5 text-xs font-semibold text-[#8B5CF6] hover:text-[#EC4899] hover:underline"
                    >
                      Show all ({customPlaylists.length})
                    </Link>
                  )}
                </div>
              </>
            )}

            <div className="my-3 border-t border-white/[0.08]" />

            {/* Footer / Copyright info */}
            <div className="px-3 pt-2 text-[11px] text-[#A1A1AA] space-y-1">
              <p>About Press Copyright Contact us Creators Developers</p>
              <p className="font-semibold text-white">CLIPOZA</p>
      <p className="mt-0.5 text-[11px] text-[#8B5CF6]">Watch. Create. Connect.</p>
      <p className="mt-1">© 2026 CLIPOZA</p>
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
