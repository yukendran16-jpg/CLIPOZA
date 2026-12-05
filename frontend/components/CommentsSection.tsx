"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import {
  CommentItem,
  getVideoComments,
  addComment,
  updateComment,
  deleteComment,
} from "@/lib/api";
import { formatTimeAgo } from "@/lib/formatters";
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
} from "lucide-react";

interface CommentsSectionProps {
  videoId: string;
  redirectPath?: string;
  onCountChange?: (newCount: number) => void;
}

export default function CommentsSection({
  videoId,
  redirectPath,
  onCountChange,
}: CommentsSectionProps) {
  const { user, token, isAuthenticated } = useAuth();

  const [comments, setComments] = useState<CommentItem[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // New top-level comment form state
  const [newCommentText, setNewCommentText] = useState("");
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Active reply box ID (commentId)
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [isReplySubmitting, setIsReplySubmitting] = useState(false);

  // Active editing comment ID
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [isEditSubmitting, setIsEditSubmitting] = useState(false);

  // Expanded replies state: set of comment IDs whose replies are visible
  const [expandedReplies, setExpandedReplies] = useState<Set<string>>(
    new Set()
  );

  // Non-blocking inline delete confirmation & action feedback
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const showActionNotice = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 4000);
  };

  const onCountChangeRef = React.useRef(onCountChange);
  onCountChangeRef.current = onCountChange;

  useEffect(() => {
    if (!loading && onCountChangeRef.current) {
      onCountChangeRef.current(totalCount);
    }
  }, [loading, totalCount]);

  const fallbackAvatar =
    "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=100&q=80";

  // Fetch comments from backend
  const fetchComments = async () => {
    if (!videoId) return;
    setLoading(true);
    setError(null);

    try {
      const res = await getVideoComments(videoId);
      if (res.success) {
        setComments(res.comments);
        setTotalCount(res.totalComments);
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
    fetchComments();
  }, [videoId]);

  // Toggle replies dropdown
  const toggleRepliesVisibility = (commentId: string) => {
    setExpandedReplies((prev) => {
      const next = new Set(prev);
      if (next.has(commentId)) {
        next.delete(commentId);
      } else {
        next.add(commentId);
      }
      return next;
    });
  };

  // Submit new top-level comment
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
      const res = await addComment(videoId, newCommentText, token);
      if (res.success && res.comment) {
        setComments((prev) => [res.comment!, ...prev]);
        setTotalCount((prev) => prev + 1);
        setNewCommentText("");
        setIsInputFocused(false);
      } else {
        setSubmitError(res.message || "Failed to post comment.");
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Error posting comment."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit reply
  const handlePostReply = async (parentCommentId: string) => {
    if (!replyText.trim() || isReplySubmitting) return;

    if (!token) {
      showActionNotice("Please sign in to post a reply.");
      return;
    }

    setIsReplySubmitting(true);

    try {
      const res = await addComment(videoId, replyText, token, parentCommentId);
      if (res.success && res.comment) {
        setComments((prev) =>
          prev.map((c) => {
            if (c._id === parentCommentId) {
              return {
                ...c,
                replies: [...(c.replies || []), res.comment!],
              };
            }
            return c;
          })
        );
        setTotalCount((prev) => prev + 1);
        setReplyingToId(null);
        setReplyText("");
        // Automatically expand replies so user sees their new reply
        setExpandedReplies((prev) => new Set(prev).add(parentCommentId));
      } else {
        showActionNotice(res.message || "Failed to post reply.");
      }
    } catch (err) {
      showActionNotice(err instanceof Error ? err.message : "Error posting reply.");
    } finally {
      setIsReplySubmitting(false);
    }
  };

  // Submit edit
  const handleSaveEdit = async (commentId: string, isReply: boolean) => {
    if (!editText.trim() || isEditSubmitting) return;

    if (!token) {
      showActionNotice("Please sign in to edit your comment.");
      return;
    }

    setIsEditSubmitting(true);

    try {
      const res = await updateComment(commentId, editText, token);
      if (res.success && res.comment) {
        setComments((prev) =>
          prev.map((c) => {
            if (!isReply && c._id === commentId) {
              return { ...c, text: res.comment!.text, updatedAt: res.comment!.updatedAt };
            }
            if (c.replies && c.replies.length > 0) {
              return {
                ...c,
                replies: c.replies.map((r) =>
                  r._id === commentId
                    ? { ...r, text: res.comment!.text, updatedAt: res.comment!.updatedAt }
                    : r
                ),
              };
            }
            return c;
          })
        );
        setEditingId(null);
        setEditText("");
      } else {
        showActionNotice(res.message || "Failed to update comment.");
      }
    } catch (err) {
      showActionNotice(err instanceof Error ? err.message : "Error updating comment.");
    } finally {
      setIsEditSubmitting(false);
    }
  };

  // Execute delete comment after inline confirmation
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
        if (!isReply) {
          // Remove top-level comment and its replies from count
          const targetComment = comments.find((c) => c._id === commentId);
          const replyCount = targetComment?.replies?.length || 0;
          setComments((prev) => prev.filter((c) => c._id !== commentId));
          setTotalCount((prev) => Math.max(0, prev - (1 + replyCount)));
        } else {
          // Remove reply from parent comment
          setComments((prev) =>
            prev.map((c) => {
              if (c._id === parentCommentId) {
                return {
                  ...c,
                  replies: (c.replies || []).filter((r) => r._id !== commentId),
                };
              }
              return c;
            })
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

  return (
    <section className="mt-6 border-t border-white/[0.08] pt-6">
      {/* Comments Header */}
      <div className="flex items-center gap-3">
        <h2 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-[#8B5CF6]" />
          <span>
            {totalCount} {totalCount === 1 ? "Comment" : "Comments"}
          </span>
        </h2>
      </div>

      {/* Post New Comment Form */}
      <div className="mt-5 flex gap-3 sm:gap-4">
        <img
          src={user?.avatar || fallbackAvatar}
          alt={user?.username || "Guest avatar"}
          className="h-10 w-10 shrink-0 rounded-full object-cover border border-zinc-200 dark:border-zinc-700"
        />

        <div className="flex-1 min-w-0">
          {isAuthenticated ? (
            <form onSubmit={handlePostComment}>
              <textarea
                value={newCommentText}
                onChange={(e) => setNewCommentText(e.target.value)}
                onFocus={() => setIsInputFocused(true)}
                placeholder="Add a comment..."
                rows={isInputFocused || newCommentText.length > 0 ? 3 : 1}
                className="w-full resize-none border-b border-zinc-300 dark:border-zinc-700 bg-transparent py-1.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none transition-all"
              />

              {submitError && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {submitError}
                </p>
              )}

              {(isInputFocused || newCommentText.length > 0) && (
                <div className="mt-2.5 flex items-center justify-end gap-2 animate-in fade-in duration-150">
                  <button
                    type="button"
                    onClick={() => {
                      setNewCommentText("");
                      setIsInputFocused(false);
                      setSubmitError(null);
                    }}
                    className="rounded-full px-4 py-1.5 text-xs sm:text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!newCommentText.trim() || isSubmitting}
                    className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] hover:opacity-90 px-4 py-1.5 text-xs sm:text-sm font-semibold text-white shadow-xs transition-opacity disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Comment</span>
                  </button>
                </div>
              )}
            </form>
          ) : (
            <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 p-3 bg-zinc-50/50 dark:bg-zinc-900/40 flex items-center justify-between gap-3">
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                Sign in to join the conversation and post a comment.
              </p>
              <Link
                href={`/login?redirect=${encodeURIComponent(redirectPath || `/watch/${videoId}`)}`}
                className="shrink-0 flex items-center gap-1.5 rounded-full border border-[#8B5CF6]/50 px-3 py-1 text-xs font-semibold text-[#A78BFA] hover:bg-[#8B5CF6]/15 transition-colors"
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
          className="mt-4 flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-300"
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
        <div className="mt-6 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 p-4 text-xs sm:text-sm text-red-700 dark:border-red-900/30 dark:bg-red-950/30 dark:text-red-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={fetchComments}
            className="font-semibold underline hover:text-red-800"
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
              <div className="h-10 w-10 rounded-full bg-zinc-200 dark:bg-zinc-800 shrink-0" />
              <div className="flex-1 space-y-2 py-1">
                <div className="h-3.5 w-32 rounded bg-zinc-200 dark:bg-zinc-800" />
                <div className="h-3 w-3/4 rounded bg-zinc-200 dark:bg-zinc-800" />
              </div>
            </div>
          ))}
        </div>
      ) : comments.length === 0 ? (
        /* Empty State */
        <div className="my-10 text-center py-6">
          <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
            No comments yet. Be the first to share your thoughts!
          </p>
        </div>
      ) : (
        /* Comments List */
        <div className="mt-8 space-y-6">
          {comments.map((comment) => {
            const isOwner = user?._id === comment.user?._id;
            const hasReplies = comment.replies && comment.replies.length > 0;
            const isRepliesOpen = expandedReplies.has(comment._id);
            const isEditingThis = editingId === comment._id;
            const isReplyingThis = replyingToId === comment._id;

            return (
              <div key={comment._id} className="flex gap-3 sm:gap-4 group">
                {/* Author Avatar */}
                <img
                  src={comment.user?.avatar || fallbackAvatar}
                  alt={comment.user?.username || "Commenter"}
                  className="h-10 w-10 shrink-0 rounded-full object-cover border border-zinc-200 dark:border-zinc-700"
                />

                <div className="flex-1 min-w-0">
                  {/* Author Header */}
                  <div className="flex items-center gap-2">
                    {comment.user?._id ? (
                      <Link
                        href={`/channel/${comment.user._id}`}
                        className="text-xs sm:text-sm font-semibold text-white hover:text-[#8B5CF6] transition-colors"
                      >
                        @{comment.user?.username || "unknown"}
                      </Link>
                    ) : (
                      <span className="text-xs sm:text-sm font-semibold text-white">
                        @{comment.user?.username || "unknown"}
                      </span>
                    )}
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      {formatTimeAgo(comment.createdAt)}
                    </span>
                    {comment.updatedAt !== comment.createdAt && (
                      <span className="text-[11px] text-zinc-400 italic">
                        (edited)
                      </span>
                    )}
                  </div>

                  {/* Comment Body / Inline Edit Mode */}
                  {isEditingThis ? (
                    <div className="mt-2 space-y-2">
                      <textarea
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        rows={2}
                        className="w-full rounded-xl border border-white/10 bg-[#242631] p-2 text-sm text-white focus:border-[#8B5CF6] focus:outline-none"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditText("");
                          }}
                          className="rounded-full px-3 py-1 text-xs text-[#A1A1AA] hover:bg-white/[0.06]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={!editText.trim() || isEditSubmitting}
                          onClick={() => handleSaveEdit(comment._id, false)}
                          className="rounded-full bg-[#8B5CF6] hover:bg-[#7C3AED] px-3.5 py-1 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          {isEditSubmitting ? "Saving..." : "Save"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-1 text-sm text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed">
                      {comment.text}
                    </p>
                  )}

                  {/* Actions Bar */}
                  <div className="mt-2 flex items-center gap-4 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    <button
                      type="button"
                      className="flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
                      title="Like comment"
                    >
                      <ThumbsUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
                      title="Dislike comment"
                    >
                      <ThumbsDown className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (!isAuthenticated) {
                          showActionNotice("Please sign in to reply to comments.");
                          return;
                        }
                        setReplyingToId(isReplyingThis ? null : comment._id);
                        setReplyText("");
                      }}
                      className="hover:text-zinc-900 dark:hover:text-zinc-100 font-semibold transition-colors cursor-pointer"
                    >
                      Reply
                    </button>

                    {/* Owner Actions: Edit and Delete */}
                    {isOwner && (
                      <div className="flex items-center gap-3 border-l border-white/10 pl-3">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(comment._id);
                            setEditText(comment.text);
                          }}
                          className="flex items-center gap-1 hover:text-[#8B5CF6] transition-colors cursor-pointer"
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
                              onClick={() => handleDeleteComment(comment._id, false)}
                              className="text-[#EC4899] font-semibold hover:underline cursor-pointer disabled:opacity-50"
                            >
                              {isDeletingId === comment._id ? "Deleting..." : "Confirm"}
                            </button>
                            <button
                              type="button"
                              disabled={isDeletingId === comment._id}
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-[#A1A1AA] hover:text-white cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(comment._id)}
                            className="flex items-center gap-1 hover:text-[#EC4899] transition-colors cursor-pointer"
                            title="Delete comment"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Inline Reply Input Box */}
                  {isReplyingThis && (
                    <div className="mt-3.5 flex gap-3 pl-2 sm:pl-4 border-l-2 border-[#8B5CF6]/40 animate-in fade-in duration-150">
                      <img
                        src={user?.avatar || fallbackAvatar}
                        alt="Your avatar"
                        className="h-8 w-8 shrink-0 rounded-full object-cover"
                      />
                      <div className="flex-1">
                        <textarea
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder={`Replying to @${comment.user?.username || "user"}...`}
                          rows={2}
                          autoFocus
                          className="w-full resize-none border-b border-white/15 bg-transparent py-1 text-sm text-white placeholder-[#A1A1AA] focus:border-[#8B5CF6] focus:outline-none"
                        />
                        <div className="mt-2 flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setReplyingToId(null);
                              setReplyText("");
                            }}
                            className="rounded-full px-3 py-1 text-xs font-medium text-[#A1A1AA] hover:bg-white/[0.06]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={!replyText.trim() || isReplySubmitting}
                            onClick={() => handlePostReply(comment._id)}
                            className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] hover:opacity-90 px-3.5 py-1 text-xs font-semibold text-white shadow-xs transition-opacity disabled:opacity-50"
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

                  {/* Collapsible Nested Replies */}
                  {hasReplies && (
                    <div className="mt-2.5">
                      <button
                        type="button"
                        onClick={() => toggleRepliesVisibility(comment._id)}
                        className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
                      >
                        {isRepliesOpen ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" />
                            <span>Hide {comment.replies!.length} {comment.replies!.length === 1 ? "reply" : "replies"}</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" />
                            <span>View {comment.replies!.length} {comment.replies!.length === 1 ? "reply" : "replies"}</span>
                          </>
                        )}
                      </button>

                      {isRepliesOpen && (
                        <div className="mt-3 space-y-4 pl-4 sm:pl-6 border-l-2 border-zinc-200 dark:border-zinc-800 animate-in fade-in duration-150">
                          {comment.replies!.map((reply) => {
                            const isReplyOwner = user?._id === reply.user?._id;
                            const isEditingThisReply = editingId === reply._id;

                            return (
                              <div key={reply._id} className="flex gap-3">
                                <img
                                  src={reply.user?.avatar || fallbackAvatar}
                                  alt={reply.user?.username || "Reply user"}
                                  className="h-8 w-8 shrink-0 rounded-full object-cover border border-zinc-200 dark:border-zinc-700"
                                />
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                      @{reply.user?.username || "user"}
                                    </span>
                                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                      {formatTimeAgo(reply.createdAt)}
                                    </span>
                                    {reply.updatedAt !== reply.createdAt && (
                                      <span className="text-[10px] text-zinc-400 italic">
                                        (edited)
                                      </span>
                                    )}
                                  </div>

                                  {isEditingThisReply ? (
                                    <div className="mt-1.5 space-y-2">
                                      <textarea
                                        value={editText}
                                        onChange={(e) => setEditText(e.target.value)}
                                        rows={2}
                                        className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent p-2 text-xs text-zinc-900 dark:text-zinc-100 focus:border-red-500 focus:outline-none"
                                      />
                                      <div className="flex justify-end gap-2">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingId(null);
                                            setEditText("");
                                          }}
                                          className="rounded-full px-2.5 py-0.5 text-xs text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                                        >
                                          Cancel
                                        </button>
                                        <button
                                          type="button"
                                          disabled={!editText.trim() || isEditSubmitting}
                                          onClick={() => handleSaveEdit(reply._id, true)}
                                          className="rounded-full bg-red-600 hover:bg-red-700 px-3 py-0.5 text-xs font-semibold text-white disabled:opacity-50"
                                        >
                                          Save
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    <p className="mt-0.5 text-xs sm:text-sm text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed">
                                      {reply.text}
                                    </p>
                                  )}

                                  {/* Reply Actions */}
                                  <div className="mt-1.5 flex items-center gap-3 text-xs text-zinc-500">
                                    <button
                                      type="button"
                                      className="hover:text-zinc-900 dark:hover:text-zinc-100"
                                      title="Like reply"
                                    >
                                      <ThumbsUp className="h-3 w-3" />
                                    </button>
                                    <button
                                      type="button"
                                      className="hover:text-zinc-900 dark:hover:text-zinc-100"
                                      title="Dislike reply"
                                    >
                                      <ThumbsDown className="h-3 w-3" />
                                    </button>

                                    {isReplyOwner && (
                                      <div className="flex items-center gap-2 border-l border-zinc-200 dark:border-zinc-800 pl-2">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingId(reply._id);
                                            setEditText(reply.text);
                                          }}
                                          className="flex items-center gap-1 hover:text-blue-600 text-[11px] cursor-pointer"
                                        >
                                          <Edit2 className="h-2.5 w-2.5" />
                                          <span>Edit</span>
                                        </button>
                                        {confirmDeleteId === reply._id ? (
                                          <div className="flex items-center gap-1.5 text-[11px]">
                                            <button
                                              type="button"
                                              disabled={isDeletingId === reply._id}
                                              onClick={() =>
                                                handleDeleteComment(reply._id, true, comment._id)
                                              }
                                              className="text-[#EC4899] font-semibold hover:underline cursor-pointer disabled:opacity-50"
                                            >
                                              {isDeletingId === reply._id ? "..." : "Confirm"}
                                            </button>
                                            <button
                                              type="button"
                                              disabled={isDeletingId === reply._id}
                                              onClick={() => setConfirmDeleteId(null)}
                                              className="text-zinc-500 hover:text-zinc-800 cursor-pointer"
                                            >
                                              Cancel
                                            </button>
                                          </div>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteId(reply._id)}
                                            className="flex items-center gap-1 hover:text-red-600 text-[11px] cursor-pointer"
                                          >
                                            <Trash2 className="h-2.5 w-2.5" />
                                            <span>Delete</span>
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

