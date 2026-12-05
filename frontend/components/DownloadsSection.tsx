"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Download,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldAlert,
  Loader2,
  Film,
} from "lucide-react";
import {
  DownloadQuotaSummary,
  DownloadRecordItem,
  getDownloadHistory,
  retryVideoDownload,
  resolveBackendStreamUrl,
} from "@/lib/api";

interface DownloadsSectionProps {
  token: string;
}

const formatFileSize = (bytes: number): string => {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
};

const formatDateTime = (iso?: string | null): string => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const STATUS_BADGES: Record<
  string,
  { label: string; className: string; icon: React.ReactNode }
> = {
  completed: {
    label: "Completed",
    className: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
  },
  duplicate_reuse: {
    label: "Reused (24h)",
    className: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
  },
  reserved: {
    label: "Reserved",
    className: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    icon: <Clock className="h-3.5 w-3.5" />,
  },
  streaming: {
    label: "Streaming",
    className: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    icon: <Loader2 className="h-3.5 w-3.5 animate-spin" />,
  },
  failed: {
    label: "Failed",
    className: "bg-[#FF1538]/15 text-[#FF6B81] border-[#FF1538]/30",
    icon: <XCircle className="h-3.5 w-3.5" />,
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-zinc-500/15 text-zinc-300 border-zinc-500/30",
    icon: <XCircle className="h-3.5 w-3.5" />,
  },
};

export default function DownloadsSection({ token }: DownloadsSectionProps) {
  const [downloads, setDownloads] = useState<DownloadRecordItem[]>([]);
  const [quota, setQuota] = useState<DownloadQuotaSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await getDownloadHistory(token, 1);
      if (res.success) {
        setDownloads(res.downloads || []);
        setQuota(res.quota || null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load downloads.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleRetry = async (downloadId: string) => {
    setRetryingId(downloadId);
    setNotice(null);
    setError(null);
    try {
      const res = await retryVideoDownload(downloadId, token);
      if (res.success && res.streamUrl) {
        setQuota(res.quota);
        const link = document.createElement("a");
        link.href = resolveBackendStreamUrl(res.streamUrl);
        link.rel = "noopener";
        document.body.appendChild(link);
        link.click();
        link.remove();
        setNotice("Download retry started.");
        setTimeout(() => {
          loadHistory();
        }, 1200);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Retry failed.");
    } finally {
      setRetryingId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="h-24 rounded-2xl bg-[#151515]" />
          <div className="h-24 rounded-2xl bg-[#151515]" />
          <div className="h-24 rounded-2xl bg-[#151515]" />
        </div>
        <div className="h-44 rounded-2xl bg-[#151515]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Subscription & Quota Banners */}
      {quota?.expiredPaidSubscription && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-sm text-amber-200">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400 mt-0.5" />
          <div>
            <p className="font-semibold">
              Your {quota.configuredPlan.toUpperCase()} subscription has expired.
            </p>
            <p className="text-xs text-amber-200/80 mt-0.5">
              Paid download privileges are disabled. Free plan limits ({quota.dailyLimit}/day,{" "}
              {quota.monthlyLimit}/month) are currently applied.
            </p>
          </div>
        </div>
      )}

      {quota && (quota.dailyRemaining === 0 || quota.monthlyRemaining === 0) && (
        <div className="flex items-start gap-3 rounded-2xl border border-[#FF1538]/35 bg-[#FF1538]/10 p-4 text-sm text-[#FFB3BE]">
          <ShieldAlert className="h-5 w-5 shrink-0 text-[#FF4D6A] mt-0.5" />
          <div>
            <p className="font-semibold">
              {quota.dailyRemaining === 0
                ? "Daily download quota exhausted"
                : "Monthly download quota exhausted"}
            </p>
            <p className="text-xs text-zinc-300 mt-0.5">
              {quota.dailyRemaining === 0
                ? `Resets at 00:00 UTC (${formatDateTime(quota.dailyResetsAt)}).`
                : `Resets on the 1st at 00:00 UTC (${formatDateTime(quota.monthlyResetsAt)}).`}{" "}
              Re-downloading videos already completed in the last 24 hours does not consume quota.
            </p>
          </div>
        </div>
      )}

      {/* Quota Summary Cards */}
      {quota && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4">
            <p className="text-xs uppercase tracking-wider text-zinc-400">Active Plan</p>
            <p className="mt-1 text-xl font-bold text-white">{quota.planLabel}</p>
            <p className="mt-1 text-xs text-zinc-400">
              {quota.dailyLimit}/day • {quota.monthlyLimit}/month
            </p>
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4">
            <p className="text-xs uppercase tracking-wider text-zinc-400">Remaining Daily Quota</p>
            <p className="mt-1 text-xl font-bold text-white" data-testid="daily-remaining">
              {quota.dailyRemaining} / {quota.dailyLimit}
            </p>
            <p className="mt-1 text-xs text-zinc-400">Resets 00:00 UTC</p>
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4">
            <p className="text-xs uppercase tracking-wider text-zinc-400">Remaining Monthly Quota</p>
            <p className="mt-1 text-xl font-bold text-white" data-testid="monthly-remaining">
              {quota.monthlyRemaining} / {quota.monthlyLimit}
            </p>
            <p className="mt-1 text-xs text-zinc-400">Resets 1st 00:00 UTC</p>
          </div>
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-[#FF1538]/30 bg-[#FF1538]/10 px-4 py-2.5 text-xs text-[#FFB3BE]">
          {error}
        </div>
      )}

      {/* Header + Refresh */}
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-white flex items-center gap-2">
          <Download className="h-4 w-4 text-[#FF1538]" />
          Download History ({downloads.length})
        </h3>
        <button
          type="button"
          onClick={loadHistory}
          className="flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#1A1A1A] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-[#242424] cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {downloads.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-[#121212] py-12 text-center">
          <Film className="h-10 w-10 text-zinc-500 mb-3" />
          <p className="text-sm font-semibold text-white">No downloads yet</p>
          <p className="text-xs text-zinc-400 mt-1">
            Videos you download will appear here with status and quota usage.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {downloads.map((item) => {
            const badge = STATUS_BADGES[item.status] || STATUS_BADGES.reserved;
            return (
              <div
                key={item._id || item.downloadId}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#141414] p-3.5"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="h-16 w-28 shrink-0 overflow-hidden rounded-xl bg-zinc-900 border border-white/[0.06]">
                    {item.video?.thumbnailUrl ? (
                      <img
                        src={item.video.thumbnailUrl}
                        alt={item.video.title || "Video thumbnail"}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-zinc-600">
                        <Film className="h-5 w-5" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    {item.video?._id ? (
                      <Link
                        href={`/watch/${item.video._id}`}
                        className="block truncate text-sm font-semibold text-white hover:text-[#FF4D6A]"
                      >
                        {item.video.title}
                      </Link>
                    ) : (
                      <p className="text-sm font-semibold text-zinc-400 italic">
                        Unavailable video
                      </p>
                    )}
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                      <span>{formatDateTime(item.completedAt || item.reservedAt || item.createdAt)}</span>
                      <span>•</span>
                      <span>{formatFileSize(item.fileSizeBytes)}</span>
                      <span>•</span>
                      <span className="uppercase font-medium text-zinc-300">
                        {item.planUsed} plan
                      </span>
                    </div>
                    {item.failureReason && item.status === "failed" && (
                      <p className="mt-1 text-xs text-[#FF6B81]">{item.failureReason}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${badge.className}`}
                  >
                    {badge.icon}
                    {badge.label}
                  </span>

                  {item.status === "failed" && (
                    <button
                      type="button"
                      onClick={() => handleRetry(item.downloadId)}
                      disabled={retryingId === item.downloadId}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#FF1538] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#e01230] disabled:opacity-50 cursor-pointer"
                    >
                      {retryingId === item.downloadId ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5" />
                      )}
                      Retry
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

