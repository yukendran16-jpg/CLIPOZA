"use client";

import React, { Suspense, useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Bell,
  Check,
  Video as VideoIcon,
  Upload,
  Calendar,
  AlertCircle,
  RefreshCw,
  Info,
  LogIn,
  X,
  PlaySquare,
  Edit3,
  Loader2,
  MessageCircle
} from "lucide-react";
import {
  ChannelProfile,
  Video,
  getChannelProfile,
  getVideosByChannel,
  getSubscriptionStatus,
  subscribeToChannel,
  unsubscribeFromChannel,
  updateUserProfile,
  getOrCreateConversation
} from "@/lib/api";
import { formatCompactNumber } from "@/lib/formatters";
import { useAuth } from "@/context/AuthContext";
import VideoCard from "@/components/VideoCard";
import DownloadsSection from "@/components/DownloadsSection";

function ChannelProfileContent() {
  const params = useParams();
  const router = useRouter();
  const channelId = typeof params?.id === "string" ? params.id : "";

  const { user, token: authContextToken, isAuthenticated, loading: authLoading, updateUser } = useAuth();

  // Redirect /channel/me to user's canonical channel URL
  useEffect(() => {
    if (channelId === "me" && !authLoading) {
      const activeId = user?._id || (user as any)?.id;
      if (activeId) {
        router.replace(`/channel/${activeId}`);
      } else {
        router.replace("/login?redirect=/channel/me");
      }
    }
  }, [channelId, authLoading, user, router]);

  // Channel & Video Data State
  const [channel, setChannel] = useState<ChannelProfile | null>(null);
  const [videos, setVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Channel Customization Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editUsername, setEditUsername] = useState("");
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editAvatar, setEditAvatar] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editPreferredLanguage, setEditPreferredLanguage] = useState("en");
  const [isSaving, setIsSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editSuccessNotice, setEditSuccessNotice] = useState<string | null>(null);
  const [isStartingChat, setIsStartingChat] = useState(false);

  // Active Tab: "videos" | "about" | "downloads"
  const [activeTab, setActiveTab] = useState<"videos" | "about" | "downloads">("videos");

  // Subscription State
  const [subscriberCount, setSubscriberCount] = useState<number>(0);
  const [isSubscribed, setIsSubscribed] = useState<boolean>(false);
  const [isSubLoading, setIsSubLoading] = useState<boolean>(false);
  const [subNotice, setSubNotice] = useState<string | null>(null);

  // Guest Sign-In Modal State
  const [showSignInModal, setShowSignInModal] = useState<boolean>(false);

  // Return verified token from AuthContext only when authenticated
  const getStoredToken = useCallback(() => {
    return isAuthenticated && authContextToken ? authContextToken : "";
  }, [isAuthenticated, authContextToken]);

  // Fetch all channel data: profile, videos, and subscription status
  const fetchChannelData = useCallback(async () => {
    if (!channelId || channelId === "me") return;
    if (!/^[a-fA-F0-9]{24}$/.test(channelId)) {
      setError("Invalid channel ID format.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const token = getStoredToken();

      // Parallelize fetching channel details, videos, and subscription status
      const [profileRes, videosRes, subRes] = await Promise.allSettled([
        getChannelProfile(channelId),
        getVideosByChannel(channelId),
        getSubscriptionStatus(channelId, token || undefined)
      ]);

      // 1. Process Channel Profile
      if (profileRes.status === "fulfilled" && profileRes.value.success) {
        setChannel(profileRes.value.channel);
        setSubscriberCount(profileRes.value.channel.subscribersCount || 0);
      } else {
        const errorMsg =
          profileRes.status === "rejected"
            ? (profileRes.reason as Error)?.message || "Channel not found."
            : "Failed to load channel details.";
        throw new Error(errorMsg);
      }

      // 2. Process Channel Videos
      if (videosRes.status === "fulfilled" && videosRes.value.success) {
        setVideos(videosRes.value.videos || []);
      } else {
        setVideos([]);
      }

      // 3. Process Subscription Status
      if (subRes.status === "fulfilled" && subRes.value.success) {
        setIsSubscribed(Boolean(subRes.value.isSubscribed));
        if (typeof subRes.value.subscriberCount === "number") {
          setSubscriberCount(subRes.value.subscriberCount);
        }
      }
    } catch (err) {
      console.warn("Channel Load Notice:", err);
      setError(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred while loading this channel."
      );
    } finally {
      setLoading(false);
    }
  }, [channelId, getStoredToken]);

  useEffect(() => {
    fetchChannelData();
  }, [fetchChannelData]);

  // Handle Subscribe / Unsubscribe with optimistic UI and rollback
  const handleSubscribeToggle = async () => {
    if (isSubLoading || !channelId) return;

    const token = getStoredToken();
    if (!token || !isAuthenticated) {
      setShowSignInModal(true);
      return;
    }

    // Prevent subscribing to own channel
    if (user?._id === channelId) {
      return;
    }

    setSubNotice(null);

    // Optimistic UI update
    const previousIsSubscribed = isSubscribed;
    const previousSubscriberCount = subscriberCount;

    const nextIsSubscribed = !previousIsSubscribed;
    const nextSubscriberCount = nextIsSubscribed
      ? previousSubscriberCount + 1
      : Math.max(0, previousSubscriberCount - 1);

    setIsSubscribed(nextIsSubscribed);
    setSubscriberCount(nextSubscriberCount);
    setIsSubLoading(true);

    try {
      let res;
      if (nextIsSubscribed) {
        res = await subscribeToChannel(channelId, token);
      } else {
        res = await unsubscribeFromChannel(channelId, token);
      }

      if (res && res.success) {
        setIsSubscribed(res.isSubscribed);
        setSubscriberCount(res.subscriberCount);
      } else {
        // Rollback
        setIsSubscribed(previousIsSubscribed);
        setSubscriberCount(previousSubscriberCount);
        setSubNotice(res?.message || "Failed to update subscription status.");
        setTimeout(() => setSubNotice(null), 4000);
      }
    } catch (err) {
      // Rollback on network/server error
      setIsSubscribed(previousIsSubscribed);
      setSubscriberCount(previousSubscriberCount);
      setSubNotice(
        err instanceof Error
          ? err.message
          : "Error updating subscription. Please try again."
      );
      setTimeout(() => setSubNotice(null), 4000);
    } finally {
      setIsSubLoading(false);
    }
  };

  // Open Edit Profile / Customization Modal with current channel data
  const openEditModal = () => {
    if (!channel) return;
    setEditUsername(channel.username || "");
    setEditDisplayName(channel.displayName || channel.username || "");
    setEditAvatar(channel.avatar || "");
    setEditDescription(channel.channelDescription || "");
    setEditLocation(channel.location || "");
    setEditPreferredLanguage(user?.preferredLanguage || "en");
    setEditError(null);
    setIsEditModalOpen(true);
  };

  const handleStartMessage = async () => {
    if (!channel) return;
    if (!isAuthenticated) {
      router.push(`/login?redirect=/channel/${channel._id}`);
      return;
    }
    const token = getStoredToken();
    if (!token || isStartingChat) return;

    setIsStartingChat(true);
    try {
      const res = await getOrCreateConversation({ recipientId: channel._id }, token);
      if (res.success && res.conversation?._id) {
        router.push(`/messages?conv=${res.conversation._id}`);
      }
    } catch (err) {
      setSubNotice(
        err instanceof Error ? err.message : "Could not start conversation."
      );
      setTimeout(() => setSubNotice(null), 4000);
    } finally {
      setIsStartingChat(false);
    }
  };

  // Handle Save Profile Customization
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = getStoredToken();
    if (!token || isSaving) return;

    setEditError(null);

    const trimmedUsername = editUsername.trim().toLowerCase();
    const trimmedDisplayName = editDisplayName.trim();
    const trimmedAvatar = editAvatar.trim();
    const trimmedDesc = editDescription.trim();

    if (!trimmedUsername || trimmedUsername.length < 3 || trimmedUsername.length > 30) {
      setEditError("Username must be between 3 and 30 characters long.");
      return;
    }

    if (!/^[a-z0-9._]+$/.test(trimmedUsername)) {
      setEditError("Username can only contain letters, numbers, underscores, and periods.");
      return;
    }

    if (trimmedUsername.startsWith(".") || trimmedUsername.endsWith(".")) {
      setEditError("Username cannot start or end with a period.");
      return;
    }

    if (trimmedUsername.includes("..")) {
      setEditError("Username cannot contain consecutive periods.");
      return;
    }

    if (trimmedDisplayName.length > 50) {
      setEditError("Display name cannot exceed 50 characters.");
      return;
    }

    // Validate avatar URL if provided
    if (trimmedAvatar) {
      const urlRegex = /^https?:\/\/.+/i;
      if (!urlRegex.test(trimmedAvatar)) {
        setEditError("Avatar must be a valid HTTP or HTTPS URL (e.g. https://example.com/avatar.jpg).");
        return;
      }
      if (trimmedAvatar.length > 1000) {
        setEditError("Avatar URL cannot exceed 1000 characters.");
        return;
      }
    }

    if (trimmedDesc.length > 1000) {
      setEditError("Channel description cannot exceed 1000 characters.");
      return;
    }

    setIsSaving(true);

    try {
      const res = await updateUserProfile(
        {
          username: trimmedUsername,
          displayName: trimmedDisplayName || trimmedUsername,
          avatar: trimmedAvatar,
          channelDescription: trimmedDesc,
          location: editLocation.trim(),
          preferredLanguage: editPreferredLanguage
        },
        token
      );

      if (res.success && res.user) {
        // 1. Immediately update AuthContext (and Navbar)
        updateUser(res.user);

        // 2. Immediately update local channel state
        setChannel((prev) =>
          prev
            ? {
                ...prev,
                username: res.user.username,
                avatar: res.user.avatar,
                channelDescription: res.user.channelDescription || "",
                location: res.user.location || ""
              }
            : null
        );

        setEditSuccessNotice("Channel customized successfully!");
        setTimeout(() => setEditSuccessNotice(null), 3500);
        setIsEditModalOpen(false);
      } else {
        setEditError(res.message || "Failed to update channel profile.");
      }
    } catch (err: any) {
      setEditError(err.message || "An error occurred while saving customization.");
    } finally {
      setIsSaving(false);
    }
  };

  // 1. Loading Skeleton
  if (loading) {
    return <ChannelPageSkeleton />;
  }

  // 2. Error / Channel Not Found
  if (error || !channel) {
    return (
      <div className="mx-auto my-24 flex max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400">
          <AlertCircle className="h-8 w-8" />
        </div>
        <h2 className="mt-4 text-xl font-bold text-zinc-900 dark:text-white">
          Channel Not Found
        </h2>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          {error || "The channel you are looking for does not exist or may have been deleted."}
        </p>
        <div className="mt-6 flex items-center gap-3">
          <button
            onClick={fetchChannelData}
            className="inline-flex items-center gap-2 rounded-full bg-zinc-900 dark:bg-white dark:text-zinc-900 text-white px-5 py-2.5 text-sm font-semibold hover:bg-zinc-800 transition-colors"
          >
            <RefreshCw className="h-4 w-4" />
            Try Again
          </button>
          <Link
            href="/"
            className="rounded-full border border-zinc-300 dark:border-zinc-700 px-5 py-2.5 text-sm font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  const currentUserId = user?._id || (user as any)?.id;
  const channelOwnerId = channel?._id || (channel as any)?.id;
  const isOwner = Boolean(
    currentUserId &&
    (
      (channelOwnerId && String(currentUserId) === String(channelOwnerId)) ||
      (channelId && String(currentUserId) === String(channelId))
    )
  );
  const fallbackAvatar =
    "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=240&q=80";

  const formattedJoinedDate = channel.createdAt
    ? new Date(channel.createdAt).toLocaleDateString("en-US", {
        month: "long",
        year: "numeric"
      })
    : "Recently";

  return (
    <div className="min-h-screen bg-transparent text-zinc-100">
      {/* Decorative Channel Banner */}
      <div className="relative h-32 sm:h-48 md:h-56 lg:h-64 w-full overflow-hidden bg-gradient-to-r from-zinc-800 via-neutral-900 to-stone-900">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(220,38,38,0.18),transparent_50%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_bottom_left,rgba(59,130,246,0.12),transparent_50%)]" />
        <div className="absolute inset-0 opacity-10 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:24px_24px]" />
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Channel Header Profile Section */}
        <div className="relative -mt-12 sm:-mt-16 md:-mt-20 flex flex-col md:flex-row md:items-end md:justify-between gap-6 pb-6 border-b border-zinc-200 dark:border-zinc-800">
          {/* Avatar and Channel Bio */}
          <div className="flex flex-col sm:flex-row items-center sm:items-start md:items-end gap-5 text-center sm:text-left">
            <div className="relative shrink-0">
              <img
                src={channel.avatar || fallbackAvatar}
                alt={channel.username}
                className="h-24 w-24 sm:h-32 sm:w-32 md:h-36 md:w-36 rounded-full object-cover border-4 border-white dark:border-zinc-950 shadow-lg ring-1 ring-zinc-200 dark:ring-zinc-800"
              />
            </div>

            <div className="flex flex-col">
              <div className="flex items-center justify-center sm:justify-start gap-2">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
                  {channel.displayName || channel.username}
                </h1>
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#FF1538]/20 text-[#FF4D6A] text-[10px]">
                  ✓
                </span>
              </div>

              {/* Subtitle & Metadata */}
              <div className="mt-1 flex flex-wrap items-center justify-center sm:justify-start gap-x-2 gap-y-1 text-sm text-[#A1A1AA]">
                <span className="font-semibold text-[#FF1538]">
                  @{channel.username}
                </span>
                <span>•</span>
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {formatCompactNumber(subscriberCount)}{" "}
                  {subscriberCount === 1 ? "subscriber" : "subscribers"}
                </span>
                <span>•</span>
                <span>
                  {videos.length} {videos.length === 1 ? "video" : "videos"}
                </span>
              </div>

              {/* Channel Bio Description */}
              <p className="mt-2.5 max-w-2xl text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 line-clamp-2">
                {channel.channelDescription && channel.channelDescription.trim()
                  ? channel.channelDescription
                  : `Welcome to the official channel of ${channel.username}. Watch the latest video uploads, stream content, and subscribe for more updates.`}
              </p>
            </div>
          </div>

          {/* Action Buttons: Subscribe or Owner Actions */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 shrink-0">
            {subNotice && (
              <span className="text-xs text-red-500 font-medium">
                {subNotice}
              </span>
            )}
            {editSuccessNotice && (
              <span className="text-xs text-emerald-500 font-semibold animate-in fade-in">
                {editSuccessNotice}
              </span>
            )}

            {authLoading ? (
              <div className="h-9 w-32 rounded-full bg-[#151515] animate-pulse" />
            ) : isOwner ? (
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <span className="rounded-full bg-[#151515] border border-white/[0.08] px-4 py-2 text-xs sm:text-sm font-semibold text-[#A1A1AA]">
                  Your Channel
                </span>
                <button
                  type="button"
                  data-testid="customize-channel-button"
                  onClick={openEditModal}
                  className="flex items-center gap-2 rounded-full bg-[#151515] hover:bg-white/10 text-white border border-white/10 px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Edit3 className="h-4 w-4 text-[#FF1538]" />
                  <span>Customize Channel</span>
                </button>
                <Link
                  href="/upload"
                  className="flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] hover:opacity-90 text-white px-4 py-2 text-xs sm:text-sm font-semibold transition-opacity shadow-sm"
                >
                  <Upload className="h-4 w-4" />
                  <span>Upload Video</span>
                </Link>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleSubscribeToggle}
                  disabled={isSubLoading}
                  className={`flex items-center justify-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold transition-all shadow-xs ${
                    isSubscribed
                      ? "bg-[#151515] hover:bg-white/10 text-zinc-200 border border-white/10"
                      : "bg-gradient-to-r from-[#FF1538] to-[#A90020] hover:opacity-90 text-white"
                  } ${
                    isSubLoading
                      ? "opacity-75 cursor-not-allowed"
                      : "cursor-pointer"
                  }`}
                >
                  {isSubscribed ? (
                    <>
                      <Check className="h-4 w-4 text-zinc-300" />
                      <span>Subscribed</span>
                    </>
                  ) : (
                    <>
                      <Bell className="h-4 w-4" />
                      <span>Subscribe</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  data-testid="channel-message-button"
                  onClick={handleStartMessage}
                  disabled={isStartingChat}
                  className="flex items-center justify-center gap-2 rounded-full border border-white/15 bg-[#151515] px-5 py-2.5 text-sm font-semibold text-white hover:border-[#FF1538]/60 hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isStartingChat ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#FF1538]" />
                  ) : (
                    <MessageCircle className="h-4 w-4 text-[#FF1538]" />
                  )}
                  <span>Message</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-8 border-b border-white/[0.08] mt-2">
          <button
            onClick={() => setActiveTab("videos")}
            className={`py-3.5 text-sm font-semibold relative transition-colors ${
              activeTab === "videos"
                ? "text-white"
                : "text-[#A1A1AA] hover:text-white"
            }`}
          >
            Videos ({videos.length})
            {activeTab === "videos" && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-[#FF1538] to-[#A90020] rounded-full" />
            )}
          </button>

          <button
            onClick={() => setActiveTab("about")}
            className={`py-3.5 text-sm font-semibold relative transition-colors ${
              activeTab === "about"
                ? "text-zinc-900 dark:text-white"
                : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            About
            {activeTab === "about" && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-zinc-900 dark:bg-white rounded-full" />
            )}
          </button>

          {isOwner && (
            <button
              onClick={() => setActiveTab("downloads")}
              className={`py-3.5 text-sm font-semibold relative transition-colors ${
                activeTab === "downloads"
                  ? "text-white"
                  : "text-[#A1A1AA] hover:text-white"
              }`}
            >
              Downloads
              {activeTab === "downloads" && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-[#FF1538] to-[#A90020] rounded-full" />
              )}
            </button>
          )}
        </div>

        {/* Tab Content */}
        <div className="py-8">
          {activeTab === "videos" ? (
            <div>
              {videos.length === 0 ? (
                /* Empty Videos State */
                <div className="my-16 flex flex-col items-center justify-center text-center p-8 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-3xl">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
                    <PlaySquare className="h-8 w-8 text-zinc-400" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-zinc-900 dark:text-white">
                    No videos uploaded yet
                  </h3>
                  <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400 max-w-sm">
                    {isOwner
                      ? "You haven't uploaded any videos yet. Share your first video with your subscribers!"
                      : "This channel has not published any videos yet. Check back soon for updates."}
                  </p>
                  {isOwner && (
                    <Link
                      href="/upload"
                      className="mt-6 flex items-center gap-2 rounded-full bg-red-600 hover:bg-red-700 text-white px-5 py-2.5 text-sm font-semibold transition-colors"
                    >
                      <Upload className="h-4 w-4" />
                      <span>Upload Your First Video</span>
                    </Link>
                  )}
                </div>
              ) : (
                /* Responsive Videos Grid */
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-7">
                  {videos.map((video) => (
                    <VideoCard key={video._id} video={video} />
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* About Tab Content */
            <div className="max-w-3xl space-y-8">
              <div>
                <h3 className="text-base font-bold text-zinc-900 dark:text-white mb-2">
                  Description
                </h3>
                <p className="text-sm text-zinc-700 dark:text-zinc-300 whitespace-pre-line leading-relaxed">
                  {channel.channelDescription && channel.channelDescription.trim()
                    ? channel.channelDescription
                    : "No description provided."}
                </p>
              </div>

              <div className="border-t border-zinc-200 dark:border-zinc-800 pt-6">
                <h3 className="text-base font-bold text-zinc-900 dark:text-white mb-4">
                  Channel Stats
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex items-center gap-3 p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800/80">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                      <Calendar className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">Joined</p>
                      <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                        {formattedJoinedDate}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800/80">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                      <VideoIcon className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">Total Uploads</p>
                      <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                        {videos.length} {videos.length === 1 ? "video" : "videos"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "downloads" && isOwner && (
            <DownloadsSection token={getStoredToken()} />
          )}
        </div>
      </div>

      {/* Guest Sign-In Modal */}
      {showSignInModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="relative w-full max-w-md rounded-2xl bg-[#121212] p-6 shadow-2xl border border-white/[0.08]">
            <button
              onClick={() => setShowSignInModal(false)}
              className="absolute top-4 right-4 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex flex-col items-center text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400 mb-4">
                <Bell className="h-7 w-7" />
              </div>

              <h3 className="text-lg font-bold text-zinc-900 dark:text-white">
                Want to subscribe to this channel?
              </h3>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                Sign in to subscribe to{" "}
                <span className="font-semibold text-zinc-900 dark:text-white">
                  {channel.username}
                </span>{" "}
                and receive updates when they post new videos.
              </p>

              <div className="mt-6 flex w-full flex-col gap-2.5">
                <Link
                  href={`/login?redirect=/channel/${channelId}`}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] hover:opacity-90 text-white py-2.5 text-sm font-semibold transition-opacity"
                >
                  <LogIn className="h-4 w-4" />
                  <span>Sign In</span>
                </Link>

                <button
                  type="button"
                  onClick={() => setShowSignInModal(false)}
                  className="w-full rounded-full border border-zinc-300 dark:border-zinc-700 py-2.5 text-sm font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit / Customize Channel Modal (Owner Only) */}
      {isOwner && isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div
            role="dialog"
            aria-modal="true"
            className="relative w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 transition-all"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400">
                  <Edit3 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base sm:text-lg text-zinc-900 dark:text-white">
                    Customize channel
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Update your channel username, avatar, and description
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!isSaving) {
                    setIsEditModalOpen(false);
                    setEditError(null);
                  }
                }}
                disabled={isSaving}
                className="rounded-full p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-white transition-colors disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Error Banner */}
            {editError && (
              <div
                role="alert"
                className="mt-4 flex items-center gap-2 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/40 p-3 text-xs font-medium text-red-700 dark:text-red-400 animate-in fade-in"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            {/* Customization Form */}
            <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
              {/* Display Name Section */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
                    Display Name
                  </label>
                  <span className="text-[11px] text-[#A1A1AA]">
                    {editDisplayName.length} / 50
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={50}
                  placeholder="Your Name"
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#151515] px-3.5 py-2 text-xs sm:text-sm text-white placeholder-[#A1A1AA] focus:outline-none focus:border-[#FF1538] focus:ring-1 focus:ring-[#FF1538] transition-colors"
                />
              </div>

              {/* Username Section */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
                    Username (@handle)
                  </label>
                  <span className="text-[11px] text-[#A1A1AA]">
                    3–30 chars (letters, numbers, _ or .)
                  </span>
                </div>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs sm:text-sm font-semibold text-[#FF1538]">
                    @
                  </span>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={30}
                    placeholder="channel.handle"
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#151515] pl-8 pr-3.5 py-2 text-xs sm:text-sm text-white placeholder-[#A1A1AA] focus:outline-none focus:border-[#FF1538] focus:ring-1 focus:ring-[#FF1538] transition-colors"
                  />
                </div>
              </div>

              {/* Avatar Section & Live Preview */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#A1A1AA] mb-2">
                  Channel Avatar
                </label>
                <div className="flex items-center gap-4">
                  <div className="relative h-16 w-16 sm:h-20 sm:w-20 shrink-0 overflow-hidden rounded-full border-2 border-white/15 shadow-sm bg-[#151515]">
                    <img
                      src={editAvatar.trim() || channel.avatar || fallbackAvatar}
                      alt="Avatar Preview"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = fallbackAvatar;
                      }}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <input
                      type="url"
                      placeholder="https://example.com/avatar.jpg"
                      value={editAvatar}
                      onChange={(e) => setEditAvatar(e.target.value)}
                      maxLength={1000}
                      className="w-full rounded-xl border border-white/10 bg-[#151515] px-3.5 py-2 text-xs sm:text-sm text-white placeholder-[#A1A1AA] focus:outline-none focus:border-[#FF1538] focus:ring-1 focus:ring-[#FF1538] transition-colors"
                    />
                    <p className="mt-1 text-[11px] text-[#A1A1AA]">
                      Enter an image URL (Unsplash, Cloudinary, Imgur, etc.)
                    </p>
                  </div>
                </div>
              </div>

              {/* Channel Description */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
                    Channel Description
                  </label>
                  <span
                    className={`text-[11px] ${
                      editDescription.length > 900
                        ? "text-[#A90020] font-bold"
                        : "text-[#A1A1AA]"
                    }`}
                  >
                    {editDescription.length} / 1000
                  </span>
                </div>
                <textarea
                  rows={4}
                  placeholder="Tell viewers about your channel, content topics, schedule, and social links..."
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  maxLength={1000}
                  className="w-full rounded-xl border border-white/10 bg-[#151515] p-3 text-xs sm:text-sm text-white placeholder-[#A1A1AA] focus:outline-none focus:border-[#FF1538] focus:ring-1 focus:ring-[#FF1538] transition-colors resize-none leading-relaxed"
                />
              </div>

              {/* Location & Preferred Comment Language */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#A1A1AA] mb-1.5">
                    Location (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Chennai, India"
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    maxLength={80}
                    className="w-full rounded-xl border border-white/10 bg-[#151515] px-3.5 py-2 text-xs sm:text-sm text-white placeholder-[#A1A1AA] focus:outline-none focus:border-[#FF1538] focus:ring-1 focus:ring-[#FF1538] transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#A1A1AA] mb-1.5">
                    Preferred Language
                  </label>
                  <select
                    value={editPreferredLanguage}
                    onChange={(e) => setEditPreferredLanguage(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#151515] px-3.5 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-[#FF1538] focus:ring-1 focus:ring-[#FF1538] transition-colors cursor-pointer"
                  >
                    <option value="en">English</option>
                    <option value="ta">Tamil (தமிழ்)</option>
                    <option value="hi">Hindi (हिन्दी)</option>
                    <option value="es">Spanish</option>
                    <option value="fr">French</option>
                    <option value="de">German</option>
                    <option value="ja">Japanese</option>
                    <option value="ko">Korean</option>
                    <option value="zh">Chinese</option>
                    <option value="ar">Arabic</option>
                  </select>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditModalOpen(false);
                    setEditError(null);
                  }}
                  disabled={isSaving}
                  className="rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#FF1538] to-[#A90020] hover:opacity-90 text-white px-5 py-2 text-xs sm:text-sm font-semibold transition-opacity disabled:opacity-50 shadow-xs cursor-pointer"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save Changes</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// Shimmer Skeleton for channel loading
function ChannelPageSkeleton() {
  return (
    <div className="min-h-screen bg-[#080808] animate-pulse">
      {/* Banner Skeleton */}
      <div className="h-32 sm:h-48 md:h-56 lg:h-64 w-full bg-zinc-200 dark:bg-zinc-800" />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header Skeleton */}
        <div className="relative -mt-12 sm:-mt-16 md:-mt-20 flex flex-col md:flex-row md:items-end md:justify-between gap-6 pb-6 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex flex-col sm:flex-row items-center sm:items-end gap-5">
            <div className="h-24 w-24 sm:h-32 sm:w-32 md:h-36 md:w-36 rounded-full bg-zinc-300 dark:bg-zinc-700 border-4 border-white dark:border-zinc-950" />
            <div className="space-y-2.5 text-center sm:text-left">
              <div className="h-7 w-48 rounded-lg bg-zinc-300 dark:bg-zinc-700" />
              <div className="h-4 w-36 rounded bg-zinc-200 dark:bg-zinc-800" />
              <div className="h-3 w-64 rounded bg-zinc-200 dark:bg-zinc-800" />
            </div>
          </div>
          <div className="h-10 w-32 rounded-full bg-zinc-300 dark:bg-zinc-700 self-center md:self-end" />
        </div>

        {/* Tabs Skeleton */}
        <div className="flex gap-8 border-b border-zinc-200 dark:border-zinc-800 mt-2 py-3.5">
          <div className="h-4 w-20 rounded bg-zinc-300 dark:bg-zinc-700" />
          <div className="h-4 w-16 rounded bg-zinc-200 dark:bg-zinc-800" />
        </div>

        {/* Grid Skeleton */}
        <div className="py-8 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-7">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="flex flex-col gap-3">
              <div className="aspect-video w-full rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
              <div className="flex gap-3">
                <div className="h-9 w-9 rounded-full bg-zinc-200 dark:bg-zinc-800 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-full rounded bg-zinc-200 dark:bg-zinc-800" />
                  <div className="h-3 w-2/3 rounded bg-zinc-200 dark:bg-zinc-800" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ChannelPage() {
  return (
    <Suspense fallback={<ChannelPageSkeleton />}>
      <ChannelProfileContent />
    </Suspense>
  );
}

