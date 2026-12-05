"use client";

import React from "react";
import { Play } from "lucide-react";

interface ClipozaLogoProps {
  size?: "sm" | "md" | "lg";
  showTagline?: boolean;
  subtitle?: string;
}

export default function ClipozaLogo({
  size = "md",
  showTagline = false,
  subtitle,
}: ClipozaLogoProps) {
  const iconBoxClasses =
    size === "lg"
      ? "h-11 w-11 rounded-2xl"
      : size === "sm"
      ? "h-7 w-7 rounded-lg"
      : "h-8 w-9 rounded-xl";

  const playIconClasses =
    size === "lg"
      ? "h-5 w-5"
      : size === "sm"
      ? "h-3.5 w-3.5"
      : "h-4 w-4";

  const wordmarkClasses =
    size === "lg"
      ? "text-2xl tracking-tight"
      : size === "sm"
      ? "text-base tracking-tight"
      : "text-lg tracking-tight";

  return (
    <div className="inline-flex flex-col select-none">
      <div className="flex items-center gap-2">
        <span
          className={`flex items-center justify-center bg-gradient-to-br from-[#8B5CF6] to-[#EC4899] text-white shadow-md shadow-[#8B5CF6]/20 transition-transform group-hover:scale-105 ${iconBoxClasses}`}
        >
          <Play className={`${playIconClasses} fill-white translate-x-[1px]`} />
        </span>
        <span className={`font-extrabold text-white flex items-center ${wordmarkClasses}`}>
          <span>CLIP</span>
          <span className="bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] bg-clip-text text-transparent">
            OZA
          </span>
          {subtitle && (
            <span className="ml-1.5 rounded-md border border-white/10 bg-[#242631] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#A1A1AA]">
              {subtitle}
            </span>
          )}
        </span>
      </div>
      {showTagline && (
        <span className="mt-1 text-xs font-medium tracking-wide text-[#A1A1AA]">
          Watch. Create. Connect.
        </span>
      )}
    </div>
  );
}

