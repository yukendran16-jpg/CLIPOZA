"use client";

import React from "react";
import Link from "next/link";
import { Download, LogIn, Sparkles } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import DownloadsSection from "@/components/DownloadsSection";

export default function DownloadsPage() {
  const { token, isAuthenticated, loading } = useAuth();

  return (
    <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 py-8 pb-16">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FF1538] to-[#A90020] text-white shadow-lg shadow-[#FF1538]/25">
            <Download className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">Your Downloads</h1>
            <p className="text-xs sm:text-sm text-zinc-400">
              Manage offline video downloads, daily UTC quota, and retries.
            </p>
          </div>
        </div>
        <Link
          href="/plans"
          className="inline-flex items-center gap-1.5 rounded-full border border-[#FF1538]/40 bg-[#FF1538]/15 px-4 py-2 text-xs font-semibold text-[#FF4D6A] hover:bg-[#FF1538]/25 transition-colors"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Subscription Plans
        </Link>
      </div>

      {loading ? (
        <div className="h-48 rounded-2xl bg-[#151515] animate-pulse" />
      ) : !isAuthenticated || !token ? (
        <div className="mx-auto my-12 max-w-md rounded-3xl border border-white/[0.08] bg-[#121212] p-8 text-center">
          <Download className="mx-auto h-10 w-10 text-[#FF1538] mb-3" />
          <h2 className="text-lg font-bold text-white">Sign in to view your downloads</h2>
          <p className="mt-1 text-xs sm:text-sm text-zinc-400">
            Track your daily download allowance and download history securely.
          </p>
          <Link
            href="/login?redirect=/downloads"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] px-6 py-2.5 text-sm font-semibold text-white"
          >
            <LogIn className="h-4 w-4" />
            Sign In
          </Link>
        </div>
      ) : (
        <DownloadsSection token={token} />
      )}
    </div>
  );
}

