"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import ClipozaLogo from "@/components/ClipozaLogo";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Menu,
  Search,
  Mic,
  Video,
  Bell,
  Play,
  UserCircle,
  LogOut,
  Film,
  X,
  CheckCheck,
  Loader2,
  MessageSquare,
  MessageCircle,
  LayoutDashboard,
  Flame
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  ApiError,
  NotificationItem,
  getNotifications,
  getUnreadNotificationCount,
  getUnreadDMCount,
  markNotificationAsRead,
  markAllNotificationsAsRead
} from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { formatTimeAgo } from "@/lib/formatters";

interface NavbarProps {
  onToggleSidebar: () => void;
}

export default function Navbar({ onToggleSidebar }: NavbarProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentSearchParam = searchParams.get("search") || "";

  const [searchQuery, setSearchQuery] = useState(currentSearchParam);
  const { user, token, isAuthenticated, logout, loading: authLoading } = useAuth();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const createRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [voiceActive, setVoiceActive] = useState(false);

  // Notification States
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [notifLoading, setNotifLoading] = useState<boolean>(false);
  const [notifError, setNotifError] = useState<string | null>(null);
  const [dmUnreadCount, setDmUnreadCount] = useState<number>(0);
  const notifRef = useRef<HTMLDivElement>(null);

  // Keep search input synchronized with the URL search parameter
  useEffect(() => {
    setSearchQuery(currentSearchParam);
  }, [currentSearchParam]);

  // Fetch initial unread count only after auth restoration succeeds
  const fetchUnreadCount = async () => {
    if (authLoading || !isAuthenticated || !token) return;
    try {
      const [res, dmRes] = await Promise.all([
        getUnreadNotificationCount(token),
        getUnreadDMCount(token).catch(() => ({ success: true, unreadCount: 0 }))
      ]);
      if (res.success && typeof res.unreadCount === "number") {
        setUnreadCount(res.unreadCount);
      }
      if (dmRes.success && typeof dmRes.unreadCount === "number") {
        setDmUnreadCount(dmRes.unreadCount);
      }
    } catch (err) {
      if (err instanceof ApiError && err.isAuthError) {
        setIsNotifOpen(false);
        return;
      }
      console.warn("Unread count fetch non-fatal:", err);
    }
  };

  useEffect(() => {
    if (!authLoading && isAuthenticated && token) {
      fetchUnreadCount();
      // Periodically refresh unread count every 60 seconds
      const interval = setInterval(fetchUnreadCount, 60000);

      const socket = getSocket(token);
      const refreshDM = async () => {
        try {
          const dmRes = await getUnreadDMCount(token);
          if (dmRes.success && typeof dmRes.unreadCount === "number") {
            setDmUnreadCount(dmRes.unreadCount);
          }
        } catch {
          // non-fatal
        }
      };

      socket.on("message:new", refreshDM);
      socket.on("unread:refresh", refreshDM);
      socket.on("messages:seen", refreshDM);
      window.addEventListener("clipoza:dm-unread-sync", refreshDM);

      return () => {
        clearInterval(interval);
        socket.off("message:new", refreshDM);
        socket.off("unread:refresh", refreshDM);
        socket.off("messages:seen", refreshDM);
        window.removeEventListener("clipoza:dm-unread-sync", refreshDM);
      };
    } else {
      setUnreadCount(0);
      setDmUnreadCount(0);
      setNotifications([]);
      setIsNotifOpen(false);
    }
  }, [authLoading, isAuthenticated, token]);

  // Fetch full notifications list when panel opens
  const fetchNotificationsList = async () => {
    if (authLoading || !isAuthenticated || !token) return;

    setNotifLoading(true);
    setNotifError(null);

    try {
      const res = await getNotifications(token);
      if (res.success && Array.isArray(res.notifications)) {
        setNotifications(res.notifications);
        setUnreadCount(res.unreadCount || 0);
      }
    } catch (err: any) {
      if (err instanceof ApiError && err.isAuthError) {
        setIsNotifOpen(false);
        return;
      }
      setNotifError(err?.message || "Failed to load notifications.");
    } finally {
      setNotifLoading(false);
    }
  };

  const handleToggleNotifications = () => {
    if (!isAuthenticated || !token) return;
    if (!isNotifOpen) {
      setIsNotifOpen(true);
      setIsMenuOpen(false); // Close profile dropdown if open
      fetchNotificationsList();
    } else {
      setIsNotifOpen(false);
    }
  };

  // Mark all notifications as read
  const handleMarkAllRead = async () => {
    if (!isAuthenticated || !token) return;

    // Optimistically update
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);

    try {
      await markAllNotificationsAsRead(token);
    } catch (err) {
      if (!(err instanceof ApiError && err.isAuthError)) {
        console.warn("Mark all read non-fatal error:", err);
      }
    }
  };

  // Handle clicking an individual notification: mark as read and navigate
  const handleNotificationClick = async (notif: NotificationItem) => {
    // Mark as read optimistically
    if (!notif.isRead) {
      setNotifications((prev) =>
        prev.map((n) => (n._id === notif._id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));

      if (isAuthenticated && token) {
        markNotificationAsRead(notif._id, token).catch((err) => {
          if (!(err instanceof ApiError && err.isAuthError)) {
            console.warn("Mark as read non-fatal:", err);
          }
        });
      }
    }

    setIsNotifOpen(false);

    // Navigate to target video (or Short) or channel
    if (notif.video?._id) {
      router.push(
        notif.video.videoType === "short"
          ? `/shorts?v=${notif.video._id}`
          : `/watch/${notif.video._id}`
      );
    } else if (notif.actor?._id) {
      router.push(`/channel/${notif.actor._id}`);
    }
  };

  // Close dropdowns on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setIsNotifOpen(false);
      }
      if (createRef.current && !createRef.current.contains(event.target as Node)) {
        setIsCreateOpen(false);
      }
    };

    if (isMenuOpen || isNotifOpen || isCreateOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isMenuOpen, isNotifOpen, isCreateOpen]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (trimmed) {
      router.push(`/?search=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/");
    }
  };

  const handleClear = () => {
    setSearchQuery("");
    if (currentSearchParam) {
      router.push("/");
    }
  };

  const handleVoiceSearch = () => {
    if (typeof window === "undefined") return;
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: any }).webkitSpeechRecognition;

    if (!SpeechRec) {
      searchInputRef.current?.focus();
      setVoiceActive(true);
      setTimeout(() => setVoiceActive(false), 1800);
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.lang = "en-US";
      recognition.interimResults = false;
      setVoiceActive(true);
      recognition.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          setSearchQuery(transcript);
          router.push(`/?search=${encodeURIComponent(transcript)}`);
        }
        setVoiceActive(false);
      };
      recognition.onerror = () => setVoiceActive(false);
      recognition.onend = () => setVoiceActive(false);
      recognition.start();
    } catch {
      searchInputRef.current?.focus();
      setVoiceActive(false);
    }
  };

  return (
    <header className="sticky top-0 z-50 flex h-14 w-full items-center justify-between border-b border-white/[0.08] bg-[#111318]/95 backdrop-blur-md px-3 sm:px-4">
      {/* Left: Hamburger Menu & Brand Logo */}
      <div className="flex items-center gap-3 sm:gap-4">
        <button
          onClick={onToggleSidebar}
          aria-label="Toggle navigation menu"
          className="flex h-10 w-10 items-center justify-center rounded-full text-zinc-300 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
        >
          <Menu className="h-5 w-5" />
        </button>

        <Link href="/" className="flex items-center group select-none">
          <ClipozaLogo size="md" />
        </Link>
      </div>

      {/* Center: Search Bar & Mic */}
      <div className="flex flex-1 items-center justify-center max-w-[620px] mx-2 sm:mx-4">
        <form onSubmit={handleSearch} className="flex w-full items-center">
          <div className="relative flex w-full items-center rounded-l-full border border-white/10 bg-[#1C1F29] px-3 sm:px-4 py-1.5 shadow-inner focus-within:border-[#8B5CF6] focus-within:ring-1 focus-within:ring-[#8B5CF6]">
            <Search className="mr-2 h-4 w-4 text-zinc-400 shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={voiceActive ? "Type or speak search..." : "Search videos..."}
              className="w-full bg-transparent text-sm text-zinc-900 placeholder-zinc-500 outline-none dark:text-zinc-100"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear search query"
                className="ml-1 mr-0.5 flex h-5 w-5 items-center justify-center rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            aria-label="Search"
            className="flex h-[38px] w-12 sm:w-16 items-center justify-center rounded-r-full border border-l-0 border-white/10 bg-[#242631] text-zinc-200 hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
          >
            <Search className="h-4 w-4" />
          </button>
        </form>

        <button
          type="button"
          onClick={handleVoiceSearch}
          title="Search by voice or focus search"
          aria-label="Search with voice"
          className={`ml-2 sm:ml-3 hidden sm:flex h-9 w-9 items-center justify-center rounded-full transition-colors shrink-0 cursor-pointer ${
            voiceActive
              ? "bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] text-white animate-pulse"
              : "bg-[#242631] text-zinc-200 hover:bg-white/10"
          }`}
        >
          <Mic className="h-4 w-4" />
        </button>
      </div>

      {/* Right: Actions, Upload, Sign In / Profile Dropdown */}
      <div className="flex items-center gap-2 sm:gap-3">
        {isAuthenticated && (
          <>
            <div className="relative" ref={createRef}>
              <button
                type="button"
                onClick={() => {
                  setIsCreateOpen((prev) => !prev);
                  setIsNotifOpen(false);
                  setIsMenuOpen(false);
                }}
                aria-label="Create upload menu"
                aria-expanded={isCreateOpen}
                className="flex items-center gap-1.5 rounded-full bg-[#242631] border border-white/[0.08] px-3 py-1.5 text-xs sm:text-sm font-medium text-white hover:bg-white/10 transition-colors shadow-2xs cursor-pointer"
              >
                <Video className="h-4 w-4 text-[#8B5CF6]" />
                <span className="hidden sm:inline">Create</span>
              </button>

              {isCreateOpen && (
                <div className="absolute right-0 top-full mt-2 w-48 rounded-xl bg-[#1C1F29] border border-white/[0.08] shadow-xl py-1.5 z-50">
                  <Link
                    href="/upload"
                    onClick={() => setIsCreateOpen(false)}
                    className="flex items-center gap-3 px-4 py-2.5 text-sm text-zinc-200 hover:bg-white/[0.06] hover:text-white transition-colors"
                  >
                    <Video className="h-4 w-4 text-[#8B5CF6]" />
                    <span>Upload Video</span>
                  </Link>
                  <Link
                    href="/upload/shorts"
                    onClick={() => setIsCreateOpen(false)}
                    className="flex items-center gap-3 px-4 py-2.5 text-sm text-zinc-200 hover:bg-white/[0.06] hover:text-white transition-colors"
                  >
                    <Flame className="h-4 w-4 text-[#EC4899]" />
                    <span>Upload Short</span>
                  </Link>
                </div>
              )}
            </div>

            {/* Direct Messages Link with Unread Badge */}
            <Link
              href="/messages"
              aria-label="Messages"
              className="relative flex h-9 w-9 items-center justify-center rounded-full text-zinc-300 hover:bg-white/[0.08] hover:text-white transition-colors"
            >
              <MessageCircle className="h-5 w-5" />
              {dmUnreadCount > 0 && (
                <span
                  data-testid="dm-unread-badge"
                  className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] px-1 text-[10px] font-bold text-white shadow-xs"
                >
                  {dmUnreadCount > 9 ? "9+" : dmUnreadCount}
                </span>
              )}
            </Link>

            {/* Notification Bell with Badge & Dropdown */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={handleToggleNotifications}
                aria-label="Notifications"
                aria-expanded={isNotifOpen}
                className="relative flex h-9 w-9 items-center justify-center rounded-full text-zinc-300 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] px-1 text-[10px] font-bold text-white shadow-xs">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {/* Notification Dropdown Panel */}
              {isNotifOpen && (
                <div className="fixed sm:absolute right-2 sm:right-0 top-14 sm:top-full mt-2 w-[calc(100vw-1rem)] sm:w-96 max-w-[420px] rounded-2xl bg-[#1C1F29] border border-white/[0.08] shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-100 flex flex-col overflow-hidden">
                  {/* Header */}
                  <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08] shrink-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm sm:text-base text-white">
                        Notifications
                      </span>
                      {unreadCount > 0 && (
                        <span className="rounded-full bg-[#8B5CF6]/20 text-[#A78BFA] px-2 py-0.5 text-[11px] font-semibold">
                          {unreadCount} new
                        </span>
                      )}
                    </div>

                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="flex items-center gap-1 text-xs font-semibold text-[#A1A1AA] hover:text-white transition-colors cursor-pointer"
                      >
                        <CheckCheck className="h-3.5 w-3.5 text-[#8B5CF6]" />
                        <span>Mark all read</span>
                      </button>
                    )}
                  </div>

                  {/* Body Content */}
                  <div className="overflow-y-auto max-h-[380px] divide-y divide-white/[0.06]">
                    {notifLoading ? (
                      <div className="flex flex-col items-center justify-center py-12 text-[#A1A1AA] gap-2">
                        <Loader2 className="h-6 w-6 animate-spin text-[#8B5CF6]" />
                        <span className="text-xs">Loading notifications...</span>
                      </div>
                    ) : notifError ? (
                      <div className="p-6 text-center text-xs text-rose-400">
                        {notifError}
                      </div>
                    ) : notifications.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-12 px-6 text-center text-[#A1A1AA]">
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#242631] text-[#A1A1AA] mb-3">
                          <Bell className="h-6 w-6" />
                        </div>
                        <p className="font-semibold text-sm text-white">
                          Your notifications will appear here
                        </p>
                        <p className="text-xs text-[#A1A1AA] mt-1 max-w-xs">
                          Subscribe to your favorite channels and join conversations to get notifications.
                        </p>
                      </div>
                    ) : (
                      notifications.map((notif) => {
                        const actorAvatar =
                          notif.actor?.avatar ||
                          "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=80&q=80";

                        return (
                          <div
                            key={notif._id}
                            onClick={() => handleNotificationClick(notif)}
                            className={`flex items-start gap-3 p-3 text-left transition-colors cursor-pointer ${
                              notif.isRead
                                ? "hover:bg-white/[0.04] opacity-80"
                                : "bg-[#8B5CF6]/10 hover:bg-[#8B5CF6]/15"
                            }`}
                          >
                            {/* Unread Indicator Dot */}
                            <div className="pt-2 shrink-0">
                              <span
                                className={`block h-2 w-2 rounded-full ${
                                  notif.isRead ? "bg-transparent" : "bg-[#8B5CF6]"
                                }`}
                              />
                            </div>

                            {/* Actor Avatar */}
                            <div className="shrink-0 pt-0.5">
                              <img
                                src={actorAvatar}
                                alt={notif.actor?.username || "Notification"}
                                className="h-9 w-9 rounded-full object-cover border border-white/10"
                              />
                            </div>

                            {/* Message & Relative Timestamp */}
                            <div className="flex-1 min-w-0">
                              <p className="text-xs sm:text-sm text-zinc-200 leading-snug line-clamp-2">
                                {notif.message}
                              </p>
                              <span className="text-[11px] text-[#A1A1AA] mt-1 block">
                                {formatTimeAgo(notif.createdAt)}
                              </span>
                            </div>

                            {/* Video Thumbnail Preview if applicable */}
                            {notif.video?.thumbnailUrl && (
                              <div className="relative aspect-video w-14 sm:w-16 shrink-0 overflow-hidden rounded-lg bg-[#111318] border border-white/[0.08]">
                                <img
                                  src={notif.video.thumbnailUrl}
                                  alt={notif.video.title || "Video"}
                                  className="h-full w-full object-cover"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {authLoading ? (
          <div className="h-8 w-8 rounded-full bg-[#242631] animate-pulse" />
        ) : isAuthenticated && user ? (
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setIsMenuOpen((prev) => !prev)}
              aria-label="Open user menu"
              className="flex items-center focus:outline-none rounded-full"
            >
              <img
                src={
                  user.avatar ||
                  "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=100&q=80"
                }
                alt={user.username || "User profile"}
                className="h-8 w-8 rounded-full border border-white/15 object-cover cursor-pointer hover:ring-2 hover:ring-[#8B5CF6] transition-all"
              />
            </button>

            {/* Profile Dropdown Menu */}
            {isMenuOpen && (
              <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-[#1C1F29] border border-white/[0.08] shadow-xl py-2 z-50 animate-in fade-in zoom-in-95 duration-100">
                {/* User Header */}
                <div className="flex items-center gap-3 px-4 py-3 border-b border-white/[0.08]">
                  <img
                    src={
                      user.avatar ||
                      "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=100&q=80"
                    }
                    alt={user.username}
                    className="h-10 w-10 rounded-full object-cover border border-white/15"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-white truncate">
                      {user.displayName || user.username}
                    </p>
                    <p className="text-xs text-[#8B5CF6] font-medium truncate">
                      @{user.username}
                    </p>
                    <p className="text-[11px] text-[#A1A1AA] truncate">
                      {user.email}
                    </p>
                  </div>
                </div>

                {/* Dropdown Navigation Links */}
                <div className="py-1">
                  <Link
                    href="/upload"
                    onClick={() => setIsMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-2.5 text-sm text-zinc-200 hover:bg-white/[0.06] hover:text-white transition-colors"
                  >
                    <Video className="h-4 w-4 text-[#8B5CF6]" />
                    <span>Upload video</span>
                  </Link>
                  <Link
                    href={
                      user?._id
                        ? `/channel/${user._id}`
                        : (user as any)?.id
                        ? `/channel/${(user as any).id}`
                        : "/studio"
                    }
                    onClick={() => setIsMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-2.5 text-sm text-zinc-200 hover:bg-white/[0.06] hover:text-white transition-colors"
                  >
                    <Film className="h-4 w-4 text-[#A1A1AA]" />
                    <span>Your channel</span>
                  </Link>
                  <Link
                    href="/studio"
                    onClick={() => setIsMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-2.5 text-sm text-zinc-200 hover:bg-white/[0.06] hover:text-white transition-colors"
                  >
                    <LayoutDashboard className="h-4 w-4 text-[#A1A1AA]" />
                    <span>Creator Studio</span>
                  </Link>
                </div>

                <div className="border-t border-white/[0.08] my-1" />

                {/* Sign Out Action */}
                <button
                  type="button"
                  onClick={() => {
                    setIsMenuOpen(false);
                    logout();
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-[#EC4899] hover:bg-[#EC4899]/10 transition-colors text-left font-medium cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign out</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <Link
            href="/login"
            className="flex items-center gap-2 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] px-4 py-1.5 text-xs sm:text-sm font-semibold text-white hover:opacity-90 transition-opacity shadow-sm shadow-[#8B5CF6]/20"
          >
            <UserCircle className="h-4 w-4" />
            <span>Sign in</span>
          </Link>
        )}
      </div>
    </header>
  );
}

