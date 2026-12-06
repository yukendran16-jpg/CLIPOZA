"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  X,
  CreditCard,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  ApiError,
  BillingDurationKey,
  MembershipCatalogItem,
  MembershipPlanKey,
  createMembershipOrder,
  getMembershipPlans,
  recordMembershipPaymentStatus,
  scheduleMembershipDowngrade,
  verifyMembershipPayment,
} from "@/lib/api";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, handler: (resp: Record<string, unknown>) => void) => void;
    };
  }
}

interface PlanVisualMeta {
  tagline: string;
  badge?: string;
  icon: React.ComponentType<{ className?: string }>;
  accentBorder: string;
  accentGlow: string;
  iconBg: string;
  features: string[];
}

const PLAN_VISUALS: Record<MembershipPlanKey, PlanVisualMeta> = {
  free: {
    tagline: "Essential streaming and starter offline saves",
    icon: Download,
    accentBorder: "border-white/[0.1]",
    accentGlow: "hover:border-white/25 hover:shadow-[0_0_28px_rgba(255,255,255,0.06)]",
    iconBg: "bg-zinc-800 text-zinc-200",
    features: [
      "1 video download per day (UTC reset)",
      "60 min/day watch limit • Up to 720p",
      "Standard videos & Shorts access",
      "24-hour free re-download on same video",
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
      "240 min/day watch limit • Up to 1080p Full HD",
      "Standard + Bronze Premium Videos",
      "24-hour free re-download & retry recovery",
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
      "720 min/day watch limit • Up to 1080p Full HD",
      "Ad-free viewing + Premium Videos & Courses",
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
      "Unlimited watch time • Source / Ultra HD",
      "Ad-free + Exclusive Gold Content & Priority",
      "All Silver, Bronze & Free features included",
    ],
  },
};

const FALLBACK_CATALOG: MembershipCatalogItem[] = [
  {
    plan: "free",
    label: "Free",
    rank: 0,
    recommended: false,
    pricesInr: { monthly: 0, quarterly: null, yearly: null },
    entitlements: {
      videoAccess: "Standard videos only (selected premium locked)",
      maxStreamingQuality: "720p",
      dailyWatchMinutesLimit: 60,
      dailyDownloadLimit: 1,
      isDownloadUnlimited: false,
      isWatchUnlimited: false,
      premiumVideosAccess: false,
      premiumCoursesAccess: false,
      adFree: false,
      adsShown: true,
      priorityAccess: false,
      exclusiveGoldContent: false,
    },
  },
  {
    plan: "bronze",
    label: "Bronze",
    rank: 1,
    recommended: false,
    pricesInr: { monthly: 99, quarterly: null, yearly: null },
    entitlements: {
      videoAccess: "Standard + Bronze Premium Videos",
      maxStreamingQuality: "1080p",
      dailyWatchMinutesLimit: 240,
      dailyDownloadLimit: 10,
      isDownloadUnlimited: false,
      isWatchUnlimited: false,
      premiumVideosAccess: true,
      premiumCoursesAccess: false,
      adFree: false,
      adsShown: true,
      priorityAccess: false,
      exclusiveGoldContent: false,
    },
  },
  {
    plan: "silver",
    label: "Silver",
    rank: 2,
    recommended: true,
    pricesInr: { monthly: 199, quarterly: null, yearly: null },
    entitlements: {
      videoAccess: "Standard + Premium Videos + Courses",
      maxStreamingQuality: "1080p",
      dailyWatchMinutesLimit: 720,
      dailyDownloadLimit: 50,
      isDownloadUnlimited: false,
      isWatchUnlimited: false,
      premiumVideosAccess: true,
      premiumCoursesAccess: true,
      adFree: true,
      adsShown: false,
      priorityAccess: true,
      exclusiveGoldContent: false,
    },
  },
  {
    plan: "gold",
    label: "Gold",
    rank: 3,
    recommended: false,
    pricesInr: { monthly: 299, quarterly: null, yearly: null },
    entitlements: {
      videoAccess: "All Videos + Courses + Exclusive Gold",
      maxStreamingQuality: "source",
      dailyWatchMinutesLimit: null,
      dailyDownloadLimit: null,
      isDownloadUnlimited: true,
      isWatchUnlimited: true,
      premiumVideosAccess: true,
      premiumCoursesAccess: true,
      adFree: true,
      adsShown: false,
      priorityAccess: true,
      exclusiveGoldContent: true,
    },
  },
];

const loadRazorpayCheckoutScript = (): Promise<boolean> => {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};

export default function SubscriptionPlansPage() {
  const router = useRouter();
  const { token, isAuthenticated } = useAuth();
  const [plans, setPlans] = useState<MembershipCatalogItem[]>(FALLBACK_CATALOG);
  const [duration, setDuration] = useState<BillingDurationKey>("monthly");
  const [currentPlan, setCurrentPlan] = useState<MembershipPlanKey>("free");
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [gatewayConfigured, setGatewayConfigured] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [processingPlan, setProcessingPlan] = useState<MembershipPlanKey | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error" | "info"; text: string } | null>(
    null
  );

  const loadPlans = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getMembershipPlans(token);
      if (Array.isArray(res.plans) && res.plans.length > 0) {
        setPlans(res.plans);
      }
      setGatewayConfigured(Boolean(res.gateway?.configured));
      if (res.currentMembership) {
        setCurrentPlan(res.currentMembership.plan);
        setExpiresAt(res.currentMembership.expiresAt);
      } else {
        setCurrentPlan("free");
        setExpiresAt(null);
      }
    } catch {
      // keep fallback catalog cleanly
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  const currentRank = useMemo(
    () => plans.find((p) => p.plan === currentPlan)?.rank ?? 0,
    [plans, currentPlan]
  );

  const handleCheckout = async (planItem: MembershipCatalogItem) => {
    if (!isAuthenticated || !token) {
      router.push("/login?redirect=/plans");
      return;
    }

    if (planItem.plan === "free") {
      if (currentRank > 0) {
        setProcessingPlan("free");
        setFeedback(null);
        try {
          const res = await scheduleMembershipDowngrade(token, "free");
          setFeedback({
            type: "info",
            text: `Scheduled downgrade to Free at expiry (${
              res.effectiveAt ? new Date(res.effectiveAt).toLocaleDateString() : "end of cycle"
            }).`,
          });
        } catch (err) {
          setFeedback({
            type: "error",
            text: err instanceof ApiError ? err.message : "Failed to schedule downgrade.",
          });
        } finally {
          setProcessingPlan(null);
        }
      }
      return;
    }

    // Downgrade to a lower paid plan
    if (planItem.rank < currentRank) {
      setProcessingPlan(planItem.plan);
      setFeedback(null);
      try {
        const res = await scheduleMembershipDowngrade(
          token,
          planItem.plan as "bronze" | "silver"
        );
        setFeedback({
          type: "info",
          text: `Scheduled downgrade to ${planItem.label} at expiry (${
            res.effectiveAt ? new Date(res.effectiveAt).toLocaleDateString() : "end of cycle"
          }).`,
        });
      } catch (err) {
        setFeedback({
          type: "error",
          text: err instanceof ApiError ? err.message : "Failed to schedule downgrade.",
        });
      } finally {
        setProcessingPlan(null);
      }
      return;
    }

    const price = planItem.pricesInr[duration];
    if (price === null || price <= 0) {
      setFeedback({
        type: "error",
        text: `${planItem.label} (${duration}) pricing is not configured yet.`,
      });
      return;
    }

    if (!gatewayConfigured) {
      setFeedback({
        type: "error",
        text: "Razorpay Test Mode keys (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the backend.",
      });
      return;
    }

    setProcessingPlan(planItem.plan);
    setFeedback(null);

    try {
      const sdkLoaded = await loadRazorpayCheckoutScript();
      if (!sdkLoaded || !window.Razorpay) {
        throw new Error("Unable to load Razorpay Checkout script.");
      }

      const idempotencyKey = `${planItem.plan}_${duration}_${Math.floor(Date.now() / 10000)}`;
      const order = await createMembershipOrder(token, {
        plan: planItem.plan as "bronze" | "silver" | "gold",
        billingDuration: duration,
        idempotencyKey,
      });

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amountPaise,
        currency: order.currency,
        name: "CLIPOZA",
        description: `${planItem.label} Membership (${duration}) — Test Mode`,
        order_id: order.orderId,
        prefill: order.prefill,
        theme: { color: "#FF1538" },
        modal: {
          ondismiss: async () => {
            try {
              await recordMembershipPaymentStatus(token, {
                razorpay_order_id: order.orderId,
                status: "cancelled",
                reason: "User closed Razorpay checkout modal.",
              });
            } catch {
              // ignore non-fatal
            }
            setFeedback({
              type: "info",
              text: "Checkout cancelled. Your current plan was not modified.",
            });
            setProcessingPlan(null);
          },
        },
        handler: async (response: Record<string, unknown>) => {
          try {
            const verifyRes = await verifyMembershipPayment(token, {
              razorpay_order_id: String(response.razorpay_order_id || ""),
              razorpay_payment_id: String(response.razorpay_payment_id || ""),
              razorpay_signature: String(response.razorpay_signature || ""),
            });
            setFeedback({
              type: "success",
              text: `${planItem.label} membership activated! Invoice ${
                verifyRes.invoiceNumber || ""
              } generated.`,
            });
            await loadPlans();
          } catch (err) {
            setFeedback({
              type: "error",
              text:
                err instanceof ApiError
                  ? err.message
                  : "Payment verification failed on server.",
            });
          } finally {
            setProcessingPlan(null);
          }
        },
      });

      rzp.on("payment.failed", async (resp: Record<string, unknown>) => {
        const errObj = (resp.error as Record<string, unknown>) || {};
        try {
          await recordMembershipPaymentStatus(token, {
            razorpay_order_id: order.orderId,
            status: "failed",
            reason: String(errObj.description || "Payment failed in Razorpay Test checkout."),
          });
        } catch {
          // ignore
        }
        setFeedback({
          type: "error",
          text: String(errObj.description || "Payment failed. Your plan remains unchanged."),
        });
        setProcessingPlan(null);
      });

      rzp.open();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to start checkout.",
      });
      setProcessingPlan(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#070709] text-zinc-100 pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        {/* Hero */}
        <div className="text-center max-w-3xl mx-auto mb-8">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FF1538]/12 border border-[#FF1538]/30 text-[#FF5A75] text-xs font-semibold tracking-wide uppercase mb-4">
            <Sparkles className="w-3.5 h-3.5" />
            CLIPOZA Membership &amp; Razorpay Test Checkout
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white">
            Upgrade Your{" "}
            <span className="bg-gradient-to-r from-[#FF1538] via-rose-400 to-amber-300 bg-clip-text text-transparent">
              CLIPOZA
            </span>{" "}
            Experience
          </h1>
          <p className="mt-3 text-sm sm:text-base text-zinc-400">
            Unlock higher daily download allowances, extended watch limits, HD/4K quality,
            and premium creator courses with instant Razorpay Test Mode verification.
          </p>

          {/* Billing Duration Toggle */}
          <div className="mt-6 inline-flex items-center p-1 rounded-xl bg-white/[0.04] border border-white/[0.1] gap-1">
            {(["monthly", "quarterly", "yearly"] as BillingDurationKey[]).map((key) => {
              const active = duration === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDuration(key)}
                  className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold capitalize transition-all ${
                    active
                      ? "bg-[#FF1538] text-white shadow-[0_0_20px_rgba(255,21,56,0.35)]"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  {key}
                </button>
              );
            })}
          </div>

          {/* Current Plan Status Strip */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {isAuthenticated ? (
              <div className="inline-flex items-center gap-3 px-4 py-2 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs text-zinc-300">
                <ShieldCheck className="w-4 h-4 text-[#FF1538]" />
                <span>
                  Current Plan:{" "}
                  <strong className="text-white uppercase">{currentPlan}</strong>
                </span>
                {expiresAt && currentPlan !== "free" && (
                  <>
                    <span className="text-zinc-600">•</span>
                    <span className="text-zinc-400">
                      Valid until {new Date(expiresAt).toLocaleDateString()}
                    </span>
                  </>
                )}
                <Link
                  href="/subscription"
                  className="ml-1 text-rose-400 hover:text-rose-300 font-semibold underline-offset-2 hover:underline"
                >
                  Manage Subscription →
                </Link>
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs text-zinc-300">
                <Info className="w-4 h-4 text-zinc-400" />
                <span>Sign in to upgrade or manage your membership.</span>
                <Link
                  href="/login?redirect=/plans"
                  className="text-[#FF5A75] hover:text-rose-300 font-semibold"
                >
                  Sign In
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Gateway / Action Feedback */}
        {!loading && !gatewayConfigured && (
          <div className="max-w-4xl mx-auto mb-6 flex items-center gap-3 px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs sm:text-sm">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
            <span>
              Razorpay Test Mode keys (<code>RAZORPAY_KEY_ID</code> /{" "}
              <code>RAZORPAY_KEY_SECRET</code>) are not configured on the backend yet.
              Paid checkout buttons stay disabled until configured.
            </span>
          </div>
        )}

        {feedback && (
          <div
            className={`max-w-4xl mx-auto mb-6 flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-sm ${
              feedback.type === "success"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                : feedback.type === "error"
                ? "bg-rose-500/10 border-rose-500/30 text-rose-300"
                : "bg-sky-500/10 border-sky-500/30 text-sky-300"
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs opacity-70 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* 4 Responsive Pricing Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
          {plans.map((planItem) => {
            const visual = PLAN_VISUALS[planItem.plan] || PLAN_VISUALS.free;
            const IconComponent = visual.icon;
            const isCurrent = isAuthenticated && currentPlan === planItem.plan;
            const isMostPopular = Boolean(planItem.recommended || visual.badge);
            const price = planItem.pricesInr[duration];
            const priceUnconfirmed = planItem.plan !== "free" && (price === null || price <= 0);
            const isDowngrade = isAuthenticated && planItem.rank < currentRank;
            const isBusy = processingPlan === planItem.plan;
            const checkoutDisabled =
              isBusy ||
              (planItem.plan !== "free" && !isDowngrade && (priceUnconfirmed || !gatewayConfigured));

            let buttonText = "Select Plan";
            if (!isAuthenticated) {
              buttonText = planItem.plan === "free" ? "Get Started Free" : "Sign in to Upgrade";
            } else if (isCurrent) {
              buttonText = planItem.plan === "free" ? "Current Plan" : "Renew Plan";
            } else if (isDowngrade) {
              buttonText = `Schedule Downgrade`;
            } else {
              buttonText = `Upgrade to ${planItem.label}`;
            }

            return (
              <div
                key={planItem.plan}
                className={`relative flex flex-col rounded-2xl bg-[#0F0F13] border p-6 transition-all duration-300 hover:-translate-y-1 ${visual.accentBorder} ${visual.accentGlow} ${
                  isMostPopular ? "ring-1 ring-[#FF1538]/40" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2 min-h-[28px] mb-3">
                  {isMostPopular ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] text-white text-[11px] font-bold uppercase tracking-wider shadow-[0_0_16px_rgba(255,21,56,0.45)]">
                      <Sparkles className="w-3 h-3" />
                      Most Popular
                    </span>
                  ) : (
                    <span />
                  )}

                  {isCurrent && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[11px] font-semibold">
                      <Check className="w-3 h-3" />
                      Current Plan
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3 mb-3">
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${visual.iconBg}`}>
                    <IconComponent className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-white">{planItem.label}</h2>
                    <p className="text-xs text-zinc-400">{visual.tagline}</p>
                  </div>
                </div>

                <div className="mt-2 mb-4 pb-4 border-b border-white/[0.07]">
                  <div className="flex items-baseline gap-1">
                    {price !== null ? (
                      <>
                        <span className="text-4xl font-extrabold text-white tracking-tight">
                          ₹{price}
                        </span>
                        <span className="text-xs text-zinc-400 font-medium">/{duration}</span>
                      </>
                    ) : (
                      <span className="text-lg font-bold text-zinc-400">
                        Price Unconfirmed ({duration})
                      </span>
                    )}
                  </div>
                </div>

                {/* Highlighted Daily Download Quota */}
                <div className="mb-5 rounded-xl bg-white/[0.04] border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between">
                  <span className="text-xs text-zinc-400 font-medium">Daily Downloads</span>
                  <span className="text-sm font-bold text-white">
                    {planItem.entitlements.isDownloadUnlimited
                      ? "Unlimited / day"
                      : `${planItem.entitlements.dailyDownloadLimit} / day`}
                  </span>
                </div>

                {/* Benefits */}
                <ul className="space-y-2.5 flex-1 mb-6">
                  {visual.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5 text-xs sm:text-sm text-zinc-300">
                      <span className="mt-0.5 w-4 h-4 rounded-full bg-white/[0.07] flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3 text-[#FF4D6A]" />
                      </span>
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  disabled={checkoutDisabled || (isCurrent && planItem.plan === "free")}
                  onClick={() => handleCheckout(planItem)}
                  className={`w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-semibold transition-all ${
                    isCurrent && planItem.plan === "free"
                      ? "bg-white/[0.06] border border-white/[0.12] text-zinc-300 cursor-default"
                      : checkoutDisabled
                      ? "bg-white/[0.04] border border-white/[0.08] text-zinc-500 cursor-not-allowed"
                      : isMostPopular
                      ? "bg-gradient-to-r from-[#FF1538] to-[#C80025] text-white hover:brightness-110 shadow-[0_0_24px_rgba(255,21,56,0.35)]"
                      : "bg-white/[0.09] hover:bg-[#FF1538] text-white border border-white/[0.12] hover:border-[#FF1538]"
                  }`}
                >
                  {isBusy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      {planItem.plan !== "free" && !isDowngrade && (
                        <CreditCard className="w-4 h-4" />
                      )}
                      {buttonText}
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        {/* Feature Comparison Matrix */}
        <div className="mt-12 rounded-2xl bg-[#0F0F13] border border-white/[0.08] overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
            <h2 className="text-lg font-bold text-white">Plan Comparison</h2>
            <span className="text-xs text-zinc-400 inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#FF4D6A]" />
              Quotas reset daily at 00:00 UTC
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-white/[0.03] text-zinc-400">
                <tr>
                  <th className="px-5 py-3 font-semibold">Feature</th>
                  {plans.map((p) => (
                    <th key={p.plan} className="px-5 py-3 font-semibold text-white">
                      {p.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-zinc-300">
                <tr>
                  <td className="px-5 py-3 font-medium text-zinc-400">Monthly Price</td>
                  {plans.map((p) => (
                    <td key={p.plan} className="px-5 py-3 font-semibold text-white">
                      ₹{p.pricesInr.monthly ?? "—"}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-5 py-3 font-medium text-zinc-400">Daily Video Downloads</td>
                  {plans.map((p) => (
                    <td key={p.plan} className="px-5 py-3">
                      {p.entitlements.isDownloadUnlimited
                        ? "Unlimited"
                        : `${p.entitlements.dailyDownloadLimit} / day`}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-5 py-3 font-medium text-zinc-400">Daily Watch Limit</td>
                  {plans.map((p) => (
                    <td key={p.plan} className="px-5 py-3">
                      {p.entitlements.isWatchUnlimited
                        ? "Unlimited"
                        : `${p.entitlements.dailyWatchMinutesLimit} min / day`}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-5 py-3 font-medium text-zinc-400">Max Streaming Quality</td>
                  {plans.map((p) => (
                    <td key={p.plan} className="px-5 py-3">
                      {p.entitlements.maxStreamingQuality}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-5 py-3 font-medium text-zinc-400">Premium Videos</td>
                  {plans.map((p) => (
                    <td key={p.plan} className="px-5 py-3">
                      {p.entitlements.premiumVideosAccess ? (
                        <Check className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <X className="w-4 h-4 text-zinc-600" />
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-5 py-3 font-medium text-zinc-400">Premium Courses</td>
                  {plans.map((p) => (
                    <td key={p.plan} className="px-5 py-3">
                      {p.entitlements.premiumCoursesAccess ? (
                        <Check className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <X className="w-4 h-4 text-zinc-600" />
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-5 py-3 font-medium text-zinc-400">Ad-Free Experience</td>
                  {plans.map((p) => (
                    <td key={p.plan} className="px-5 py-3">
                      {p.entitlements.adFree ? (
                        <Check className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <X className="w-4 h-4 text-zinc-600" />
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-5 py-3 font-medium text-zinc-400">Exclusive Gold Content</td>
                  {plans.map((p) => (
                    <td key={p.plan} className="px-5 py-3">
                      {p.entitlements.exclusiveGoldContent ? (
                        <Check className="w-4 h-4 text-amber-300" />
                      ) : (
                        <X className="w-4 h-4 text-zinc-600" />
                      )}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
