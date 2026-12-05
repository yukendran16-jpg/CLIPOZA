"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import {
  ApiError,
  CommentItem,
  CommentSortMode,
  PublicUserSearchItem,
  ReportReason,
  SupportedLanguage,
  getVideoComments,
  addComment,
  updateComment,
  deleteComment,
  reactToComment,
  translateComment,
  reportComment,
  searchUsers,
  updateUserProfile,
} from "@/lib/api";
import { formatTimeAgo } from "@/lib/formatters";
import TurnstileWidget from "@/components/TurnstileWidget";
import {
  MessageSquare,
  ThumbsUp,
  ThumbsDown,
  Edit2,
  Trash2,
  CornerDownRight,
  ChevronDown,
  ChevronUp,
  Loader2,
  AlertCircle,
  UserCircle,
  Languages,
  Flag,
  MapPin,
  History,
  ArrowUpDown,
  X,
  ShieldAlert,
} from "lucide-react";

interface CommentsSectionProps {
  videoId: string;
  redirectPath?: string;
  onCountChange?: (newCount: number) => void;
}

const DEFAULT_LANGUAGES: SupportedLanguage[] = [
  { code: "en", label: "English" },
  { code: "ta", label: "Tamil (தமிழ்)" },
  { code: "hi", label: "Hindi (हिन्दी)" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "ja", label: "Japanese" },
  { code: "ko", label: "Korean" },
  { code: "zh", label: "Chinese" },
  { code: "ar", label: "Arabic" },
];

const REPORT_REASONS: ReportReason[] = [
  "Spam",
  "Harassment",
  "Offensive content",
  "Hate speech",
  "Misinformation",
  "Other",
];

const SORT_OPTIONS: { value: CommentSortMode; label: string }[] = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "most_liked", label: "Most liked" },
  { value: "most_relevant", label: "Most relevant" },
];

export default function CommentsSection({
  videoId,
  redirectPath,
  onCountChange,
}: CommentsSectionProps) {
  const { user, token, isAuthenticated, updateUser } = useAuth();

  const [comments, setComments] = useState<CommentItem[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<CommentSortMode>("newest");
  const [supportedLanguages, setSupportedLanguages] =
    useState<SupportedLanguage[]>(DEFAULT_LANGUAGES);
  const [preferredLang, setPreferredLang] = useState<string>("en");

  // New top-level comment form state
  const [newCommentText, setNewCommentText] = useState("");
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [captchaRequired, setCaptchaRequired] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");

  // @mention autocomplete state
  const [mentionResults, setMentionResults] = useState<PublicUserSearchItem[]>([]);
  const [mentionTarget, setMentionTarget] = useState<"main" | "reply" | null>(null);

  // Active reply box ID (commentId)
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [isReplySubmitting, setIsReplySubmitting] = useState(false);

  // Active editing comment ID
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [editVersion, setEditVersion] = useState<number | undefined>(undefined);
  const [isEditSubmitting, setIsEditSubmitting] = useState(false);

  // Edit history viewer
  const [openHistoryId, setOpenHistoryId] = useState<string | null>(null);

  // Translation state keyed by commentId
  const [translationsMap, setTranslationsMap] = useState<
    Record<
      string,
      {
        text?: string;
        sourceLanguage?: string;
        targetLanguage?: string;
        showTranslated: boolean;
        loading: boolean;
        error?: string;
      }
    >
  >({});

  // Report modal state
  const [reportingCommentId, setReportingCommentId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState<ReportReason>("Spam");
  const [reportDetails, setReportDetails] = useState("");
  const [isReportSubmitting, setIsReportSubmitting] = useState(false);

  // Expanded replies state
  const [expandedReplies, setExpandedReplies] = useState<Set<string>>(new Set());

  // Inline delete confirmation & action feedback
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const showActionNotice = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 5000);
  };

  const onCountChangeRef = useRef(onCountChange);
  onCountChangeRef.current = onCountChange;

  useEffect(() => {
    if (!loading && onCountChangeRef.current) {
      onCountChangeRef.current(totalCount);
    }
  }, [loading, totalCount]);

  // Sync preferred language from user profile or localStorage
  useEffect(() => {
    if (user?.preferredLanguage) {
      setPreferredLang(user.preferredLanguage);
    } else if (typeof window !== "undefined") {
      const saved = localStorage.getItem("clipoza_preferred_lang");
      if (saved) setPreferredLang(saved);
    }
  }, [user?.preferredLanguage]);

  const fallbackAvatar =
    "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=100&q=80";

  const fetchComments = async (activeSort: CommentSortMode = sortMode) => {
    if (!videoId) return;
    setLoading(true);
    setError(null);

    try {
      const res = await getVideoComments(videoId, { sort: activeSort, token });
      if (res.success) {
        setComments(res.comments);
        setTotalCount(res.totalComments);
        if (Array.isArray(res.supportedLanguages) && res.supportedLanguages.length > 0) {
          setSupportedLanguages(res.supportedLanguages);
        }
      } else {
        setError(res.message || "Failed to load comments.");
      }
    } catch (err) {
      console.error("Comments fetch error:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load comments. Please check your network connection."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchComments(sortMode);
  }, [videoId, sortMode, token]);

  // @mention autocomplete lookup
  const handleMentionInput = async (value: string, target: "main" | "reply") => {
    const match = value.match(/(?:^|\s)@([a-zA-Z0-9._]{1,20})$/);
    if (!match || !token) {
      setMentionResults([]);
      setMentionTarget(null);
      return;
    }
    const query = match[1];
    try {
      const res = await searchUsers(query);
      if (res.success && Array.isArray(res.users)) {
        setMentionResults(res.users.slice(0, 5));
        setMentionTarget(target);
      }
    } catch {
      setMentionResults([]);
    }
  };

  const applyMentionSuggestion = (username: string) => {
    if (mentionTarget === "main") {
      setNewCommentText((prev) =>
        prev.replace(/(^|\s)@[a-zA-Z0-9._]{1,20}$/, `$1@${username} `)
      );
    } else if (mentionTarget === "reply") {
      setReplyText((prev) =>
        prev.replace(/(^|\s)@[a-zA-Z0-9._]{1,20}$/, `$1@${username} `)
      );
    }
    setMentionResults([]);
    setMentionTarget(null);
  };

  const handleLanguagePreferenceChange = async (lang: string) => {
    setPreferredLang(lang);
    // Invalidate stale translated UI state when preferred language changes
    setTranslationsMap((prev) => {
      const next: typeof prev = {};
      for (const [cid, state] of Object.entries(prev)) {
        if (state.targetLanguage && state.targetLanguage !== lang) {
          next[cid] = { ...state, showTranslated: false };
        } else {
          next[cid] = state;
        }
      }
      return next;
    });
    if (typeof window !== "undefined") {
      localStorage.setItem("clipoza_preferred_lang", lang);
    }
    if (token && user) {
      try {
        const res = await updateUserProfile({ preferredLanguage: lang }, token);
        if (res.success && res.user) {
          updateUser(res.user);
        }
      } catch {
        // Non-fatal preference sync error
      }
    }
  };

  const toggleRepliesVisibility = (commentId: string) => {
    setExpandedReplies((prev) => {
      const next = new Set(prev);
      if (next.has(commentId)) next.delete(commentId);
      else next.add(commentId);
      return next;
    });
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentText.trim() || isSubmitting) return;

    if (!token) {
      setSubmitError("Please sign in to post a comment.");
      return;
    }

    setSubmitError(null);
    setIsSubmitting(true);

    try {
      const res = await addComment(
        videoId,
        newCommentText,
        token,
        undefined,
        captchaToken || undefined
      );
      if (res.success && res.comment) {
        setComments((prev) =>
          sortMode === "oldest" ? [...prev, res.comment!] : [res.comment!, ...prev]
        );
        setTotalCount((prev) => prev + 1);
        setNewCommentText("");
        setIsInputFocused(false);
        setCaptchaRequired(false);
        setCaptchaToken("");
        setMentionResults([]);
      } else {
        setSubmitError(res.message || "Failed to post comment.");
      }
    } catch (err) {
      if (err instanceof ApiError && (err.code === "CAPTCHA_REQUIRED" || err.code === "CAPTCHA_NOT_CONFIGURED")) {
        setCaptchaRequired(true);
      }
      setSubmitError(err instanceof Error ? err.message : "Error posting comment.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePostReply = async (parentCommentId: string) => {
    if (!replyText.trim() || isReplySubmitting) return;

    if (!token) {
      showActionNotice("Please sign in to post a reply.");
      return;
    }

    setIsReplySubmitting(true);

    try {
      const res = await addComment(
        videoId,
        replyText,
        token,
        parentCommentId,
        captchaToken || undefined
      );
      if (res.success && res.comment) {
        setComments((prev) =>
          prev.map((c) =>
            c._id === parentCommentId
              ? {
                ...c,
                repliesCount: (c.repliesCount || 0) + 1,
                replies: [...(c.replies || []), res.comment!],
              }
              : c
          )
        );
        setTotalCount((prev) => prev + 1);
        setReplyingToId(null);
        setReplyText("");
        setMentionResults([]);
        setExpandedReplies((prev) => new Set(prev).add(parentCommentId));
      } else {
        showActionNotice(res.message || "Failed to post reply.");
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "CAPTCHA_REQUIRED") {
        setCaptchaRequired(true);
      }
      showActionNotice(err instanceof Error ? err.message : "Error posting reply.");
    } finally {
      setIsReplySubmitting(false);
    }
  };

  const handleSaveEdit = async (commentId: string, isReply: boolean) => {
    if (!editText.trim() || isEditSubmitting) return;

    if (!token) {
      showActionNotice("Please sign in to edit your comment.");
      return;
    }

    setIsEditSubmitting(true);

    try {
      const res = await updateComment(commentId, editText, token, editVersion);
      if (res.success && res.comment) {
        setComments((prev) =>
          prev.map((c) => {
            if (!isReply && c._id === commentId) {
              return { ...res.comment!, replies: c.replies };
            }
            if (c.replies && c.replies.length > 0) {
              return {
                ...c,
                replies: c.replies.map((r) => (r._id === commentId ? res.comment! : r)),
              };
            }
            return c;
          })
        );
        // Clear cached UI translation for edited comment
        setTranslationsMap((prev) => {
          const next = { ...prev };
          delete next[commentId];
          return next;
        });
        setEditingId(null);
        setEditText("");
        setEditVersion(undefined);
      } else {
        showActionNotice(res.message || "Failed to update comment.");
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "VERSION_CONFLICT") {
        showActionNotice(
          "Conflict: this comment was modified elsewhere. Refreshing comments..."
        );
        fetchComments(sortMode);
      } else {
        showActionNotice(err instanceof Error ? err.message : "Error updating comment.");
      }
    } finally {
      setIsEditSubmitting(false);
    }
  };

  const handleDeleteComment = async (
    commentId: string,
    isReply: boolean,
    parentCommentId?: string
  ) => {
    if (!token || isDeletingId) return;

    setIsDeletingId(commentId);
    try {
      const res = await deleteComment(commentId, token);
      if (res.success) {
        setConfirmDeleteId(null);
        if (!isReply && res.tombstoned && res.comment) {
          // Parent comment had replies: replace with deleted tombstone placeholder
          setComments((prev) =>
            prev.map((c) =>
              c._id === commentId ? { ...res.comment!, replies: c.replies } : c
            )
          );
          setTotalCount((prev) => Math.max(0, prev - 1));
          showActionNotice("Comment removed; existing replies preserved.");
        } else if (!isReply) {
          const targetComment = comments.find((c) => c._id === commentId);
          const replyCount = targetComment?.replies?.length || 0;
          setComments((prev) => prev.filter((c) => c._id !== commentId));
          setTotalCount((prev) => Math.max(0, prev - (1 + replyCount)));
        } else {
          setComments((prev) =>
            prev.map((c) =>
              c._id === parentCommentId
                ? {
                  ...c,
                  repliesCount: Math.max(0, (c.repliesCount || 1) - 1),
                  replies: (c.replies || []).filter((r) => r._id !== commentId),
                }
                : c
            )
          );
          setTotalCount((prev) => Math.max(0, prev - 1));
        }
      } else {
        showActionNotice(res.message || "Failed to delete comment.");
      }
    } catch (err) {
      showActionNotice(err instanceof Error ? err.message : "Error deleting comment.");
    } finally {
      setIsDeletingId(null);
    }
  };

  const handleReaction = async (
    comment: CommentItem,
    clicked: "like" | "dislike",
    isReply: boolean,
    parentId?: string
  ) => {
    if (!token || !isAuthenticated) {
      showActionNotice("Please sign in to react to comments.");
      return;
    }

    const nextReaction = comment.userReaction === clicked ? "none" : clicked;

    try {
      const res = await reactToComment(comment._id, nextReaction, token);
      if (res.success) {
        const patchComment = (item: CommentItem): CommentItem => ({
          ...item,
          likesCount: res.likesCount,
          dislikesCount: res.dislikesCount,
          relevanceScore: res.relevanceScore,
          userReaction: res.userReaction,
        });

        setComments((prev) =>
          prev.map((c) => {
            if (!isReply && c._id === comment._id) return patchComment(c);
            if (isReply && c._id === parentId && c.replies) {
              return {
                ...c,
                replies: c.replies.map((r) => (r._id === comment._id ? patchComment(r) : r)),
              };
            }
            return c;
          })
        );
      }
    } catch (err) {
      showActionNotice(err instanceof Error ? err.message : "Failed to update reaction.");
    }
  };

  const handleTranslate = async (comment: CommentItem, explicitTargetLang?: string) => {
    const targetLang = explicitTargetLang || preferredLang;
    const existing = translationsMap[comment._id];
    if (existing?.text && existing.targetLanguage === targetLang) {
      setTranslationsMap((prev) => ({
        ...prev,
        [comment._id]: { ...existing, showTranslated: !existing.showTranslated },
      }));
      return;
    }

    setTranslationsMap((prev) => ({
      ...prev,
      [comment._id]: { showTranslated: false, loading: true },
    }));

    try {
      const res = await translateComment(comment._id, targetLang);
      if (res.success && res.translatedText) {
        setTranslationsMap((prev) => ({
          ...prev,
          [comment._id]: {
            text: res.translatedText,
            sourceLanguage: res.sourceLanguage,
            targetLanguage: res.targetLanguage,
            showTranslated: true,
            loading: false,
          },
        }));
      } else {
        setTranslationsMap((prev) => ({
          ...prev,
          [comment._id]: {
            showTranslated: false,
            loading: false,
            error: res.message || "Translation failed.",
          },
        }));
      }
    } catch (err) {
      setTranslationsMap((prev) => ({
        ...prev,
        [comment._id]: {
          showTranslated: false,
          loading: false,
          error:
            err instanceof Error
              ? err.message
              : "Translation service is unavailable.",
        },
      }));
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingCommentId || !token || isReportSubmitting) return;

    setIsReportSubmitting(true);
    try {
      const res = await reportComment(
        reportingCommentId,
        reportReason,
        token,
        reportDetails
      );
      if (res.success) {
        setComments((prev) =>
          prev.map((c) => ({
            ...c,
            hasReported: c._id === reportingCommentId ? true : c.hasReported,
            replies: (c.replies || []).map((r) =>
              r._id === reportingCommentId ? { ...r, hasReported: true } : r
            ),
          }))
        );
        setReportingCommentId(null);
        setReportDetails("");
        showActionNotice("Report submitted for administrator review.");
      }
    } catch (err) {
      showActionNotice(err instanceof Error ? err.message : "Failed to submit report.");
    } finally {
      setIsReportSubmitting(false);
    }
  };

  const renderSingleComment = (
    comment: CommentItem,
    isReply: boolean,
    parentId?: string
  ) => {
    const isOwner = Boolean(user?._id && comment.user?._id === user._id);
    const isAdmin = user?.role === "admin";
    const isEditingThis = editingId === comment._id;
    const trState = translationsMap[comment._id];
    const hasHistory =
      (isOwner || isAdmin) && Array.isArray(comment.editHistory) && comment.editHistory.length > 0;

    return (
      <div key={comment._id} className="flex gap-3 group">
        <img
          src={comment.user?.avatar || fallbackAvatar}
          alt={comment.user?.username || "Commenter"}
          className={`${isReply ? "h-8 w-8" : "h-10 w-10"
            } shrink-0 rounded-full object-cover border border-white/10`}
        />

        <div className="flex-1 min-w-0">
          {/* Identity & Metadata Header */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {comment.isDeleted ? (
              <span className="text-xs sm:text-sm font-semibold text-zinc-400 italic">
                Deleted Comment
              </span>
            ) : (
              <>
                {comment.user?._id ? (
                  <Link
                    href={`/channel/${comment.user._id}`}
                    className="text-xs sm:text-sm font-semibold text-white hover:text-[#FF1538] transition-colors truncate"
                  >
                    {comment.user.displayName || comment.user.username}{" "}
                    <span className="text-[#FF4D6A] font-normal">
                      @{comment.user.username}
                    </span>
                  </Link>
                ) : (
                  <span className="text-xs sm:text-sm font-semibold text-white">
                    @{comment.user?.username || "unknown"}
                  </span>
                )}

                {comment.user?.location && (
                  <span
                    className="inline-flex items-center gap-0.5 rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] text-zinc-300"
                    title={`Location: ${comment.user.location}`}
                  >
                    <MapPin className="h-2.5 w-2.5 text-[#FF4D6A]" />
                    <span>{comment.user.location}</span>
                  </span>
                )}
              </>
            )}

            <span
              className="text-[11px] text-[#A1A1AA]"
              title={new Date(comment.createdAt).toLocaleString()}
            >
              {formatTimeAgo(comment.createdAt)} •{" "}
              {new Date(comment.createdAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>

            {!comment.isDeleted && (comment.isEdited || comment.updatedAt !== comment.createdAt) && (
              <span className="text-[11px] text-zinc-400 italic">(edited)</span>
            )}

            {!comment.isDeleted &&
              comment.detectedLanguage &&
              comment.detectedLanguage !== "unknown" && (
                <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-zinc-400">
                  {comment.detectedLanguage}
                </span>
              )}

            {hasHistory && (
              <button
                type="button"
                onClick={() =>
                  setOpenHistoryId(openHistoryId === comment._id ? null : comment._id)
                }
                className="inline-flex items-center gap-1 text-[10px] text-zinc-400 hover:text-white cursor-pointer"
                title="View edit history"
              >
                <History className="h-3 w-3" />
                <span>History ({comment.editHistory!.length})</span>
              </button>
            )}
          </div>

          {/* Edit History Popover */}
          {openHistoryId === comment._id && hasHistory && (
            <div className="mt-2 rounded-xl border border-white/10 bg-[#151515] p-2.5 text-xs space-y-1.5">
              <p className="font-semibold text-zinc-300">Edit History</p>
              {comment.editHistory!.map((h, idx) => (
                <div key={idx} className="border-t border-white/[0.06] pt-1 text-zinc-400">
                  <p className="text-zinc-200">{h.previousText}</p>
                  <p className="text-[10px] text-zinc-500">
                    Edited at {new Date(h.editedAt).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Comment Body / Inline Edit Mode */}
          {isEditingThis ? (
            <div className="mt-2 space-y-2">
              <textarea
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                rows={2}
                className="w-full rounded-xl border border-white/10 bg-[#151515] p-2 text-sm text-white focus:border-[#FF1538] focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setEditText("");
                    setEditVersion(undefined);
                  }}
                  className="rounded-full px-3 py-1 text-xs text-[#A1A1AA] hover:bg-white/[0.06] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!editText.trim() || isEditSubmitting}
                  onClick={() => handleSaveEdit(comment._id, isReply)}
                  className="rounded-full bg-[#FF1538] hover:bg-[#D90F2E] px-3.5 py-1 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                >
                  {isEditSubmitting ? "Saving..." : "Save"}
                </button>
              </div>
            </div>
          ) : (
            <>
              <p
                className={`mt-1 text-sm whitespace-pre-wrap leading-relaxed ${comment.isDeleted ? "text-zinc-500 italic" : "text-zinc-200"
                  }`}
              >
                {comment.text}
              </p>

              {/* Translated Text Box (Separate from Original) */}
              {trState?.showTranslated && trState.text && (
                <div className="mt-2 rounded-xl border border-[#FF1538]/25 bg-[#FF1538]/[0.06] px-3 py-2 text-xs sm:text-sm text-zinc-100">
                  <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#FF4D6A] mb-1">
                    <span>
                      Translated to {trState.targetLanguage?.toUpperCase()}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleTranslate(comment, trState.targetLanguage)}
                      className="underline hover:text-white cursor-pointer"
                    >
                      Show original
                    </button>
                  </div>
                  <p className="whitespace-pre-wrap">{trState.text}</p>
                </div>
              )}

              {trState?.error && (
                <p className="mt-1.5 text-xs text-amber-400">{trState.error}</p>
              )}
            </>
          )}

          {/* Actions Bar */}
          {!comment.isDeleted && (
            <div className="mt-2 flex flex-wrap items-center gap-3 sm:gap-4 text-xs font-medium text-[#A1A1AA]">
              <button
                type="button"
                onClick={() => handleReaction(comment, "like", isReply, parentId)}
                className={`flex items-center gap-1 transition-colors cursor-pointer ${comment.userReaction === "like"
                    ? "text-[#FF1538] font-semibold"
                    : "hover:text-white"
                  }`}
                title="Like comment"
                aria-label="Like comment"
              >
                <ThumbsUp className="h-3.5 w-3.5" />
                {(comment.likesCount || 0) > 0 && <span>{comment.likesCount}</span>}
              </button>

              <button
                type="button"
                onClick={() => handleReaction(comment, "dislike", isReply, parentId)}
                className={`flex items-center gap-1 transition-colors cursor-pointer ${comment.userReaction === "dislike"
                    ? "text-[#FF4D6A] font-semibold"
                    : "hover:text-white"
                  }`}
                title="Dislike comment"
                aria-label="Dislike comment"
              >
                <ThumbsDown className="h-3.5 w-3.5" />
                {(comment.dislikesCount || 0) > 0 && <span>{comment.dislikesCount}</span>}
              </button>

              <button
                type="button"
                onClick={() =>
                  handleTranslate(
                    comment,
                    trState?.showTranslated ? trState.targetLanguage : preferredLang
                  )
                }
                disabled={trState?.loading}
                className="flex items-center gap-1 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                title={`Translate comment to ${preferredLang.toUpperCase()}`}
              >
                {trState?.loading ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Languages className="h-3.5 w-3.5" />
                )}
                <span>{trState?.showTranslated ? "Show original" : "Translate"}</span>
              </button>

              {!trState?.showTranslated &&
                comment.detectedLanguage &&
                comment.detectedLanguage !== "unknown" &&
                comment.detectedLanguage === preferredLang &&
                [
                  { code: "hi", label: "HI", name: "Hindi" },
                  { code: "ta", label: "TA", name: "Tamil" },
                  { code: "en", label: "EN", name: "English" },
                ]
                  .filter((alt) => alt.code !== preferredLang)
                  .slice(0, ["en", "hi", "ta"].includes(preferredLang) ? 2 : 1)
                  .map((alt) => (
                    <button
                      key={alt.code}
                      type="button"
                      onClick={() => handleTranslate(comment, alt.code)}
                      disabled={trState?.loading}
                      className="flex items-center gap-1 text-[#FF4D6A] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                      title={`Translate to ${alt.name}`}
                    >
                      <span>Translate to {alt.label}</span>
                    </button>
                  ))}

              {!isReply && (
                <button
                  type="button"
                  onClick={() => {
                    if (!isAuthenticated) {
                      showActionNotice("Please sign in to reply to comments.");
                      return;
                    }
                    setReplyingToId(replyingToId === comment._id ? null : comment._id);
                    setReplyText("");
                  }}
                  className="hover:text-white font-semibold transition-colors cursor-pointer"
                >
                  Reply
                </button>
              )}

              {!isOwner && isAuthenticated && (
                <button
                  type="button"
                  disabled={Boolean(comment.hasReported)}
                  onClick={() => {
                    setReportingCommentId(comment._id);
                    setReportReason("Spam");
                    setReportDetails("");
                  }}
                  className="flex items-center gap-1 hover:text-amber-400 transition-colors cursor-pointer disabled:opacity-40"
                  title={comment.hasReported ? "Already reported" : "Report comment"}
                >
                  <Flag className="h-3 w-3" />
                  <span>{comment.hasReported ? "Reported" : "Report"}</span>
                </button>
              )}

              {isOwner && (
                <div className="flex items-center gap-3 border-l border-white/10 pl-3">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(comment._id);
                      setEditText(comment.text);
                      setEditVersion(comment.version || 1);
                    }}
                    className="flex items-center gap-1 hover:text-[#FF1538] transition-colors cursor-pointer"
                    title="Edit comment"
                  >
                    <Edit2 className="h-3 w-3" />
                    <span>Edit</span>
                  </button>
                  {confirmDeleteId === comment._id ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isDeletingId === comment._id}
                        onClick={() => handleDeleteComment(comment._id, isReply, parentId)}
                        className="text-[#FF4D6A] font-semibold hover:underline cursor-pointer disabled:opacity-50"
                      >
                        {isDeletingId === comment._id ? "Deleting..." : "Confirm"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="text-zinc-400 hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(comment._id)}
                      className="flex items-center gap-1 hover:text-[#FF4D6A] transition-colors cursor-pointer"
                      title="Delete comment"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <section className="mt-6 border-t border-white/[0.08] pt-6">
      {/* Comments Header with Sort & Preferred Language */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-[#FF1538]" />
          <span>
            {totalCount} {totalCount === 1 ? "Comment" : "Comments"}
          </span>
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          {/* Sort Selector */}
          <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#151515] px-2.5 py-1.5 text-xs">
            <ArrowUpDown className="h-3.5 w-3.5 text-[#FF4D6A]" />
            <select
              aria-label="Sort comments"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as CommentSortMode)}
              className="bg-transparent text-zinc-200 focus:outline-none cursor-pointer"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[#121212] text-white">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Preferred Translation Language Selector */}
          <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#151515] px-2.5 py-1.5 text-xs">
            <Languages className="h-3.5 w-3.5 text-[#FF4D6A]" />
            <select
              aria-label="Preferred translation language"
              value={preferredLang}
              onChange={(e) => handleLanguagePreferenceChange(e.target.value)}
              className="bg-transparent text-zinc-200 focus:outline-none cursor-pointer"
            >
              {supportedLanguages.map((lang) => (
                <option key={lang.code} value={lang.code} className="bg-[#121212] text-white">
                  {lang.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Post New Comment Form */}
      <div className="mt-5 flex gap-3 sm:gap-4">
        <img
          src={user?.avatar || fallbackAvatar}
          alt={user?.username || "Guest avatar"}
          className="h-10 w-10 shrink-0 rounded-full object-cover border border-white/10"
        />

        <div className="flex-1 min-w-0 relative">
          {isAuthenticated ? (
            <form onSubmit={handlePostComment}>
              <textarea
                value={newCommentText}
                onChange={(e) => {
                  setNewCommentText(e.target.value);
                  handleMentionInput(e.target.value, "main");
                }}
                onFocus={() => setIsInputFocused(true)}
                placeholder="Add a comment in any language... (use @username to mention)"
                rows={isInputFocused || newCommentText.length > 0 ? 3 : 1}
                className="w-full resize-none border-b border-white/15 bg-transparent py-1.5 text-sm text-white placeholder-[#A1A1AA] focus:border-[#FF1538] focus:outline-none transition-all"
              />

              {/* @mention suggestions */}
              {mentionTarget === "main" && mentionResults.length > 0 && (
                <div className="mt-1 w-64 rounded-xl border border-white/10 bg-[#151515] shadow-2xl py-1 z-30">
                  {mentionResults.map((u) => (
                    <button
                      key={u._id}
                      type="button"
                      onClick={() => applyMentionSuggestion(u.username)}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-zinc-200 hover:bg-white/[0.08] cursor-pointer"
                    >
                      <img
                        src={u.avatar || fallbackAvatar}
                        alt={u.username}
                        className="h-5 w-5 rounded-full object-cover"
                      />
                      <span className="font-semibold text-white">
                        {u.displayName || u.username}
                      </span>
                      <span className="text-[#FF4D6A]">@{u.username}</span>
                    </button>
                  ))}
                </div>
              )}

              {captchaRequired && (
                <div className="mt-2 rounded-xl border border-amber-500/30 bg-amber-950/30 p-3 text-xs text-amber-200 space-y-2">
                  <div className="flex items-center gap-2 font-semibold">
                    <ShieldAlert className="h-4 w-4 text-amber-400" />
                    <span>Security Verification Required</span>
                  </div>
                  <p className="text-amber-300/90">
                    Multiple rapid or flagged attempts were detected. Complete the Cloudflare Turnstile check below to continue.
                  </p>
                  <TurnstileWidget
                    onVerify={(tok) => setCaptchaToken(tok)}
                    onExpire={() => setCaptchaToken("")}
                    onError={() => setCaptchaToken("")}
                  />
                </div>
              )}

              {submitError && (
                <p className="mt-1.5 text-xs text-[#FF4D6A]">{submitError}</p>
              )}

              {(isInputFocused || newCommentText.length > 0) && (
                <div className="mt-2.5 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNewCommentText("");
                      setIsInputFocused(false);
                      setSubmitError(null);
                      setMentionResults([]);
                    }}
                    className="rounded-full px-4 py-1.5 text-xs sm:text-sm font-medium text-zinc-300 hover:bg-white/[0.08] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!newCommentText.trim() || isSubmitting}
                    className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] hover:opacity-90 px-4 py-1.5 text-xs sm:text-sm font-semibold text-white shadow-xs transition-opacity disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Comment</span>
                  </button>
                </div>
              )}
            </form>
          ) : (
            <div className="rounded-xl border border-dashed border-white/15 p-3 bg-[#121212]/60 flex items-center justify-between gap-3">
              <p className="text-xs sm:text-sm text-[#A1A1AA]">
                Sign in to join the conversation and post a comment.
              </p>
              <Link
                href={`/login?redirect=${encodeURIComponent(redirectPath || `/watch/${videoId}`)}`}
                className="shrink-0 flex items-center gap-1.5 rounded-full border border-[#FF1538]/50 px-3 py-1 text-xs font-semibold text-[#FF4D6A] hover:bg-[#FF1538]/15 transition-colors"
              >
                <UserCircle className="h-4 w-4" />
                <span>Sign in</span>
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Inline action error / notice banner */}
      {actionNotice && (
        <div
          role="alert"
          className="mt-4 flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-950/30 px-3.5 py-2.5 text-xs font-medium text-amber-200"
        >
          <span>{actionNotice}</span>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="ml-3 underline text-[11px] font-semibold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Error state */}
      {error && (
        <div className="mt-6 flex items-center justify-between rounded-xl border border-red-900/40 bg-red-950/30 p-4 text-xs sm:text-sm text-red-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchComments(sortMode)}
            className="font-semibold underline hover:text-white cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading ? (
        <div className="mt-8 space-y-6 animate-pulse">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex gap-3">
              <div className="h-10 w-10 rounded-full bg-zinc-800 shrink-0" />
              <div className="flex-1 space-y-2 py-1">
                <div className="h-3.5 w-32 rounded bg-zinc-800" />
                <div className="h-3 w-3/4 rounded bg-zinc-800" />
              </div>
            </div>
          ))}
        </div>
      ) : comments.length === 0 ? (
        <div className="my-10 text-center py-6">
          <p className="text-sm font-medium text-[#A1A1AA]">
            No comments yet. Be the first to share your thoughts!
          </p>
        </div>
      ) : (
        <div className="mt-8 space-y-6">
          {comments.map((comment) => {
            const hasReplies = comment.replies && comment.replies.length > 0;
            const isRepliesOpen = expandedReplies.has(comment._id);
            const isReplyingThis = replyingToId === comment._id;

            return (
              <div key={comment._id} className="space-y-3">
                {renderSingleComment(comment, false)}

                {/* Inline Reply Input Box */}
                {isReplyingThis && !comment.isDeleted && (
                  <div className="ml-12 flex gap-2.5">
                    <img
                      src={user?.avatar || fallbackAvatar}
                      alt="Your avatar"
                      className="h-7 w-7 rounded-full object-cover shrink-0 border border-white/10"
                    />
                    <div className="flex-1 space-y-2">
                      <textarea
                        value={replyText}
                        onChange={(e) => {
                          setReplyText(e.target.value);
                          handleMentionInput(e.target.value, "reply");
                        }}
                        placeholder={`Reply to @${comment.user?.username || "user"}...`}
                        rows={2}
                        autoFocus
                        className="w-full resize-none border-b border-white/15 bg-transparent py-1 text-sm text-white placeholder-[#A1A1AA] focus:border-[#FF1538] focus:outline-none"
                      />

                      {mentionTarget === "reply" && mentionResults.length > 0 && (
                        <div className="w-64 rounded-xl border border-white/10 bg-[#151515] shadow-2xl py-1">
                          {mentionResults.map((u) => (
                            <button
                              key={u._id}
                              type="button"
                              onClick={() => applyMentionSuggestion(u.username)}
                              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-zinc-200 hover:bg-white/[0.08] cursor-pointer"
                            >
                              <span className="font-semibold text-white">
                                {u.displayName || u.username}
                              </span>
                              <span className="text-[#FF4D6A]">@{u.username}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setReplyingToId(null);
                            setReplyText("");
                            setMentionResults([]);
                          }}
                          className="rounded-full px-3 py-1 text-xs font-medium text-zinc-300 hover:bg-white/[0.08] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={!replyText.trim() || isReplySubmitting}
                          onClick={() => handlePostReply(comment._id)}
                          className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] hover:opacity-90 px-3.5 py-1 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                        >
                          {isReplySubmitting && (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          )}
                          <span>Reply</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Replies Toggle & Thread */}
                {hasReplies && (
                  <div className="ml-12">
                    <button
                      type="button"
                      onClick={() => toggleRepliesVisibility(comment._id)}
                      className="flex items-center gap-1.5 text-xs font-semibold text-[#FF4D6A] hover:bg-[#FF1538]/15 px-2.5 py-1 rounded-full transition-colors cursor-pointer"
                    >
                      {isRepliesOpen ? (
                        <>
                          <ChevronUp className="h-3.5 w-3.5" />
                          <span>Hide {comment.replies!.length} replies</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3.5 w-3.5" />
                          <span>
                            View {comment.replies!.length}{" "}
                            {comment.replies!.length === 1 ? "reply" : "replies"}
                          </span>
                        </>
                      )}
                    </button>

                    {isRepliesOpen && (
                      <div className="mt-3 space-y-4 border-l border-white/10 pl-4">
                        {comment.replies!.map((reply) => (
                          <div key={reply._id} className="relative">
                            <CornerDownRight className="h-3 w-3 text-zinc-500 absolute -left-3.5 top-2.5 hidden sm:block" />
                            {renderSingleComment(reply, true, comment._id)}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Report Comment Modal */}
      {reportingCommentId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Report comment"
        >
          <form
            onSubmit={handleSubmitReport}
            className="w-full max-w-md rounded-2xl border border-white/10 bg-[#121212] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Flag className="h-4 w-4 text-[#FF1538]" />
                <span>Report Comment</span>
              </h3>
              <button
                type="button"
                onClick={() => setReportingCommentId(null)}
                className="rounded-full p-1 text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              {REPORT_REASONS.map((reason) => (
                <label
                  key={reason}
                  className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-[#151515] px-3 py-2 text-xs sm:text-sm text-zinc-200 cursor-pointer hover:border-[#FF1538]/40"
                >
                  <input
                    type="radio"
                    name="reportReason"
                    value={reason}
                    checked={reportReason === reason}
                    onChange={() => setReportReason(reason)}
                    className="accent-[#FF1538]"
                  />
                  <span>{reason}</span>
                </label>
              ))}
            </div>

            <textarea
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Optional additional context for moderators..."
              rows={2}
              maxLength={500}
              className="w-full rounded-xl border border-white/10 bg-[#151515] p-2.5 text-xs sm:text-sm text-white placeholder-[#A1A1AA] focus:border-[#FF1538] focus:outline-none"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportingCommentId(null)}
                className="rounded-full px-4 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/[0.08] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isReportSubmitting}
                className="rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
              >
                {isReportSubmitting ? "Submitting..." : "Submit Report"}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
