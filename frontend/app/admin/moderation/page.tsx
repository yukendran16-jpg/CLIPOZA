"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import {
  AdminMembershipOverviewResponse,
  DownloadRecordItem,
  ModerationActionType,
  ModerationAuditLogItem,
  ModerationReportItem,
  downloadMembershipInvoiceHtml,
  getAdminDownloadAudit,
  getAdminMembershipOverview,
  getModerationAuditLogs,
  getModerationReports,
  submitModerationDecision,
} from "@/lib/api";
import { formatTimeAgo } from "@/lib/formatters";
import {
  ShieldAlert,
  CheckCircle2,
  XCircle,
  EyeOff,
  Trash2,
  RotateCcw,
  Loader2,
  ClipboardList,
  AlertCircle,
  Download,
  Crown,
  FileDown,
} from "lucide-react";

export default function AdminModerationPage() {
  const { user, token, isAuthenticated, loading: authLoading } = useAuth();

  const [tab, setTab] = useState<"reports" | "audit" | "downloads" | "memberships">("reports");
  const [statusFilter, setStatusFilter] = useState<"pending" | "resolved" | "dismissed" | "all">(
    "pending"
  );
  const [reports, setReports] = useState<ModerationReportItem[]>([]);
  const [logs, setLogs] = useState<ModerationAuditLogItem[]>([]);
  const [downloadRecords, setDownloadRecords] = useState<DownloadRecordItem[]>([]);
  const [downloadSummary, setDownloadSummary] = useState<{
    suspiciousCount: number;
    failedCount: number;
    completedCount: number;
  } | null>(null);
  const [suspiciousOnly, setSuspiciousOnly] = useState<boolean>(false);
  const [membershipOverview, setMembershipOverview] =
    useState<AdminMembershipOverviewResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const [busyReportId, setBusyReportId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isAdmin = Boolean(isAuthenticated && user?.role === "admin");

  const loadData = async () => {
    if (!token || !isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      if (tab === "reports") {
        const res = await getModerationReports(token, statusFilter, 1);
        setReports(res.reports || []);
      } else if (tab === "audit") {
        const res = await getModerationAuditLogs(token, 1);
        setLogs(res.logs || []);
      } else if (tab === "downloads") {
        const res = await getAdminDownloadAudit(token, 1, suspiciousOnly);
        setDownloadRecords(res.records || []);
        setDownloadSummary(res.summary || null);
      } else {
        const res = await getAdminMembershipOverview(token);
        setMembershipOverview(res);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load moderation queue.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading) {
      loadData();
    }
  }, [authLoading, isAdmin, token, tab, statusFilter, suspiciousOnly]);

  const handleDecision = async (reportId: string, action: ModerationActionType) => {
    if (!token || busyReportId) return;
    setBusyReportId(reportId);
    setNotice(null);
    try {
      const res = await submitModerationDecision(
        reportId,
        action,
        noteById[reportId] || "",
        token
      );
      if (res.success) {
        setNotice(res.message || "Moderation decision saved.");
        await loadData();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to apply decision.");
    } finally {
      setBusyReportId(null);
    }
  };

  if (authLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-[#FF1538]" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <ShieldAlert className="mx-auto h-12 w-12 text-[#FF1538]" />
        <h1 className="text-2xl font-bold text-white">Administrator Moderation</h1>
        <p className="text-sm text-[#A1A1AA]">
          Please sign in with an administrator account to access comment moderation.
        </p>
        <Link
          href="/login?redirect=/admin/moderation"
          className="inline-flex items-center rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] px-5 py-2 text-sm font-semibold text-white"
        >
          Sign In
        </Link>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-3">
        <ShieldAlert className="mx-auto h-12 w-12 text-[#FF4D6A]" />
        <h1 className="text-2xl font-bold text-white">Access Restricted</h1>
        <p className="text-sm text-[#A1A1AA]">
          Administrator permissions are required to review reports and moderation audit logs.
        </p>
        <Link
          href="/"
          className="inline-flex items-center rounded-full border border-white/15 px-4 py-2 text-sm text-white hover:bg-white/10"
        >
          Back to Home
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
            <ShieldAlert className="h-6 w-6 text-[#FF1538]" />
            <span>CLIPOZA Moderation Center</span>
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#A1A1AA]">
            Review reported comments, inspect context, and record audited moderation decisions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("reports")}
            className={`rounded-full px-4 py-1.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              tab === "reports"
                ? "bg-gradient-to-r from-[#FF1538] to-[#A90020] text-white"
                : "bg-[#151515] text-[#A1A1AA] hover:text-white"
            }`}
          >
            Reports Queue
          </button>
          <button
            type="button"
            onClick={() => setTab("audit")}
            className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              tab === "audit"
                ? "bg-gradient-to-r from-[#FF1538] to-[#A90020] text-white"
                : "bg-[#151515] text-[#A1A1AA] hover:text-white"
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            <span>Audit Logs</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("downloads")}
            className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              tab === "downloads"
                ? "bg-gradient-to-r from-[#FF1538] to-[#A90020] text-white"
                : "bg-[#151515] text-[#A1A1AA] hover:text-white"
            }`}
          >
            <Download className="h-4 w-4" />
            <span>Download Audit</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("memberships")}
            className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              tab === "memberships"
                ? "bg-gradient-to-r from-[#FF1538] to-[#A90020] text-white"
                : "bg-[#151515] text-[#A1A1AA] hover:text-white"
            }`}
          >
            <Crown className="h-4 w-4" />
            <span>Subscriptions</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 px-4 py-2.5 text-xs sm:text-sm text-emerald-300">
          {notice}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-900/40 bg-red-950/30 px-4 py-3 text-xs sm:text-sm text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {tab === "reports" && (
        <>
          <div className="flex flex-wrap gap-2">
            {(["pending", "resolved", "dismissed", "all"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`rounded-full px-3.5 py-1 text-xs font-medium capitalize transition-colors cursor-pointer ${
                  statusFilter === s
                    ? "bg-white text-black font-semibold"
                    : "bg-[#151515] border border-white/10 text-[#A1A1AA] hover:text-white"
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-[#FF1538]" />
            </div>
          ) : reports.length === 0 ? (
            <div className="rounded-2xl border border-white/[0.08] bg-[#121212]/80 p-10 text-center text-sm text-[#A1A1AA]">
              No {statusFilter === "all" ? "" : statusFilter} reports found.
            </div>
          ) : (
            <div className="space-y-4">
              {reports.map((rep) => (
                <div
                  key={rep._id}
                  className="rounded-2xl border border-white/[0.08] bg-[#121212]/90 p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[#FF1538]/15 border border-[#FF1538]/30 px-2.5 py-0.5 text-xs font-semibold text-[#FF4D6A]">
                        {rep.reason}
                      </span>
                      <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[11px] uppercase text-zinc-300">
                        Report: {rep.status}
                      </span>
                      {rep.comment?.moderationStatus && (
                        <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[11px] uppercase text-amber-300">
                          Comment: {rep.comment.moderationStatus}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-[#A1A1AA]">
                      Reported {formatTimeAgo(rep.createdAt)} by @{rep.reporter?.username || "user"}
                    </span>
                  </div>

                  {rep.video && (
                    <div className="text-xs text-[#A1A1AA]">
                      Video:{" "}
                      <Link
                        href={`/watch/${rep.video._id}`}
                        className="text-white hover:text-[#FF4D6A] underline"
                      >
                        {rep.video.title}
                      </Link>
                    </div>
                  )}

                  <div className="rounded-xl border border-white/[0.08] bg-[#151515] p-3 space-y-1">
                    <p className="text-xs text-[#A1A1AA]">
                      Comment by @{rep.comment?.user?.username || "unknown"} • Reports:{" "}
                      {rep.comment?.reportCount ?? 1}
                    </p>
                    <p className="text-sm text-white whitespace-pre-wrap">
                      {rep.comment?.text || "[Unavailable]"}
                    </p>
                  </div>

                  {rep.details && (
                    <p className="text-xs text-zinc-300">
                      <span className="font-semibold text-zinc-400">Reporter note:</span>{" "}
                      {rep.details}
                    </p>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="text"
                      value={noteById[rep._id] || ""}
                      onChange={(e) =>
                        setNoteById((prev) => ({ ...prev, [rep._id]: e.target.value }))
                      }
                      placeholder="Optional moderation note for audit log..."
                      className="flex-1 rounded-xl border border-white/10 bg-[#151515] px-3 py-1.5 text-xs text-white placeholder-[#A1A1AA] focus:border-[#FF1538] focus:outline-none"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyReportId === rep._id}
                        onClick={() => handleDecision(rep._id, "DISMISS_REPORT")}
                        className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10 cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Dismiss</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyReportId === rep._id}
                        onClick={() => handleDecision(rep._id, "RESOLVE_REPORT")}
                        className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Resolve (Keep)</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyReportId === rep._id}
                        onClick={() => handleDecision(rep._id, "HIDE_COMMENT")}
                        className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20 cursor-pointer disabled:opacity-50"
                      >
                        <EyeOff className="h-3.5 w-3.5" />
                        <span>Hide</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyReportId === rep._id}
                        onClick={() => handleDecision(rep._id, "REMOVE_COMMENT")}
                        className="inline-flex items-center gap-1 rounded-full bg-[#FF1538] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#D90F2E] cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                      {rep.comment &&
                        (rep.comment.moderationStatus === "hidden" ||
                          rep.comment.moderationStatus === "removed") && (
                          <button
                            type="button"
                            disabled={busyReportId === rep._id}
                            onClick={() => handleDecision(rep._id, "RESTORE_COMMENT")}
                            className="inline-flex items-center gap-1 rounded-full border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20 cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Restore</span>
                          </button>
                        )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === "audit" && (
        <div className="space-y-3">
          {loading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-[#FF1538]" />
            </div>
          ) : logs.length === 0 ? (
            <div className="rounded-2xl border border-white/[0.08] bg-[#121212]/80 p-10 text-center text-sm text-[#A1A1AA]">
              No moderation audit records yet.
            </div>
          ) : (
            logs.map((log) => (
              <div
                key={log._id}
                className="rounded-xl border border-white/[0.08] bg-[#121212]/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#FF4D6A]">{log.action}</span>
                    <span className="text-zinc-400">
                      by @{log.admin?.username || "admin"}
                    </span>
                    <span className="text-zinc-500">
                      ({log.previousStatus} -&gt; {log.newStatus})
                    </span>
                  </div>
                  {log.targetComment && (
                    <p className="text-zinc-300 line-clamp-1">
                      Comment: &ldquo;{log.targetComment.text}&rdquo;
                    </p>
                  )}
                  {log.note && <p className="text-zinc-400">Note: {log.note}</p>}
                </div>
                <span className="text-zinc-500 shrink-0">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      )}
      {tab === "downloads" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {downloadSummary && (
              <div className="flex flex-wrap gap-3 text-xs">
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-emerald-300">
                  Completed: {downloadSummary.completedCount}
                </span>
                <span className="rounded-full border border-[#FF1538]/30 bg-[#FF1538]/10 px-3 py-1 text-[#FF6B81]">
                  Failed: {downloadSummary.failedCount}
                </span>
                <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-amber-300">
                  Suspicious Flagged: {downloadSummary.suspiciousCount}
                </span>
              </div>
            )}
            <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={suspiciousOnly}
                onChange={(e) => setSuspiciousOnly(e.target.checked)}
                className="rounded border-white/20 bg-black"
              />
              <span>Show suspicious only</span>
            </label>
          </div>

          {loading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-[#FF1538]" />
            </div>
          ) : downloadRecords.length === 0 ? (
            <div className="rounded-2xl border border-white/[0.08] bg-[#121212]/80 p-10 text-center text-sm text-[#A1A1AA]">
              No download audit records found.
            </div>
          ) : (
            <div className="space-y-2.5">
              {downloadRecords.map((rec) => (
                <div
                  key={rec._id || rec.downloadId}
                  className="rounded-xl border border-white/[0.08] bg-[#121212]/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-white">
                        @{rec.user?.username || "unknown"}
                      </span>
                      <span className="uppercase text-[10px] rounded bg-white/10 px-2 py-0.5 text-zinc-300">
                        {rec.planUsed}
                      </span>
                      <span className="font-semibold text-[#FF4D6A]">{rec.status}</span>
                      {rec.suspiciousFlags && rec.suspiciousFlags.length > 0 && (
                        <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                          {rec.suspiciousFlags.join(", ")}
                        </span>
                      )}
                    </div>
                    <p className="text-zinc-300">
                      Video: {rec.video?.title || "Unavailable"} • IP: {rec.ipAddress || "—"} •{" "}
                      {rec.deviceType} / {rec.browser} ({rec.os})
                    </p>
                  </div>
                  <span className="text-zinc-500 shrink-0">
                    {new Date(rec.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "memberships" && membershipOverview && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-white/[0.08] bg-[#121216] p-4">
              <div className="text-zinc-400">Test-Mode Paid Revenue</div>
              <div className="mt-1 text-xl font-bold text-white">
                ₹{membershipOverview.summary.totalPaidRevenueInr}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#121216] p-4">
              <div className="text-zinc-400">Paid Transactions</div>
              <div className="mt-1 text-xl font-bold text-white">
                {membershipOverview.summary.totalPaidTransactions}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#121216] p-4">
              <div className="text-zinc-400">Razorpay Gateway</div>
              <div className="mt-1 text-sm font-semibold text-white">
                {membershipOverview.summary.gatewayConfigured
                  ? "Configured (Test Mode)"
                  : "Not Configured"}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#121216] p-4 space-y-2">
            <h3 className="text-sm font-bold text-white">Recent Payment Transactions</h3>
            {membershipOverview.payments.length === 0 ? (
              <p className="text-xs text-zinc-400">No Razorpay payment records yet.</p>
            ) : (
              <div className="space-y-2">
                {membershipOverview.payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-black/30 px-3 py-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">
                          @{p.user?.username || "unknown"}
                        </span>
                        <span className="uppercase text-[10px] rounded bg-white/10 px-2 py-0.5 text-zinc-300">
                          {p.plan} ({p.billingDuration})
                        </span>
                        <span className="font-semibold text-[#FF4D6A] uppercase">{p.status}</span>
                        <span className="text-zinc-200 font-semibold">₹{p.amountInr}</span>
                      </div>
                      <p className="text-zinc-400 font-mono text-[11px]">
                        Order: {p.orderId}
                        {p.paymentId ? ` • Pay: ${p.paymentId}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {p.invoiceNumber && token && (
                        <button
                          type="button"
                          onClick={async () => {
                            const html = await downloadMembershipInvoiceHtml(token, p.invoiceNumber!);
                            const blob = new Blob([html], { type: "text/html;charset=utf-8" });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement("a");
                            a.href = url;
                            a.download = `CLIPOZA-Invoice-${p.invoiceNumber}.html`;
                            document.body.appendChild(a);
                            a.click();
                            a.remove();
                            URL.revokeObjectURL(url);
                          }}
                          className="inline-flex items-center gap-1 rounded bg-white/10 hover:bg-[#FF1538] px-2.5 py-1 text-[11px] font-semibold text-white"
                        >
                          <FileDown className="w-3 h-3" />
                          {p.invoiceNumber}
                        </button>
                      )}
                      <span className="text-zinc-500">
                        {new Date(p.paidAt || p.createdAt).toLocaleString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

