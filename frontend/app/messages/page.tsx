"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCheck,
  Loader2,
  MessageCircle,
  Search,
  Send,
  SquarePen,
  UserCircle,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  ConversationItem,
  DirectMessageItem,
  PublicUserSearchItem,
  getConversationMessages,
  getConversations,
  getOrCreateConversation,
  markConversationRead,
  searchUsers,
  sendDirectMessage,
} from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { formatTimeAgo } from "@/lib/formatters";

const DEFAULT_AVATAR =
  "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=100&q=80";

function formatMsgTime(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function getSenderId(msg: DirectMessageItem): string {
  if (!msg.sender) return "";
  return typeof msg.sender === "string" ? msg.sender : msg.sender._id;
}

function MessagesWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialConvId = searchParams.get("conv") || "";

  const { user, token, isAuthenticated, loading: authLoading } = useAuth();
  const currentUserId = user?._id || (user as { id?: string } | null)?.id || "";

  // Inbox State
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [convSearch, setConvSearch] = useState("");
  const [inboxLoading, setInboxLoading] = useState(true);
  const [inboxError, setInboxError] = useState<string | null>(null);

  // Active Conversation & Messages State
  const [selectedConvId, setSelectedConvId] = useState<string>(initialConvId);
  const [messages, setMessages] = useState<DirectMessageItem[]>([]);
  const [msgsLoading, setMsgsLoading] = useState(false);
  const [msgsError, setMsgsError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [firstUnreadId, setFirstUnreadId] = useState<string | null>(null);

  // Composer State
  const [draftText, setDraftText] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  // New Chat Modal State
  const [isNewChatOpen, setIsNewChatOpen] = useState(false);
  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [userResults, setUserResults] = useState<PublicUserSearchItem[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [startingConvUserId, setStartingConvUserId] = useState<string | null>(null);
  const [newChatError, setNewChatError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const selectedConvIdRef = useRef<string>(selectedConvId);
  selectedConvIdRef.current = selectedConvId;

  const activeConversation = useMemo(
    () => conversations.find((c) => c._id === selectedConvId) || null,
    [conversations, selectedConvId]
  );

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior });
    });
  }, []);

  const loadConversations = useCallback(async () => {
    if (!token) return;
    setInboxError(null);
    try {
      const res = await getConversations(token);
      if (res.success) {
        setConversations(res.conversations || []);
      }
    } catch (err) {
      setInboxError(
        err instanceof Error ? err.message : "Failed to load conversations."
      );
    } finally {
      setInboxLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!authLoading && isAuthenticated && token) {
      loadConversations();
    } else if (!authLoading && !isAuthenticated) {
      setInboxLoading(false);
    }
  }, [authLoading, isAuthenticated, token, loadConversations]);

  // Keep URL ?conv= synced when initialConvId changes
  useEffect(() => {
    if (initialConvId && initialConvId !== selectedConvId) {
      setSelectedConvId(initialConvId);
    }
  }, [initialConvId]);

  const selectConversation = useCallback(
    (convId: string) => {
      setSelectedConvId(convId);
      router.replace(`/messages?conv=${convId}`, { scroll: false });
    },
    [router]
  );

  // Load messages for active conversation + mark as read
  const loadMessagesForConversation = useCallback(
    async (convId: string) => {
      if (!token || !convId) return;
      setMsgsLoading(true);
      setMsgsError(null);
      setFirstUnreadId(null);

      try {
        const res = await getConversationMessages(convId, token, 1, 30);
        if (res.success) {
          const loaded = res.messages || [];
          const firstUnread = loaded.find(
            (m) =>
              String(m.recipient) === String(currentUserId) &&
              m.status !== "seen"
          );
          setFirstUnreadId(firstUnread ? firstUnread._id : null);
          setMessages(loaded);
          setPage(res.pagination?.page || 1);
          setHasMore(Boolean(res.pagination?.hasMore));
          scrollToBottom("auto");

          if (firstUnread) {
            await markConversationRead(convId, token);
            setConversations((prev) =>
              prev.map((c) =>
                c._id === convId ? { ...c, unreadCount: 0 } : c
              )
            );
            window.dispatchEvent(new Event("clipoza:dm-unread-sync"));
          }
        }
      } catch (err) {
        setMsgsError(
          err instanceof Error ? err.message : "Failed to load messages."
        );
      } finally {
        setMsgsLoading(false);
      }
    },
    [token, currentUserId, scrollToBottom]
  );

  useEffect(() => {
    if (isAuthenticated && token && selectedConvId) {
      loadMessagesForConversation(selectedConvId);
    } else {
      setMessages([]);
      setHasMore(false);
    }
  }, [isAuthenticated, token, selectedConvId, loadMessagesForConversation]);

  // Socket.IO Real-time connection & room subscriptions
  useEffect(() => {
    if (authLoading || !isAuthenticated || !token) return;
    const socket = getSocket(token);

    if (selectedConvId) {
      socket.emit("conversation:join", selectedConvId);
    }

    const handleReconnect = () => {
      loadConversations();
      if (selectedConvIdRef.current) {
        socket.emit("conversation:join", selectedConvIdRef.current);
        loadMessagesForConversation(selectedConvIdRef.current);
      }
    };

    const handleNewMessage = (incoming: DirectMessageItem) => {
      const convId = String(incoming.conversation);
      const isCurrentConv = convId === selectedConvIdRef.current;

      if (isCurrentConv) {
        setMessages((prev) => {
          if (
            prev.some(
              (m) =>
                m._id === incoming._id ||
                (incoming.clientMessageId &&
                  m.clientMessageId === incoming.clientMessageId)
            )
          ) {
            return prev.map((m) =>
              incoming.clientMessageId &&
              m.clientMessageId === incoming.clientMessageId
                ? incoming
                : m
            );
          }
          return [...prev, incoming];
        });
        scrollToBottom("smooth");

        // Mark incoming message as seen immediately while viewing this conversation
        if (String(incoming.recipient) === String(currentUserId)) {
          markConversationRead(convId, token)
            .then(() => {
              window.dispatchEvent(new Event("clipoza:dm-unread-sync"));
            })
            .catch(() => {});
        }
      }

      // Refresh inbox order and unread counts
      loadConversations();
      window.dispatchEvent(new Event("clipoza:dm-unread-sync"));
    };

    const handleMessagesSeen = (payload: {
      conversationId: string;
      seenBy: string;
      seenAt: string;
    }) => {
      if (String(payload.conversationId) === selectedConvIdRef.current) {
        setMessages((prev) =>
          prev.map((m) =>
            String(m.recipient) === String(payload.seenBy) &&
            m.status !== "seen"
              ? { ...m, status: "seen", seenAt: payload.seenAt }
              : m
          )
        );
      }
    };

    const handleConvUpdated = () => {
      loadConversations();
    };

    socket.on("connect", handleReconnect);
    socket.on("message:new", handleNewMessage);
    socket.on("messages:seen", handleMessagesSeen);
    socket.on("conversation:updated", handleConvUpdated);

    return () => {
      if (selectedConvId) {
        socket.emit("conversation:leave", selectedConvId);
      }
      socket.off("connect", handleReconnect);
      socket.off("message:new", handleNewMessage);
      socket.off("messages:seen", handleMessagesSeen);
      socket.off("conversation:updated", handleConvUpdated);
    };
  }, [
    authLoading,
    isAuthenticated,
    token,
    selectedConvId,
    currentUserId,
    loadConversations,
    loadMessagesForConversation,
    scrollToBottom,
  ]);

  // Load earlier messages (pagination)
  const handleLoadOlder = async () => {
    if (!token || !selectedConvId || !hasMore || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const nextPage = page + 1;
      const res = await getConversationMessages(selectedConvId, token, nextPage, 30);
      if (res.success) {
        const older = res.messages || [];
        setMessages((prev) => {
          const existingIds = new Set(prev.map((m) => m._id));
          const uniqueOlder = older.filter((m) => !existingIds.has(m._id));
          return [...uniqueOlder, ...prev];
        });
        setPage(res.pagination?.page || nextPage);
        setHasMore(Boolean(res.pagination?.hasMore));
      }
    } catch {
      // non-fatal
    } finally {
      setLoadingOlder(false);
    }
  };

  // Send message handler
  const handleSendMessage = async () => {
    if (!token || !selectedConvId || sending) return;
    const trimmed = draftText.trim();
    if (!trimmed) return;

    setSending(true);
    setSendError(null);
    const clientMessageId = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

    try {
      const res = await sendDirectMessage(
        selectedConvId,
        trimmed,
        token,
        clientMessageId
      );
      if (res.success && res.message) {
        setDraftText("");
        setFirstUnreadId(null);
        setMessages((prev) => {
          if (prev.some((m) => m._id === res.message._id)) return prev;
          return [...prev, res.message];
        });
        scrollToBottom("smooth");
        loadConversations();
      }
    } catch (err) {
      setSendError(
        err instanceof Error ? err.message : "Failed to send message."
      );
    } finally {
      setSending(false);
    }
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  // User search in New Chat modal
  useEffect(() => {
    if (!isNewChatOpen) return;
    const q = userSearchQuery.trim();
    if (!q) {
      setUserResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setSearchingUsers(true);
      setNewChatError(null);
      try {
        const res = await searchUsers(q);
        if (res.success) {
          setUserResults(
            (res.users || []).filter((u) => u._id !== currentUserId)
          );
        }
      } catch (err) {
        setNewChatError(
          err instanceof Error ? err.message : "Failed to search users."
        );
      } finally {
        setSearchingUsers(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [userSearchQuery, isNewChatOpen, currentUserId]);

  const handleStartChatWithUser = async (targetUserId: string) => {
    if (!token || startingConvUserId) return;
    setStartingConvUserId(targetUserId);
    setNewChatError(null);
    try {
      const res = await getOrCreateConversation({ recipientId: targetUserId }, token);
      if (res.success && res.conversation) {
        setConversations((prev) => {
          const exists = prev.some((c) => c._id === res.conversation._id);
          if (exists) return prev;
          return [res.conversation, ...prev];
        });
        setIsNewChatOpen(false);
        setUserSearchQuery("");
        setUserResults([]);
        selectConversation(res.conversation._id);
      }
    } catch (err) {
      setNewChatError(
        err instanceof Error ? err.message : "Failed to start conversation."
      );
    } finally {
      setStartingConvUserId(null);
    }
  };

  const filteredConversations = useMemo(() => {
    const q = convSearch.trim().toLowerCase().replace(/^@+/, "");
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.otherParticipant.username.toLowerCase().includes(q) ||
        (c.otherParticipant.displayName || "").toLowerCase().includes(q)
    );
  }, [conversations, convSearch]);

  // Auth Loading Guard
  if (authLoading) {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#FF1538]" />
      </div>
    );
  }

  // Guest Guard
  if (!isAuthenticated) {
    return (
      <div className="mx-auto my-20 flex max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-[#FF1538]/20 text-[#FF1538] mb-5">
          <MessageCircle className="h-10 w-10" />
        </div>
        <h1 className="text-xl sm:text-2xl font-bold text-white">
          Sign in to access Messages
        </h1>
        <p className="mt-2 text-sm text-[#A1A1AA] max-w-sm">
          Connect directly with CLIPOZA creators and friends using private @username messaging.
        </p>
        <Link
          href="/login?redirect=/messages"
          className="mt-6 flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] hover:opacity-90 px-6 py-2.5 text-sm font-semibold text-white transition-opacity shadow-sm"
        >
          <UserCircle className="h-5 w-5" />
          <span>Sign In</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-2 py-3 sm:px-6 sm:py-5">
      {/* Start New Chat Modal */}
      {isNewChatOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs animate-in fade-in duration-150">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="New message"
            className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#121212] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
              <h2 className="text-base font-bold text-white">New Message</h2>
              <button
                type="button"
                onClick={() => setIsNewChatOpen(false)}
                aria-label="Close new message dialog"
                className="rounded-full p-1.5 text-[#A1A1AA] hover:bg-white/[0.08] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#A1A1AA]" />
                <input
                  type="text"
                  autoFocus
                  value={userSearchQuery}
                  onChange={(e) => setUserSearchQuery(e.target.value)}
                  placeholder="Search by @username or name..."
                  className="w-full rounded-xl border border-white/10 bg-[#151515] pl-10 pr-4 py-2.5 text-sm text-white placeholder-[#A1A1AA] focus:border-[#FF1538] focus:outline-none"
                />
              </div>

              {newChatError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{newChatError}</span>
                </div>
              )}

              <div className="max-h-72 overflow-y-auto space-y-1">
                {searchingUsers ? (
                  <div className="flex items-center justify-center py-8 text-[#A1A1AA]">
                    <Loader2 className="h-5 w-5 animate-spin text-[#FF1538]" />
                  </div>
                ) : !userSearchQuery.trim() ? (
                  <p className="py-8 text-center text-xs text-[#A1A1AA]">
                    Type a @username to find someone to message.
                  </p>
                ) : userResults.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#A1A1AA]">
                    No users found matching &quot;{userSearchQuery}&quot;.
                  </p>
                ) : (
                  userResults.map((u) => (
                    <button
                      key={u._id}
                      type="button"
                      disabled={startingConvUserId === u._id}
                      onClick={() => handleStartChatWithUser(u._id)}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-[#151515] transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <img
                        src={u.avatar || DEFAULT_AVATAR}
                        alt={u.username}
                        className="h-10 w-10 rounded-full object-cover border border-white/15 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-white">
                          {u.displayName || u.username}
                        </p>
                        <p className="truncate text-xs font-medium text-[#FF1538]">
                          @{u.username}
                        </p>
                      </div>
                      {startingConvUserId === u._id ? (
                        <Loader2 className="h-4 w-4 animate-spin text-[#FF1538]" />
                      ) : (
                        <span className="rounded-full bg-[#FF1538]/20 px-3 py-1 text-xs font-semibold text-[#FF4D6A]">
                          Chat
                        </span>
                      )}
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Split Inbox + Active Chat Shell */}
      <div className="flex h-[calc(100vh-6rem)] min-h-[520px] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121212] shadow-2xl">
        {/* ================= LEFT PANE: CONVERSATIONS INBOX ================= */}
        <aside
          className={`w-full md:w-80 lg:w-96 shrink-0 flex-col border-r border-white/[0.08] bg-[#121212] ${
            selectedConvId ? "hidden md:flex" : "flex"
          }`}
        >
          {/* Inbox Header */}
          <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3.5">
            <div>
              <h1 className="text-lg font-bold text-white">Messages</h1>
              <p className="text-[11px] text-[#A1A1AA]">
                @{user?.username}
              </p>
            </div>
            <button
              type="button"
              data-testid="new-chat-button"
              onClick={() => setIsNewChatOpen(true)}
              aria-label="Start new chat"
              className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90 transition-opacity cursor-pointer"
            >
              <SquarePen className="h-3.5 w-3.5" />
              <span>New Chat</span>
            </button>
          </div>

          {/* Search Existing Conversations */}
          <div className="p-3 border-b border-white/[0.06]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#A1A1AA]" />
              <input
                type="text"
                value={convSearch}
                onChange={(e) => setConvSearch(e.target.value)}
                placeholder="Search conversations..."
                className="w-full rounded-xl border border-white/10 bg-[#151515] pl-9 pr-3 py-2 text-xs sm:text-sm text-white placeholder-[#A1A1AA] focus:border-[#FF1538] focus:outline-none"
              />
            </div>
          </div>

          {/* Conversation List */}
          <div className="flex-1 overflow-y-auto divide-y divide-white/[0.04]">
            {inboxLoading ? (
              <div className="flex flex-col items-center justify-center py-16 text-[#A1A1AA] gap-2">
                <Loader2 className="h-6 w-6 animate-spin text-[#FF1538]" />
                <span className="text-xs">Loading inbox...</span>
              </div>
            ) : inboxError ? (
              <div className="p-6 text-center space-y-3">
                <p className="text-xs text-rose-400">{inboxError}</p>
                <button
                  type="button"
                  onClick={loadConversations}
                  className="rounded-full bg-[#151515] px-4 py-1.5 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#151515] text-[#FF1538] mb-3">
                  <MessageCircle className="h-6 w-6" />
                </div>
                <p className="text-sm font-semibold text-white">
                  {convSearch ? "No matching chats" : "No messages yet"}
                </p>
                <p className="mt-1 text-xs text-[#A1A1AA] max-w-xs">
                  {convSearch
                    ? "Try searching a different @username."
                    : "Start a private conversation with any CLIPOZA creator."}
                </p>
                {!convSearch && (
                  <button
                    type="button"
                    onClick={() => setIsNewChatOpen(true)}
                    className="mt-4 rounded-full bg-[#151515] border border-white/10 px-4 py-1.5 text-xs font-semibold text-white hover:border-[#FF1538] cursor-pointer"
                  >
                    Start a Chat
                  </button>
                )}
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isSelected = conv._id === selectedConvId;
                const peer = conv.otherParticipant;
                return (
                  <button
                    key={conv._id}
                    type="button"
                    onClick={() => selectConversation(conv._id)}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[#151515] border-l-2 border-[#FF1538]"
                        : "hover:bg-white/[0.04]"
                    }`}
                  >
                    <img
                      src={peer.avatar || DEFAULT_AVATAR}
                      alt={peer.username}
                      className="h-11 w-11 rounded-full object-cover border border-white/15 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-white">
                          {peer.displayName || peer.username}
                        </p>
                        {conv.lastMessageAt && (
                          <span className="shrink-0 text-[10px] text-[#A1A1AA]">
                            {formatTimeAgo(conv.lastMessageAt)}
                          </span>
                        )}
                      </div>
                      <p className="truncate text-[11px] font-medium text-[#FF1538]">
                        @{peer.username}
                      </p>
                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <p
                          className={`truncate text-xs ${
                            conv.unreadCount > 0
                              ? "font-semibold text-white"
                              : "text-[#A1A1AA]"
                          }`}
                        >
                          {conv.lastMessage?.text || "Start the conversation"}
                        </p>
                        {conv.unreadCount > 0 && (
                          <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] px-1.5 text-[10px] font-bold text-white">
                            {conv.unreadCount > 99 ? "99+" : conv.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* ================= RIGHT PANE: ACTIVE CHAT ================= */}
        <section
          className={`flex-1 flex-col bg-[#080808]/60 backdrop-blur-[2px] min-w-0 ${
            selectedConvId ? "flex" : "hidden md:flex"
          }`}
        >
          {!selectedConvId || !activeConversation ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-[#121212] border border-white/[0.08] text-[#FF1538] mb-4">
                <MessageCircle className="h-10 w-10" />
              </div>
              <h2 className="text-xl font-bold text-white">Your Messages</h2>
              <p className="mt-1.5 max-w-sm text-sm text-[#A1A1AA]">
                Select a conversation from the inbox or start a new private chat by searching any @username.
              </p>
              <button
                type="button"
                onClick={() => setIsNewChatOpen(true)}
                className="mt-5 rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 transition-opacity cursor-pointer"
              >
                Send Message
              </button>
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#121212] px-4 py-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedConvId("");
                      router.replace("/messages", { scroll: false });
                    }}
                    aria-label="Back to inbox"
                    className="md:hidden rounded-full p-1.5 text-[#A1A1AA] hover:bg-white/[0.08] hover:text-white cursor-pointer"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                  <Link
                    href={`/channel/${activeConversation.otherParticipant._id}`}
                    className="flex items-center gap-3 min-w-0 group"
                  >
                    <img
                      src={activeConversation.otherParticipant.avatar || DEFAULT_AVATAR}
                      alt={activeConversation.otherParticipant.username}
                      className="h-10 w-10 rounded-full object-cover border border-white/15 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white group-hover:text-[#FF1538] transition-colors">
                        {activeConversation.otherParticipant.displayName ||
                          activeConversation.otherParticipant.username}
                      </p>
                      <p className="truncate text-xs font-medium text-[#FF1538]">
                        @{activeConversation.otherParticipant.username}
                      </p>
                    </div>
                  </Link>
                </div>
              </div>

              {/* Messages Scroll Area */}
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
                {hasMore && (
                  <div className="flex justify-center pb-2">
                    <button
                      type="button"
                      onClick={handleLoadOlder}
                      disabled={loadingOlder}
                      className="rounded-full border border-white/10 bg-[#121212] px-4 py-1.5 text-xs font-semibold text-[#A1A1AA] hover:text-white cursor-pointer disabled:opacity-50"
                    >
                      {loadingOlder ? "Loading..." : "Load earlier messages"}
                    </button>
                  </div>
                )}

                {msgsLoading ? (
                  <div className="flex h-full items-center justify-center py-12">
                    <Loader2 className="h-7 w-7 animate-spin text-[#FF1538]" />
                  </div>
                ) : msgsError ? (
                  <div className="p-6 text-center text-xs text-rose-400">
                    {msgsError}
                  </div>
                ) : messages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center py-16 text-center">
                    <p className="text-sm font-semibold text-white">
                      Say hello to @{activeConversation.otherParticipant.username}
                    </p>
                    <p className="mt-1 text-xs text-[#A1A1AA]">
                      Messages are private between you and this creator.
                    </p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMine = getSenderId(msg) === String(currentUserId);
                    const showUnreadDivider = firstUnreadId === msg._id;

                    return (
                      <React.Fragment key={msg._id}>
                        {showUnreadDivider && (
                          <div className="my-3 flex items-center gap-3">
                            <div className="h-px flex-1 bg-[#FF1538]/40" />
                            <span className="rounded-full bg-[#FF1538]/20 px-3 py-0.5 text-[11px] font-semibold text-[#FF4D6A]">
                              New messages
                            </span>
                            <div className="h-px flex-1 bg-[#FF1538]/40" />
                          </div>
                        )}
                        <div
                          className={`flex flex-col ${
                            isMine ? "items-end" : "items-start"
                          }`}
                        >
                          <div
                            className={`max-w-[78%] sm:max-w-[68%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap break-words leading-relaxed ${
                              isMine
                                ? "bg-gradient-to-r from-[#FF1538] to-[#A90020] text-white rounded-br-sm"
                                : "bg-[#151515] text-zinc-100 border border-white/[0.06] rounded-bl-sm"
                            }`}
                          >
                            {msg.text}
                          </div>
                          <div className="mt-1 flex items-center gap-1.5 text-[10px] text-[#A1A1AA] px-1">
                            <span>{formatMsgTime(msg.createdAt)}</span>
                            {isMine && (
                              <span className="inline-flex items-center gap-0.5">
                                {msg.status === "seen" ? (
                                  <>
                                    <CheckCheck className="h-3 w-3 text-[#FF1538]" />
                                    <span className="text-[#FF4D6A]">Seen</span>
                                  </>
                                ) : msg.status === "delivered" ? (
                                  <>
                                    <CheckCheck className="h-3 w-3" />
                                    <span>Delivered</span>
                                  </>
                                ) : (
                                  <>
                                    <Check className="h-3 w-3" />
                                    <span>Sent</span>
                                  </>
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                      </React.Fragment>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Message Composer */}
              <div className="border-t border-white/[0.08] bg-[#121212] p-3 shrink-0">
                {sendError && (
                  <p className="mb-2 text-xs text-rose-400">{sendError}</p>
                )}
                <div className="flex items-end gap-2">
                  <textarea
                    rows={1}
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    onKeyDown={handleComposerKeyDown}
                    placeholder={`Message @${activeConversation.otherParticipant.username}...`}
                    maxLength={2000}
                    className="flex-1 resize-none rounded-2xl border border-white/10 bg-[#151515] px-4 py-2.5 text-sm text-white placeholder-[#A1A1AA] focus:border-[#FF1538] focus:outline-none max-h-32"
                  />
                  <button
                    type="button"
                    onClick={handleSendMessage}
                    disabled={!draftText.trim() || sending}
                    aria-label="Send message"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] text-white hover:opacity-90 transition-opacity disabled:opacity-40 cursor-pointer"
                  >
                    {sending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

export default function MessagesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#FF1538]" />
        </div>
      }
    >
      <MessagesWorkspace />
    </Suspense>
  );
}

