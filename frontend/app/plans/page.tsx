"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  Crown,
  Download,
  ShieldCheck,
  Sparkles,
  Zap,
  Award,
  Clock,
  Info,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  DownloadQuotaSummary,
  PlanCatalogItem,
  SubscriptionPlanType,
  getDownloadPlans,
} from "@/lib/api";

interface PlanVisualMeta {
  tagline: string;
  badge?: string;
  icon: React.ComponentType<{ className?: string }>;
  accentBorder: string;
  accentGlow: string;
  iconBg: string;
  features: string[];
}

const PLAN_VISUALS: Record<SubscriptionPlanType, PlanVisualMeta> = {
  free: {
    tagline: "Essential streaming and starter offline saves",
    icon: Download,
    accentBorder: "border-white/[0.1]",
    accentGlow: "hover:border-white/25 hover:shadow-[0_0_28px_rgba(255,255,255,0.06)]",
    iconBg: "bg-zinc-800 text-zinc-200",
    features: [
      "1 video download per day (UTC reset)",
      "24-hour free re-download on same video",
      "Full HD video streaming & Shorts",
      "Multilingual comments & translation",
    ],
  },
  bronze: {
    tagline: "Great for regular offline viewing on the go",
    icon: Zap,
    accentBorder: "border-amber-500/30",
    accentGlow: "hover:border-amber-400/60 hover:shadow-[0_0_32px_rgba(245,158,11,0.16)]",
    iconBg: "bg-amber-500/15 text-amber-400",
    features: [
      "10 video downloads per day (UTC reset)",
      "24-hour free re-download on same video",
      "Download history & retry recovery",
      "Secure signed-stream downloads",
    ],
  },
  silver: {
    tagline: "Best value for daily creators and power viewers",
    badge: "Most Popular",
    icon: Award,
    accentBorder: "border-[#FF1538]/60",
    accentGlow: "hover:border-[#FF1538] hover:shadow-[0_0_40px_rgba(255,21,56,0.28)]",
    iconBg: "bg-gradient-to-br from-[#FF1538] to-[#A90020] text-white",
    features: [
      "50 video downloads per day (UTC reset)",
      "24-hour free re-download on same video",
      "Priority download retries & device control",
      "All Bronze & Free features included",
    ],
  },
  gold: {
    tagline: "Unrestricted daily offline library for heavy users",
    icon: Crown,
    accentBorder: "border-yellow-400/40",
    accentGlow: "hover:border-yellow-300/70 hover:shadow-[0_0_36px_rgba(250,204,21,0.20)]",
    iconBg: "bg-yellow-400/15 text-yellow-300",
    features: [
      "Unlimited video downloads per day",
      "Zero daily or monthly download caps",
      "Full download audit & device security",
      "All Silver, Bronze & Free features included",
    ],
  },
};

const FALLBACK_PLANS: PlanCatalogItem[] = [
  { plan: "free", label: "Free", priceInr: 0, dailyLimit: 1, monthlyLimit: null, isUnlimited: false },
  { plan: "bronze", label: "Bronze", priceInr: 99, dailyLimit: 10, monthlyLimit: null, isUnlimited: false },
  { plan: "silver", label: "Silver", priceInr: 199, dailyLimit: 50, monthlyLimit: null, isUnlimited: false },
  { plan: "gold", label: "Gold", priceInr: 299, dailyLimit: null, monthlyLimit: null, isUnlimited: true },
];

export default function SubscriptionPlansPage() {
  const { token, isAuthenticated, loading: authLoading } = useAuth();

  const [plans, setPlans] = useState<PlanCatalogItem[]>(FALLBACK_PLANS);
  const [currentQuota, setCurrentQuota] = useState<DownloadQuotaSummary | null>(null);
  const [paymentAvailable, setPaymentAvailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const res = await getDownloadPlans(isAuthenticated ? token : null);
        if (active && res.success) {
          if (Array.isArray(res.plans) && res.plans.length > 0) {
            setPlans(res.plans);
          }
          setCurrentQuota(res.currentQuota || null);
          setPaymentAvailable(Boolean(res.paymentIntegrationAvailable));
        }
      } catch {
        // Keep safe fallback display catalog
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [authLoading, isAuthenticated, token]);

  const activePlan: SubscriptionPlanType = currentQuota?.effectivePlan || "free";

  const handlePlanClick = (item: PlanCatalogItem) => {
    if (item.plan === activePlan) return;
    if (!isAuthenticated) {
      setNotice("Please sign in to view your active plan and manage downloads.");
      return;
    }
    if (!paymentAvailable) {
      setNotice(
        `${item.label} (₹${item.priceInr}/month) upgrade is coming soon — online payment checkout is not yet enabled.`
      );
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-8 pb-16">
      {/* Hero Header */}
      <div className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-gradient-to-br from-[#0B0B0B] via-[#1C040A] to-[#2B0510] p-6 sm:p-10 mb-8 shadow-2xl">
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-[#FF1538]/20 blur-3xl" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FF1538]/40 bg-[#FF1538]/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#FF4D6A]">
              <Sparkles className="h-3.5 w-3.5" />
              CLIPOZA Membership
            </span>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
              Subscription Plans
            </h1>
            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
              Choose the daily video download allowance that fits how you watch on CLIPOZA.
              All quotas reset cleanly at <span className="text-white font-semibold">00:00 UTC</span>.
            </p>
          </div>

          {isAuthenticated && currentQuota && (
            <div className="rounded-2xl border border-white/[0.1] bg-black/50 backdrop-blur-md px-5 py-4 shrink-0">
              <p className="text-[11px] uppercase tracking-wider text-zinc-400">
                Your Active Plan
              </p>
              <div className="mt-1 flex items-center gap-2.5">
                <span className="text-xl font-extrabold text-white">
                  {currentQuota.planLabel}
                </span>
                <span className="rounded-full bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                  {currentQuota.isUnlimited || currentQuota.dailyRemaining === null
                    ? "Unlimited/day"
                    : `${currentQuota.dailyRemaining}/${currentQuota.dailyLimit} left today`}
                </span>
              </div>
              <Link
                href="/downloads"
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#FF4D6A] hover:underline"
              >
                <Download className="h-3.5 w-3.5" />
                Open Downloads &amp; Quota
              </Link>
            </div>
          )}
        </div>
      </div>

      {notice && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs sm:text-sm text-amber-200">
          <Info className="h-5 w-5 shrink-0 text-amber-400 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {/* 4 Responsive Pricing Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        {plans.map((item) => {
          const meta = PLAN_VISUALS[item.plan];
          const Icon = meta.icon;
          const isCurrent = isAuthenticated && activePlan === item.plan;
          const isPopular = item.plan === "silver";

          return (
            <div
              key={item.plan}
              data-testid={`plan-card-${item.plan}`}
              className={`group relative flex flex-col justify-between rounded-3xl border bg-[#111111]/95 p-6 transition-all duration-300 hover:-translate-y-1 ${
                isCurrent
                  ? "border-emerald-500/60 shadow-[0_0_28px_rgba(16,185,129,0.16)]"
                  : `${meta.accentBorder} ${meta.accentGlow}`
              }`}
            >
              {/* Top Badges */}
              <div className="flex items-center justify-between gap-2 min-h-[26px] mb-4">
                {isPopular ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white shadow-md shadow-[#FF1538]/30">
                    <Sparkles className="h-3 w-3" />
                    Most Popular
                  </span>
                ) : (
                  <span />
                )}

                {isCurrent && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Current Plan
                  </span>
                )}
              </div>

              {/* Plan Title + Price */}
              <div>
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-2xl ${meta.iconBg}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-white">{item.label}</h2>
                    <p className="text-xs text-zinc-400">{meta.tagline}</p>
                  </div>
                </div>

                <div className="mt-6 flex items-baseline gap-1.5">
                  <span className="text-4xl font-black tracking-tight text-white">
                    ₹{item.priceInr}
                  </span>
                  <span className="text-sm font-medium text-zinc-400">/month</span>
                </div>

                {/* Highlighted Daily Download Allowance */}
                <div className="mt-4 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3">
                  <p className="text-[11px] uppercase tracking-wider text-zinc-400">
                    Daily Download Allowance
                  </p>
                  <p className="mt-0.5 text-base font-extrabold text-white">
                    {item.isUnlimited || item.dailyLimit === null
                      ? "Unlimited downloads / day"
                      : `${item.dailyLimit} video download${item.dailyLimit === 1 ? "" : "s"} / day`}
                  </p>
                </div>

                {/* Benefits List */}
                <ul className="mt-5 space-y-2.5">
                  {meta.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5 text-xs sm:text-sm text-zinc-300">
                      <Check className="h-4 w-4 shrink-0 text-[#FF4D6A] mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Action Button */}
              <div className="mt-7 pt-4 border-t border-white/[0.06]">
                {isCurrent ? (
                  <button
                    type="button"
                    disabled
                    className="w-full rounded-full border border-emerald-500/40 bg-emerald-500/15 py-2.5 text-sm font-bold text-emerald-300 cursor-default"
                  >
                    Current Plan
                  </button>
                ) : item.plan === "free" ? (
                  <Link
                    href={isAuthenticated ? "/downloads" : "/login?redirect=/plans"}
                    className="block w-full rounded-full border border-white/15 bg-white/[0.06] py-2.5 text-center text-sm font-bold text-white hover:bg-white/10 transition-colors"
                  >
                    {isAuthenticated ? "View Free Quota" : "Sign In for Free"}
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => handlePlanClick(item)}
                    className={`w-full rounded-full py-2.5 text-sm font-bold transition-all cursor-pointer ${
                      isPopular
                        ? "bg-gradient-to-r from-[#FF1538] to-[#A90020] text-white shadow-lg shadow-[#FF1538]/25 hover:opacity-95"
                        : "border border-white/15 bg-[#1C1C1C] text-white hover:bg-[#282828]"
                    }`}
                  >
                    {paymentAvailable
                      ? `Upgrade to ${item.label}`
                      : `Upgrade (Coming Soon)`}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer Note */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#111111] px-5 py-4 text-xs text-zinc-400">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-[#FF4D6A]" />
          <span>
            {loading
              ? "Syncing authoritative plan limits..."
              : "Daily download allowances reset automatically at 00:00 UTC."}
          </span>
        </div>
        <span>
          Paid checkout is not activated yet; no charges are processed on this environment.
        </span>
      </div>
    </div>
  );
}

