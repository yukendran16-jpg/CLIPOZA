"use client";

import React, { useState } from "react";
import Link from "next/link";
import ClipozaLogo from "@/components/ClipozaLogo";
import {
  LayoutDashboard,
  Film,
  BarChart3,
  MessageSquare,
  ArrowLeft,
  ExternalLink,
  Menu,
  X,
} from "lucide-react";

export type StudioNavKey = "dashboard" | "content" | "analytics" | "comments";

interface StudioShellChannel {
  _id: string;
  username: string;
  avatar?: string;
}

interface StudioShellProps {
  activeNav: StudioNavKey;
  channel: StudioShellChannel;
  children: React.ReactNode;
}

const FALLBACK_AVATAR =
  "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80";

export default function StudioShell({
  activeNav,
  channel,
  children,
}: StudioShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: {
    key: StudioNavKey;
    label: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { key: "dashboard", label: "Dashboard", href: "/studio", icon: LayoutDashboard },
    { key: "content", label: "Content", href: "/studio/content", icon: Film },
    { key: "analytics", label: "Analytics", href: "/studio/analytics", icon: BarChart3 },
    { key: "comments", label: "Comments", href: "/studio/comments", icon: MessageSquare },
  ];

  const avatarSrc = channel.avatar || FALLBACK_AVATAR;

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col lg:flex-row bg-transparent text-white">
      {/* ================= MOBILE STUDIO BAR ================= */}
      <div className="flex lg:hidden items-center justify-between border-b border-white/[0.08] bg-[#121212] px-4 py-3 sticky top-14 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={avatarSrc}
            alt={channel.username}
            className="h-8 w-8 rounded-full object-cover border border-white/15 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-[#FF1538]">
              CLIPOZA Studio
            </p>
            <p className="text-xs font-semibold text-white truncate">
              @{channel.username}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label="Toggle Creator Studio menu"
          className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#151515] px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:text-white"
        >
          {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          <span>Studio Menu</span>
        </button>
      </div>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-b border-white/[0.08] bg-[#121212] px-4 py-3 space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.key;

            return (
              <Link
                key={item.key}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-[#FF1538]/15 text-[#FF4D6A] font-semibold border border-[#FF1538]/30"
                    : "text-[#A1A1AA] hover:bg-white/[0.06] hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between gap-2">
            <Link
              href={`/channel/${channel._id}`}
              className="flex-1 text-center rounded-xl border border-white/[0.08] bg-[#151515] py-2 text-xs font-semibold text-zinc-200"
            >
              View Channel
            </Link>
            <Link
              href="/"
              className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF1538] to-[#A90020] text-white py-2 text-xs font-semibold"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Return to CLIPOZA</span>
            </Link>
          </div>
        </div>
      )}

      {/* ================= DESKTOP CREATOR STUDIO SIDEBAR ================= */}
      <aside className="hidden lg:flex w-64 flex-col justify-between border-r border-white/[0.08] bg-[#121212] shrink-0 sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto">
        <div>
          <div className="px-5 pt-5 pb-3 border-b border-white/[0.08]">
            <ClipozaLogo size="sm" subtitle="Studio" />
          </div>
          {/* Channel Identity */}
          <div className="flex flex-col items-center text-center px-5 pt-5 pb-5 border-b border-white/[0.08]">
            <Link href={`/channel/${channel._id}`} className="group relative">
              <img
                src={avatarSrc}
                alt={channel.username}
                className="h-24 w-24 rounded-full object-cover border-2 border-white/15 shadow-sm group-hover:ring-2 group-hover:ring-[#FF1538] transition-all"
              />
            </Link>
            <p className="mt-3 text-xs font-bold uppercase tracking-wider text-[#A1A1AA]">
              Your channel
            </p>
            <Link
              href={`/channel/${channel._id}`}
              className="mt-0.5 text-sm font-bold text-white hover:text-[#FF1538] transition-colors truncate max-w-full"
            >
              @{channel.username}
            </Link>
          </div>

          {/* Studio Navigation Links */}
          <nav className="p-3 space-y-1" aria-label="Creator Studio navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.key;

              return (
                <Link
                  key={item.key}
                  href={item.href}
                  className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                    isActive
                      ? "bg-[#151515] text-white font-semibold border-l-4 border-[#FF1538]"
                      : "text-[#A1A1AA] hover:bg-white/[0.06] hover:text-white"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${
                      isActive ? "text-[#FF1538]" : ""
                    }`}
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Bottom Studio Links */}
        <div className="p-3 border-t border-white/[0.08] space-y-1">
          <Link
            href={`/channel/${channel._id}`}
            className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#A1A1AA] hover:bg-white/[0.06] hover:text-white transition-colors"
          >
            <ExternalLink className="h-4 w-4 text-[#A1A1AA]" />
            <span>View Channel</span>
          </Link>
          <Link
            href="/"
            className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-white/[0.06] transition-colors"
          >
            <ArrowLeft className="h-4 w-4 text-[#FF1538]" />
            <span>Return to CLIPOZA</span>
          </Link>
        </div>
      </aside>

      {/* ================= MAIN CREATOR STUDIO WORKSPACE ================= */}
      <div className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl space-y-6">{children}</div>
      </div>
    </div>
  );
}
