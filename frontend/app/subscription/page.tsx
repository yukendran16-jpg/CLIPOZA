"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Crown,
  Download,
  Clock,
  ShieldCheck,
  Receipt,
  FileDown,
  AlertTriangle,
  ArrowUpRight,
  XCircle,
  Loader2,
  Mail,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  ApiError,
  MembershipDashboardResponse,
  cancelMembershipSubscription,
  downloadMembershipInvoiceHtml,
  getMembershipDashboard,
  scheduleMembershipDowngrade,
} from "@/lib/api";

export default function SubscriptionDashboardPage() {
  const { token, isAuthenticated, loading: authLoading } = useAuth();
  const [data, setData] = useState<MembershipDashboardResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");
  const [actionMsg, setActionMsg] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const fetchDashboard = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const res = await getMembershipDashboard(token);
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load subscription dashboard.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated || !token) {
      setLoading(false);
      return;
    }
    fetchDashboard();
  }, [authLoading, isAuthenticated, token, fetchDashboard]);

  const handleCancel = async () => {
    if (!token) return;
    setBusyAction("cancel");
    setActionMsg(null);
    try {
      const res = await cancelMembershipSubscription(token, "Cancelled from subscription dashboard");
      setActionMsg({
        type: "success",
        text: `Subscription cancelled. Paid access remains valid until ${
          res.validUntil ? new Date(res.validUntil).toLocaleDateString() : "expiry"
        }.`,
      });
      await fetchDashboard();
    } catch (err) {
      setActionMsg({
        type: "error",
        text: err instanceof ApiError ? err.message : "Failed to cancel subscription.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleScheduleDowngrade = async (targetPlan: "free" | "bronze" | "silver") => {
    if (!token) return;
    setBusyAction(`downgrade_${targetPlan}`);
    setActionMsg(null);
    try {
      const res = await scheduleMembershipDowngrade(token, targetPlan);
      setActionMsg({
        type: "success",
        text: `Downgrade to ${targetPlan.toUpperCase()} scheduled for ${
          res.effectiveAt ? new Date(res.effectiveAt).toLocaleDateString() : "period expiry"
        }.`,
      });
      await fetchDashboard();
    } catch (err) {
      setActionMsg({
        type: "error",
        text: err instanceof ApiError ? err.message : "Failed to schedule downgrade.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadInvoice = async (invoiceNumber: string) => {
    if (!token) return;
    setBusyAction(`inv_${invoiceNumber}`);
    try {
      const html = await downloadMembershipInvoiceHtml(token, invoiceNumber);
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `CLIPOZA-Invoice-${invoiceNumber}.html`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setActionMsg({
        type: "error",
        text: err instanceof ApiError ? err.message : "Failed to download invoice.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-screen bg-[#070709] text-zinc-200 flex items-center justify-center">
        <div className="inline-flex items-center gap-2 text-sm text-zinc-400">
          <Loader2 className="w-4 h-4 animate-spin text-[#FF1538]" />
          Loading your subscription dashboard...
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#070709] text-zinc-200 flex flex-col items-center justify-center px-4 text-center">
        <Crown className="w-10 h-10 text-[#FF1538] mb-3" />
        <h1 className="text-2xl font-bold text-white">Sign in to manage your subscription</h1>
        <p className="mt-2 text-sm text-zinc-400 max-w-md">
          View your current plan, daily download &amp; watch allowances, billing history, and
          downloadable CLIPOZA invoices.
        </p>
        <Link
          href="/login?redirect=/subscription"
          className="mt-5 px-5 py-2.5 rounded-xl bg-[#FF1538] text-white text-sm font-semibold hover:brightness-110"
        >
          Sign In
        </Link>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#070709] text-zinc-200 flex flex-col items-center justify-center px-4 text-center">
        <AlertTriangle className="w-8 h-8 text-amber-400 mb-3" />
        <p className="text-sm text-rose-300">{error || "Unable to load subscription data."}</p>
        <button
          type="button"
          onClick={fetchDashboard}
          className="mt-4 px-4 py-2 rounded-xl bg-white/10 text-sm text-white hover:bg-white/15"
        >
          Retry
        </button>
      </div>
    );
  }

  const { membership, entitlements, usage, billingHistory, diagnostics } = data;
  const isPaid = membership.plan !== "free";

  return (
    <div className="min-h-screen bg-[#070709] text-zinc-100 pb-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white flex items-center gap-2.5">
              <Crown className="w-7 h-7 text-[#FF1538]" />
              My Subscription &amp; Billing
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Manage your CLIPOZA membership tier, daily usage allowances, and Razorpay Test
              Mode invoices.
            </p>
          </div>
          <Link
            href="/plans"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#FF1538] to-[#B80022] text-white text-sm font-semibold hover:brightness-110 shadow-[0_0_24px_rgba(255,21,56,0.3)]"
          >
            {isPaid ? "Upgrade or Renew Plan" : "Explore Paid Plans"}
            <ArrowUpRight className="w-4 h-4" />
          </Link>
        </div>

        {actionMsg && (
          <div
            className={`px-4 py-3 rounded-xl border text-sm ${
              actionMsg.type === "success"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                : "bg-rose-500/10 border-rose-500/30 text-rose-300"
            }`}
          >
            {actionMsg.text}
          </div>
        )}

        {/* Current Plan & Validity Card */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 rounded-2xl bg-[#0F0F13] border border-white/[0.08] p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <span className="text-xs uppercase tracking-wider text-zinc-400 font-semibold">
                  Active Membership
                </span>
                <div className="mt-1 flex items-center gap-3">
                  <h2 className="text-3xl font-extrabold text-white">{membership.label}</h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase ${
                      membership.status === "active"
                        ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                        : membership.status === "cancelled"
                        ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                        : "bg-zinc-700/40 text-zinc-300 border border-white/10"
                    }`}
                  >
                    {membership.status}
                  </span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-zinc-400">Max Quality</div>
                <div className="text-base font-bold text-white">
                  {entitlements.maxStreamingQuality}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3">
                <div className="text-[11px] text-zinc-400">Start Date</div>
                <div className="mt-1 text-xs sm:text-sm font-semibold text-white">
                  {membership.startDate
                    ? new Date(membership.startDate).toLocaleDateString()
                    : "—"}
                </div>
              </div>
              <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3">
                <div className="text-[11px] text-zinc-400">Expiry Date</div>
                <div className="mt-1 text-xs sm:text-sm font-semibold text-white">
                  {membership.expiryDate
                    ? new Date(membership.expiryDate).toLocaleDateString()
                    : "No expiry"}
                </div>
              </div>
              <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3">
                <div className="text-[11px] text-zinc-400">Remaining Validity</div>
                <div className="mt-1 text-xs sm:text-sm font-semibold text-white">
                  {isPaid ? `${membership.remainingDays} days` : "Unlimited"}
                </div>
              </div>
              <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3">
                <div className="text-[11px] text-zinc-400">Billing Cycle</div>
                <div className="mt-1 text-xs sm:text-sm font-semibold text-white capitalize">
                  {membership.billingDuration}
                </div>
              </div>
            </div>

            {membership.pendingDowngradePlan && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs sm:text-sm text-amber-200">
                Scheduled change: switching to{" "}
                <strong className="uppercase">{membership.pendingDowngradePlan}</strong> on{" "}
                {membership.pendingDowngradeEffectiveAt
                  ? new Date(membership.pendingDowngradeEffectiveAt).toLocaleDateString()
                  : "expiry"}
                .
              </div>
            )}

            {isPaid && (
              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-white/[0.06]">
                {membership.plan !== "bronze" && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleScheduleDowngrade("bronze")}
                    className="px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-semibold text-zinc-200 disabled:opacity-50"
                  >
                    Schedule Downgrade to Bronze
                  </button>
                )}
                {membership.status === "active" && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleCancel}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-semibold text-rose-300 disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    {busyAction === "cancel" ? "Cancelling..." : "Cancel Subscription"}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Daily Usage Card */}
          <div className="rounded-2xl bg-[#0F0F13] border border-white/[0.08] p-6 space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#FF1538]" />
              Today&apos;s Allowances
            </h3>

            <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-4">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <Download className="w-3.5 h-3.5 text-[#FF4D6A]" />
                  Daily Downloads
                </span>
                <span>
                  {usage.isDownloadUnlimited
                    ? "Unlimited"
                    : `${usage.downloadsUsedToday} / ${usage.dailyDownloadLimit}`}
                </span>
              </div>
              <div className="mt-1.5 text-sm font-bold text-white">
                {usage.isDownloadUnlimited
                  ? "Unlimited remaining today"
                  : `${usage.downloadsRemainingToday} remaining today`}
              </div>
            </div>

            <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-4">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  Daily Watch Time
                </span>
                <span>
                  {usage.isWatchUnlimited
                    ? "Unlimited"
                    : `${usage.watchMinutesUsedToday} / ${usage.dailyWatchMinutesLimit} min`}
                </span>
              </div>
              <div className="mt-1.5 text-sm font-bold text-white">
                {usage.isWatchUnlimited
                  ? "Unlimited watch time"
                  : `${usage.watchMinutesRemainingToday} min remaining today`}
              </div>
            </div>

            <div className="pt-1 text-[11px] text-zinc-500 space-y-1">
              <div className="flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" />
                Email Receipts:{" "}
                {diagnostics.emailConfigured ? "Configured" : "Not configured on server"}
              </div>
              <div>
                Next UTC Quota Reset: {new Date(usage.nextResetAt).toLocaleString()}
              </div>
            </div>
          </div>
        </div>

        {/* Billing History */}
        <div className="rounded-2xl bg-[#0F0F13] border border-white/[0.08] overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Receipt className="w-5 h-5 text-[#FF1538]" />
              Billing History &amp; Invoices
            </h2>
            <span className="text-xs text-zinc-400">
              {billingHistory.length} transaction{billingHistory.length === 1 ? "" : "s"}
            </span>
          </div>

          {billingHistory.length === 0 ? (
            <div className="p-8 text-center text-sm text-zinc-400">
              No payment transactions yet. Upgrade to Bronze, Silver, or Gold on{" "}
              <Link href="/plans" className="text-[#FF5A75] hover:underline">
                Subscription Plans
              </Link>
              .
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-white/[0.03] text-zinc-400">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Date</th>
                    <th className="px-5 py-3 font-semibold">Plan</th>
                    <th className="px-5 py-3 font-semibold">Amount</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 font-semibold">Razorpay Order</th>
                    <th className="px-5 py-3 font-semibold text-right">Invoice</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-zinc-300">
                  {billingHistory.map((item) => (
                    <tr key={item.id} className="hover:bg-white/[0.02]">
                      <td className="px-5 py-3 whitespace-nowrap">
                        {new Date(item.paidAt || item.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-3 capitalize font-medium text-white">
                        {item.plan} ({item.billingDuration})
                      </td>
                      <td className="px-5 py-3 font-semibold text-white">
                        ₹{item.amountInr}
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase ${
                            item.status === "paid"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : item.status === "failed"
                              ? "bg-rose-500/15 text-rose-300"
                              : item.status === "cancelled"
                              ? "bg-amber-500/15 text-amber-300"
                              : "bg-zinc-700/50 text-zinc-300"
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-zinc-400">
                        {item.orderId}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {item.invoiceNumber ? (
                          <button
                            type="button"
                            disabled={busyAction === `inv_${item.invoiceNumber}`}
                            onClick={() => handleDownloadInvoice(item.invoiceNumber!)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-[#FF1538] text-xs font-semibold text-white transition-colors"
                          >
                            <FileDown className="w-3.5 h-3.5" />
                            {item.invoiceNumber}
                          </button>
                        ) : (
                          <span className="text-xs text-zinc-500">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

