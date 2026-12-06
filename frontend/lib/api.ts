/**
 * TypeScript Data Models for YouTube Clone Video Resources
 */
export interface VideoOwner {
  _id: string;
  username: string;
  displayName?: string;
  avatar: string;
  subscribersCount?: number;
}

export interface Video {
  _id: string;
  title: string;
  description: string;
  videoUrl: string;
  thumbnailUrl: string;
  owner: VideoOwner;
  views: number;
  duration: number;
  category: string;
  tags?: string[];
  videoType?: "normal" | "short";
  requiredPlan?: "free" | "bronze" | "silver" | "gold";
  contentCategory?: "standard" | "premium_video" | "premium_course" | "exclusive_gold";
  locked?: boolean;
  accessDeniedReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VideosResponse {
  success: boolean;
  count: number;
  videos: Video[];
  message?: string;
}

export interface SingleVideoResponse {
  success: boolean;
  video: Video;
  locked?: boolean;
  accessDeniedReason?: string | null;
  accessMessage?: string;
  requiredPlan?: "free" | "bronze" | "silver" | "gold";
  currentPlan?: "free" | "bronze" | "silver" | "gold";
  maxStreamingQuality?: string;
  dailyWatchMinutesLimit?: number | null;
  watchedSeconds?: number;
  message?: string;
}

export interface LikeStatusResponse {
  success: boolean;
  likeCount: number;
  isLiked: boolean;
  message?: string;
}

export interface ToggleLikeResponse {
  success: boolean;
  likeCount: number;
  isLiked: boolean;
  message?: string;
}

export interface AuthUser {
  _id: string;
  username: string;
  displayName?: string;
  email: string;
  avatar: string;
  channelDescription?: string;
  location?: string;
  preferredLanguage?: string;
  role?: "user" | "admin";
  subscribersCount?: number;
  createdAt?: string;
}

export interface AuthResponse {
  success: boolean;
  message?: string;
  token?: string;
  user?: AuthUser;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterCredentials {
  username: string;
  displayName?: string;
  email: string;
  password: string;
}

export interface CurrentUserResponse {
  success: boolean;
  user?: AuthUser;
  message?: string;
}

export interface CommentUser {
  _id: string | null;
  username: string;
  displayName?: string;
  avatar: string;
  location?: string;
}

export type CommentSortMode = "newest" | "oldest" | "most_liked" | "most_relevant";

export type ReportReason =
  | "Spam"
  | "Harassment"
  | "Offensive content"
  | "Hate speech"
  | "Misinformation"
  | "Other";

export interface CommentEditHistoryEntry {
  previousText: string;
  editedAt: string;
}

export interface CommentItem {
  _id: string;
  user: CommentUser;
  video: string;
  text: string;
  parentComment?: string | null;
  detectedLanguage?: string;
  likesCount?: number;
  dislikesCount?: number;
  repliesCount?: number;
  relevanceScore?: number;
  userReaction?: "like" | "dislike" | null;
  hasReported?: boolean;
  isEdited?: boolean;
  editedAt?: string | null;
  isDeleted?: boolean;
  deletedAt?: string | null;
  version?: number;
  moderationStatus?: string;
  editHistory?: CommentEditHistoryEntry[];
  createdAt: string;
  updatedAt: string;
  replies?: CommentItem[];
}

export interface SupportedLanguage {
  code: string;
  label: string;
}

export interface CommentsResponse {
  success: boolean;
  totalComments: number;
  totalTopLevel?: number;
  sort?: string;
  page?: number;
  limit?: number;
  hasMore?: boolean;
  editWindowMinutes?: number;
  deleteWindowMinutes?: number;
  supportedLanguages?: SupportedLanguage[];
  comments: CommentItem[];
  message?: string;
}

export interface SingleCommentResponse {
  success: boolean;
  message?: string;
  comment?: CommentItem;
}

export interface CommentReactionResponse {
  success: boolean;
  likesCount: number;
  dislikesCount: number;
  relevanceScore: number;
  userReaction: "like" | "dislike" | null;
  message?: string;
}

export interface CommentTranslationResponse {
  success: boolean;
  cached?: boolean;
  sourceLanguage?: string;
  targetLanguage?: string;
  translatedText?: string;
  provider?: string;
  message?: string;
}

export interface ActionResponse {
  success: boolean;
  message?: string;
}

export interface SubscriptionStatusResponse {
  success: boolean;
  subscriberCount: number;
  isSubscribed: boolean;
  message?: string;
}

export interface ChannelProfile {
  _id: string;
  username: string;
  displayName?: string;
  avatar: string;
  channelDescription?: string;
  location?: string;
  subscribersCount?: number;
  createdAt?: string;
}

export interface ChannelProfileResponse {
  success: boolean;
  channel: ChannelProfile;
  message?: string;
}

export interface WatchHistoryItem {
  _id: string;
  user: string;
  video: Video;
  watchedAt: string;
}

export interface WatchHistoryResponse {
  success: boolean;
  count: number;
  history: WatchHistoryItem[];
  message?: string;
}

export interface HistoryActionResponse {
  success: boolean;
  message?: string;
  deletedCount?: number;
}

export interface LikedVideoItem {
  _id: string;
  user: string;
  video: Video;
  createdAt: string;
  updatedAt?: string;
}

export interface LikedVideosResponse {
  success: boolean;
  count: number;
  likes: LikedVideoItem[];
  message?: string;
}

// Fallback to localhost:5000/api if environment variable is not defined
const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

export const AUTH_INVALID_EVENT = "auth:invalid-token";

/**
 * Structured API error retaining HTTP status and authentication context
 */
export class ApiError extends Error {
  status: number;
  code?: string;
  isAuthError: boolean;
  isNetworkError: boolean;

  constructor(
    message: string,
    options: {
      status?: number;
      code?: string;
      isAuthError?: boolean;
      isNetworkError?: boolean;
    } = {}
  ) {
    super(message);
    this.name = "ApiError";
    this.status = options.status ?? 0;
    this.code = options.code;
    this.isAuthError = Boolean(options.isAuthError);
    this.isNetworkError = Boolean(options.isNetworkError);
  }
}

/**
 * Sanitize a raw token string, rejecting null/undefined placeholders and empty values
 */
export function sanitizeToken(token?: string | null): string | null {
  if (!token || typeof token !== "string") return null;
  const trimmed = token.trim();
  if (!trimmed || trimmed === "null" || trimmed === "undefined") {
    return null;
  }
  return trimmed;
}

/**
 * Read a valid-looking stored JWT token from browser storage
 */
export function getValidStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  const candidates = [
    localStorage.getItem("token"),
    localStorage.getItem("authToken"),
    sessionStorage.getItem("token"),
  ];
  for (const candidate of candidates) {
    const clean = sanitizeToken(candidate);
    if (clean) return clean;
  }
  return null;
}

/**
 * Clear all persisted authentication tokens from browser storage
 */
export function clearStoredAuthTokens(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem("token");
  localStorage.removeItem("authToken");
  sessionStorage.removeItem("token");
}

/**
 * Notify AuthContext and clear stale credentials when a protected API returns 401
 */
export function notifyInvalidAuth(message: string, code?: string): void {
  clearStoredAuthTokens();
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(AUTH_INVALID_EVENT, {
        detail: { message, code },
      })
    );
  }
}

/**
 * Centralized JSON fetch wrapper with consistent 401 invalid-token handling
 */
async function requestJson<T>(
  url: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
    cache?: RequestCache;
    fallbackError: string;
    isAuthAction?: boolean;
  }
): Promise<T> {
  const cleanToken = sanitizeToken(options.token);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (cleanToken) {
    headers["Authorization"] = `Bearer ${cleanToken}`;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method || "GET",
      cache: options.cache,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch (networkErr) {
    const msg =
      networkErr instanceof Error && networkErr.message
        ? networkErr.message
        : "Network error. Please verify your connection and backend server.";
    throw new ApiError(msg, {
      status: 0,
      isNetworkError: true,
    });
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const errorMessage =
      (data && typeof data.message === "string" && data.message) ||
      `${options.fallbackError} (Status: ${response.status})`;
    const errorCode =
      data && typeof data.code === "string" ? data.code : undefined;

    if (response.status === 401 && cleanToken && !options.isAuthAction) {
      notifyInvalidAuth(errorMessage, errorCode);
      throw new ApiError(errorMessage, {
        status: 401,
        code: errorCode,
        isAuthError: true,
      });
    }

    throw new ApiError(errorMessage, {
      status: response.status,
      code: errorCode,
      isAuthError: response.status === 401 && !options.isAuthAction,
    });
  }

  return data as T;
}

/**
 * Fetch all published videos with optional category, search, or userId filters
 * @param options - Optional query parameters ({ category, search, userId })
 * @returns Promise<VideosResponse>
 */
export async function getVideos(options?: {
  category?: string;
  search?: string;
  userId?: string;
}): Promise<VideosResponse> {
  const url = new URL(`${API_BASE_URL}/videos`);

  if (options?.userId) {
    url.searchParams.append("userId", options.userId);
  }

  if (options?.category && options.category !== "All") {
    url.searchParams.append("category", options.category);
  }

  if (options?.search) {
    url.searchParams.append("search", options.search);
  }

  return requestJson<VideosResponse>(url.toString(), {
    cache: "no-store",
    fallbackError: "Failed to fetch videos",
  });
}

/**
 * Fetch a single video's details by ID and automatically increment its view count
 * @param id - Video MongoDB ObjectId
 * @returns Promise<SingleVideoResponse>
 */
export async function getVideoById(
  id: string,
  token?: string | null
): Promise<SingleVideoResponse> {
  if (!id) {
    throw new ApiError("Video ID is required.", { status: 400 });
  }

  return requestJson<SingleVideoResponse>(`${API_BASE_URL}/videos/${id}`, {
    cache: "no-store",
    token,
    fallbackError: "Failed to fetch video details",
  });
}

/**
 * Fetch like count and whether the requesting user has liked the video
 * @param videoId - MongoDB Video ObjectId
 * @param token - Optional JWT token for authenticated check
 * @returns Promise<LikeStatusResponse>
 */
export async function getVideoLikeStatus(
  videoId: string,
  token?: string
): Promise<LikeStatusResponse> {
  if (!videoId) {
    throw new ApiError("Video ID is required.", { status: 400 });
  }

  return requestJson<LikeStatusResponse>(`${API_BASE_URL}/likes/video/${videoId}`, {
    cache: "no-store",
    token,
    fallbackError: "Failed to fetch like status",
  });
}

/**
 * Toggle like/unlike on a video for an authenticated user
 * @param videoId - MongoDB Video ObjectId
 * @param token - JWT Bearer token
 * @returns Promise<ToggleLikeResponse>
 */
export async function toggleVideoLike(
  videoId: string,
  token: string
): Promise<ToggleLikeResponse> {
  if (!videoId) {
    throw new ApiError("Video ID is required.", { status: 400 });
  }
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required to like a video.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<ToggleLikeResponse>(`${API_BASE_URL}/likes/video/${videoId}`, {
    method: "POST",
    cache: "no-store",
    token: cleanToken,
    fallbackError: "Failed to toggle like",
  });
}

/**
 * Log in an existing user
 * @param credentials - User's email and password
 * @returns Promise<AuthResponse>
 */
export async function loginUser(
  credentials: LoginCredentials
): Promise<AuthResponse> {
  if (!credentials.email || !credentials.password) {
    throw new ApiError("Please enter both email and password.", { status: 400 });
  }

  return requestJson<AuthResponse>(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    body: credentials,
    fallbackError: "Login failed",
    isAuthAction: true,
  });
}

/**
 * Register a new user account
 * @param credentials - Username, email, and password
 * @returns Promise<AuthResponse>
 */
export async function registerUser(
  credentials: RegisterCredentials
): Promise<AuthResponse> {
  if (!credentials.username || !credentials.email || !credentials.password) {
    throw new ApiError("Please fill in all registration fields.", { status: 400 });
  }

  return requestJson<AuthResponse>(`${API_BASE_URL}/auth/register`, {
    method: "POST",
    body: credentials,
    fallbackError: "Registration failed",
    isAuthAction: true,
  });
}

/**
 * Authenticate or register via Google Identity Services ID token
 * @param credential - Google ID token returned by GIS
 * @returns Promise<AuthResponse>
 */
export async function googleAuthUser(
  credential: string
): Promise<AuthResponse> {
  if (!credential || !credential.trim()) {
    throw new ApiError("Google credential is required.", { status: 400 });
  }

  return requestJson<AuthResponse>(`${API_BASE_URL}/auth/google`, {
    method: "POST",
    body: { credential },
    fallbackError: "Google authentication failed",
    isAuthAction: true,
  });
}

/**
 * Validate JWT token and retrieve currently authenticated user profile
 * @param token - Bearer JWT token
 * @returns Promise<CurrentUserResponse>
 */
export async function getCurrentUser(
  token: string
): Promise<CurrentUserResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<CurrentUserResponse>(`${API_BASE_URL}/auth/me`, {
    cache: "no-store",
    token: cleanToken,
    fallbackError: "Failed to fetch user profile",
  });
}

/**
 * Fetch all comments and nested replies for a video
 * @param videoId - MongoDB Video ObjectId
 * @returns Promise<CommentsResponse>
 */
export async function getVideoComments(
  videoId: string,
  options?: {
    sort?: CommentSortMode;
    token?: string | null;
    page?: number;
    limit?: number;
  }
): Promise<CommentsResponse> {
  if (!videoId) {
    throw new ApiError("Video ID is required.", { status: 400 });
  }

  const params = new URLSearchParams();
  if (options?.sort) params.set("sort", options.sort);
  if (options?.page) params.set("page", String(options.page));
  if (options?.limit) params.set("limit", String(options.limit));
  const qs = params.toString();
  const cleanToken = sanitizeToken(options?.token);

  return requestJson<CommentsResponse>(
    `${API_BASE_URL}/comments/video/${videoId}${qs ? `?${qs}` : ""}`,
    {
      cache: "no-store",
      token: cleanToken,
      fallbackError: "Failed to fetch comments",
    }
  );
}

export async function addComment(
  videoId: string,
  text: string,
  token: string,
  parentCommentId?: string,
  captchaToken?: string
): Promise<SingleCommentResponse> {
  if (!videoId) {
    throw new ApiError("Video ID is required.", { status: 400 });
  }
  if (!text || !text.trim()) {
    throw new ApiError("Comment text cannot be empty.", { status: 400 });
  }
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required to post a comment.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<SingleCommentResponse>(`${API_BASE_URL}/comments/video/${videoId}`, {
    method: "POST",
    token: cleanToken,
    body: {
      text: text.trim(),
      parentCommentId: parentCommentId || null,
      ...(captchaToken ? { captchaToken } : {}),
    },
    fallbackError: "Failed to post comment",
  });
}

export async function updateComment(
  commentId: string,
  text: string,
  token: string,
  expectedVersion?: number
): Promise<SingleCommentResponse> {
  if (!commentId) {
    throw new ApiError("Comment ID is required.", { status: 400 });
  }
  if (!text || !text.trim()) {
    throw new ApiError("Comment text cannot be empty.", { status: 400 });
  }
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required to edit a comment.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<SingleCommentResponse>(`${API_BASE_URL}/comments/${commentId}`, {
    method: "PUT",
    token: cleanToken,
    body: {
      text: text.trim(),
      ...(expectedVersion !== undefined ? { expectedVersion } : {}),
    },
    fallbackError: "Failed to update comment",
  });
}

export async function deleteComment(
  commentId: string,
  token: string
): Promise<ActionResponse & { tombstoned?: boolean; comment?: CommentItem }> {
  if (!commentId) {
    throw new ApiError("Comment ID is required.", { status: 400 });
  }
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required to delete a comment.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<ActionResponse & { tombstoned?: boolean; comment?: CommentItem }>(
    `${API_BASE_URL}/comments/${commentId}`,
    {
      method: "DELETE",
      token: cleanToken,
      fallbackError: "Failed to delete comment",
    }
  );
}

export async function reactToComment(
  commentId: string,
  reaction: "like" | "dislike" | "none",
  token: string
): Promise<CommentReactionResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<CommentReactionResponse>(`${API_BASE_URL}/comments/${commentId}/react`, {
    method: "POST",
    token: cleanToken,
    body: { reaction },
    fallbackError: "Failed to update comment reaction",
  });
}

export async function translateComment(
  commentId: string,
  targetLang: string
): Promise<CommentTranslationResponse> {
  return requestJson<CommentTranslationResponse>(
    `${API_BASE_URL}/comments/${commentId}/translate`,
    {
      method: "POST",
      body: { targetLang },
      fallbackError: "Translation service unavailable",
    }
  );
}

export async function reportComment(
  commentId: string,
  reason: ReportReason,
  token: string,
  details?: string
): Promise<ActionResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<ActionResponse>(`${API_BASE_URL}/comments/${commentId}/report`, {
    method: "POST",
    token: cleanToken,
    body: { reason, details: details || "" },
    fallbackError: "Failed to submit report",
  });
}

/**
 * Fetch creator subscriber count and user's subscription status
 * @param channelId - Creator MongoDB User ObjectId
 * @param token - Optional JWT token
 * @returns Promise<SubscriptionStatusResponse>
 */
export async function getSubscriptionStatus(
  channelId: string,
  token?: string
): Promise<SubscriptionStatusResponse> {
  if (!channelId) {
    throw new ApiError("Channel ID is required.", { status: 400 });
  }

  return requestJson<SubscriptionStatusResponse>(`${API_BASE_URL}/subscriptions/${channelId}`, {
    cache: "no-store",
    token,
    fallbackError: "Failed to fetch subscription status",
  });
}

/**
 * Subscribe to a creator channel
 * @param channelId - Creator MongoDB User ObjectId
 * @param token - Bearer JWT token
 * @returns Promise<SubscriptionStatusResponse>
 */
export async function subscribeToChannel(
  channelId: string,
  token: string
): Promise<SubscriptionStatusResponse> {
  if (!channelId) {
    throw new ApiError("Channel ID is required.", { status: 400 });
  }
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required to subscribe.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<SubscriptionStatusResponse>(`${API_BASE_URL}/subscriptions/${channelId}`, {
    method: "POST",
    token: cleanToken,
    fallbackError: "Failed to subscribe",
  });
}

/**
 * Unsubscribe from a creator channel
 * @param channelId - Creator MongoDB User ObjectId
 * @param token - Bearer JWT token
 * @returns Promise<SubscriptionStatusResponse>
 */
export async function unsubscribeFromChannel(
  channelId: string,
  token: string
): Promise<SubscriptionStatusResponse> {
  if (!channelId) {
    throw new ApiError("Channel ID is required.", { status: 400 });
  }
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required to unsubscribe.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<SubscriptionStatusResponse>(`${API_BASE_URL}/subscriptions/${channelId}`, {
    method: "DELETE",
    token: cleanToken,
    fallbackError: "Failed to unsubscribe",
  });
}

/**
 * Fetch a creator's public channel profile by ID
 * @param channelId - Creator MongoDB User ObjectId
 * @returns Promise<ChannelProfileResponse>
 */
export async function getChannelProfile(
  channelId: string
): Promise<ChannelProfileResponse> {
  if (!channelId) {
    throw new ApiError("Channel ID is required.", { status: 400 });
  }

  return requestJson<ChannelProfileResponse>(`${API_BASE_URL}/auth/channel/${channelId}`, {
    cache: "no-store",
    fallbackError: "Failed to fetch channel profile",
  });
}

/**
 * Fetch all videos uploaded by a creator channel
 * @param channelId - Creator MongoDB User ObjectId
 * @returns Promise<VideosResponse>
 */
export async function getVideosByChannel(
  channelId: string
): Promise<VideosResponse> {
  if (!channelId) {
    throw new ApiError("Channel ID is required.", { status: 400 });
  }

  return requestJson<VideosResponse>(`${API_BASE_URL}/videos/user/${channelId}`, {
    cache: "no-store",
    fallbackError: "Failed to fetch channel videos",
  });
}

/**
 * Record or update a video in the authenticated user's watch history
 * @param videoId - MongoDB Video ObjectId
 * @param token - Bearer JWT token
 * @returns Promise<HistoryActionResponse>
 */
export async function addToHistory(
  videoId: string,
  token: string
): Promise<HistoryActionResponse> {
  if (!videoId) {
    throw new ApiError("Video ID is required.", { status: 400 });
  }
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<HistoryActionResponse>(`${API_BASE_URL}/history/${videoId}`, {
    method: "POST",
    token: cleanToken,
    fallbackError: "Failed to record watch history",
  });
}

/**
 * Fetch the authenticated user's watch history (newest first)
 * @param token - Bearer JWT token
 * @returns Promise<WatchHistoryResponse>
 */
export async function getWatchHistory(
  token: string
): Promise<WatchHistoryResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<WatchHistoryResponse>(`${API_BASE_URL}/history`, {
    cache: "no-store",
    token: cleanToken,
    fallbackError: "Failed to fetch watch history",
  });
}

/**
 * Remove an individual video from the authenticated user's watch history
 * @param videoId - MongoDB Video ObjectId or WatchHistory document ID
 * @param token - Bearer JWT token
 * @returns Promise<HistoryActionResponse>
 */
export async function removeFromHistory(
  videoId: string,
  token: string
): Promise<HistoryActionResponse> {
  if (!videoId) {
    throw new ApiError("Video ID is required.", { status: 400 });
  }
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<HistoryActionResponse>(`${API_BASE_URL}/history/${videoId}`, {
    method: "DELETE",
    token: cleanToken,
    fallbackError: "Failed to remove from watch history",
  });
}

/**
 * Clear the authenticated user's entire watch history
 * @param token - Bearer JWT token
 * @returns Promise<HistoryActionResponse>
 */
export async function clearWatchHistory(
  token: string
): Promise<HistoryActionResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<HistoryActionResponse>(`${API_BASE_URL}/history`, {
    method: "DELETE",
    token: cleanToken,
    fallbackError: "Failed to clear watch history",
  });
}

/**
 * Fetch all videos liked by the authenticated user
 * @param token - Bearer JWT token
 * @returns Promise<LikedVideosResponse>
 */
export async function getLikedVideos(
  token: string
): Promise<LikedVideosResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<LikedVideosResponse>(`${API_BASE_URL}/likes/my`, {
    cache: "no-store",
    token: cleanToken,
    fallbackError: "Failed to fetch liked videos",
  });
}

/**
 * Playlist Data Models & API Helpers
 */
export interface PlaylistItem {
  _id: string;
  name: string;
  description?: string;
  owner: VideoOwner;
  videos: Video[];
  videoCount?: number;
  isPrivate: boolean;
  isSystem: boolean;
  isDefaultWatchLater?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PlaylistsResponse {
  success: boolean;
  count: number;
  playlists: PlaylistItem[];
  message?: string;
}

export interface SinglePlaylistResponse {
  success: boolean;
  playlist: PlaylistItem;
  message?: string;
}

export interface PlaylistActionResponse {
  success: boolean;
  message: string;
  playlist?: {
    _id: string;
    name: string;
    videoCount: number;
  };
}

export interface CreatePlaylistInput {
  name: string;
  description?: string;
  isPrivate?: boolean;
  privacy?: "public" | "private";
}

/**
 * Fetch all playlists belonging to the authenticated user (including Watch Later)
 * @param token - Bearer JWT token
 * @returns Promise<PlaylistsResponse>
 */
export async function getUserPlaylists(
  token: string
): Promise<PlaylistsResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<PlaylistsResponse>(`${API_BASE_URL}/playlists`, {
    cache: "no-store",
    token: cleanToken,
    fallbackError: "Failed to fetch playlists",
  });
}

/**
 * Create a new custom playlist
 * @param payload - Playlist creation inputs (name, description, isPrivate)
 * @param token - Bearer JWT token
 * @returns Promise<SinglePlaylistResponse>
 */
export async function createPlaylist(
  payload: CreatePlaylistInput,
  token: string
): Promise<SinglePlaylistResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<SinglePlaylistResponse>(`${API_BASE_URL}/playlists`, {
    method: "POST",
    token: cleanToken,
    body: payload,
    fallbackError: "Failed to create playlist",
  });
}

/**
 * Fetch playlist details and populated videos by ID or alias 'watch-later'
 * @param id - MongoDB Playlist ObjectId or 'watch-later'
 * @param token - Bearer JWT token
 * @returns Promise<SinglePlaylistResponse>
 */
export async function getPlaylistById(
  id: string,
  token?: string | null
): Promise<SinglePlaylistResponse> {
  if (!id) {
    throw new ApiError("Playlist ID is required.", { status: 400 });
  }
  const cleanToken = sanitizeToken(token);
  if (id === "watch-later" && !cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<SinglePlaylistResponse>(`${API_BASE_URL}/playlists/${id}`, {
    cache: "no-store",
    token: cleanToken || undefined,
    fallbackError: "Failed to fetch playlist",
  });
}

/**
 * Add a video to a playlist (or 'watch-later')
 * @param playlistId - MongoDB Playlist ObjectId or 'watch-later'
 * @param videoId - MongoDB Video ObjectId
 * @param token - Bearer JWT token
 * @returns Promise<PlaylistActionResponse>
 */
export async function addVideoToPlaylist(
  playlistId: string,
  videoId: string,
  token: string
): Promise<PlaylistActionResponse> {
  if (!playlistId || !videoId) {
    throw new ApiError("Playlist ID and Video ID are required.", { status: 400 });
  }
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<PlaylistActionResponse>(
    `${API_BASE_URL}/playlists/${playlistId}/videos/${videoId}`,
    {
      method: "POST",
      token: cleanToken,
      fallbackError: "Failed to add video to playlist",
    }
  );
}

/**
 * Remove a video from a playlist (or 'watch-later')
 * @param playlistId - MongoDB Playlist ObjectId or 'watch-later'
 * @param videoId - MongoDB Video ObjectId
 * @param token - Bearer JWT token
 * @returns Promise<PlaylistActionResponse>
 */
export async function removeVideoFromPlaylist(
  playlistId: string,
  videoId: string,
  token: string
): Promise<PlaylistActionResponse> {
  if (!playlistId || !videoId) {
    throw new ApiError("Playlist ID and Video ID are required.", { status: 400 });
  }
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<PlaylistActionResponse>(
    `${API_BASE_URL}/playlists/${playlistId}/videos/${videoId}`,
    {
      method: "DELETE",
      token: cleanToken,
      fallbackError: "Failed to remove video from playlist",
    }
  );
}

/**
 * Delete a custom playlist
 * @param playlistId - MongoDB Playlist ObjectId
 * @param token - Bearer JWT token
 * @returns Promise<PlaylistActionResponse>
 */
export async function deletePlaylist(
  playlistId: string,
  token: string
): Promise<PlaylistActionResponse> {
  if (!playlistId) {
    throw new ApiError("Playlist ID is required.", { status: 400 });
  }
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<PlaylistActionResponse>(`${API_BASE_URL}/playlists/${playlistId}`, {
    method: "DELETE",
    token: cleanToken,
    fallbackError: "Failed to delete playlist",
  });
}

/**
 * Subscriptions Feed & Channels Hub Interfaces and Helpers
 */
export interface SubscribedChannelItem {
  _id: string;
  username: string;
  displayName?: string;
  avatar: string;
  channelDescription?: string;
  subscribersCount?: number;
  subscribedAt?: string;
}

export interface SubscribedChannelsResponse {
  success: boolean;
  count: number;
  channels: SubscribedChannelItem[];
  message?: string;
}

export interface SubscriptionsFeedResponse {
  success: boolean;
  count: number;
  totalCount?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
  hasMore?: boolean;
  videos: Video[];
  message?: string;
}

/**
 * Fetch all channels subscribed to by the authenticated user
 * @param token - Bearer JWT token
 * @returns Promise<SubscribedChannelsResponse>
 */
export async function getSubscribedChannels(
  token: string
): Promise<SubscribedChannelsResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<SubscribedChannelsResponse>(
    `${API_BASE_URL}/subscriptions/channels`,
    {
      cache: "no-store",
      token: cleanToken,
      fallbackError: "Failed to fetch subscribed channels",
    }
  );
}

/**
 * Fetch latest videos uploaded by channels the authenticated user subscribes to
 * @param token - Bearer JWT token
 * @param page - Optional page number
 * @param limit - Optional page size
 * @param channelId - Optional subscribed channel ID filter
 * @returns Promise<SubscriptionsFeedResponse>
 */
export async function getSubscriptionsFeed(
  token: string,
  page: number = 1,
  limit: number = 20,
  channelId?: string
): Promise<SubscriptionsFeedResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }

  const url = new URL(`${API_BASE_URL}/subscriptions/feed`);
  url.searchParams.set("page", String(page));
  url.searchParams.set("limit", String(limit));
  if (channelId && channelId !== "all") {
    url.searchParams.set("channelId", channelId);
  }

  return requestJson<SubscriptionsFeedResponse>(
    url.toString(),
    {
      cache: "no-store",
      token: cleanToken,
      fallbackError: "Failed to fetch subscriptions feed",
    }
  );
}

/**
 * User Profile & Channel Customization Interfaces & API Helper
 */
export interface UpdateProfileInput {
  avatar?: string;
  channelDescription?: string;
  username?: string;
  displayName?: string;
  location?: string;
  preferredLanguage?: string;
}

export interface UpdateProfileResponse {
  success: boolean;
  message: string;
  user: AuthUser;
}

/**
 * Update the authenticated user's profile and channel customization
 * @param data - Avatar, channelDescription, or username
 * @param token - Bearer JWT token
 * @returns Promise<UpdateProfileResponse>
 */
export async function updateUserProfile(
  data: UpdateProfileInput,
  token: string
): Promise<UpdateProfileResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<UpdateProfileResponse>(`${API_BASE_URL}/auth/profile`, {
    method: "PUT",
    token: cleanToken,
    body: data,
    fallbackError: "Failed to update profile",
  });
}

export interface PublicUserSearchItem {
  _id: string;
  username: string;
  displayName?: string;
  avatar: string;
  channelDescription?: string;
  subscribersCount?: number;
}

export interface UserSearchResponse {
  success: boolean;
  users: PublicUserSearchItem[];
  message?: string;
}

/**
 * Search public user profiles by @username or display name
 */
export async function searchUsers(query: string): Promise<UserSearchResponse> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { success: true, users: [] };
  }
  const params = new URLSearchParams({ q: trimmed });
  return requestJson<UserSearchResponse>(
    `${API_BASE_URL}/auth/users/search?${params.toString()}`,
    {
      fallbackError: "Failed to search users",
    }
  );
}

/**
 * Notifications Data Models & API Helpers
 */
export interface NotificationActor {
  _id: string;
  username: string;
  displayName?: string;
  avatar: string;
}

export interface NotificationVideo {
  _id: string;
  title: string;
  thumbnailUrl: string;
  duration?: number;
  videoType?: "normal" | "short";
}

export interface NotificationComment {
  _id: string;
  text: string;
}

export interface NotificationItem {
  _id: string;
  recipient: string;
  actor?: NotificationActor | null;
  type: "NEW_VIDEO" | "COMMENT_REPLY";
  message: string;
  video?: NotificationVideo | null;
  comment?: NotificationComment | null;
  isRead: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationsResponse {
  success: boolean;
  count: number;
  unreadCount: number;
  notifications: NotificationItem[];
  message?: string;
}

export interface UnreadCountResponse {
  success: boolean;
  unreadCount: number;
  message?: string;
}

export interface NotificationActionResponse {
  success: boolean;
  message: string;
  notification?: NotificationItem;
  unreadCount?: number;
}

/**
 * Fetch notifications for the authenticated user
 * @param token - Bearer JWT token
 * @param page - Optional page number
 * @param limit - Optional page size
 * @returns Promise<NotificationsResponse>
 */
export async function getNotifications(
  token: string,
  page: number = 1,
  limit: number = 40
): Promise<NotificationsResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<NotificationsResponse>(
    `${API_BASE_URL}/notifications?page=${page}&limit=${limit}`,
    {
      cache: "no-store",
      token: cleanToken,
      fallbackError: "Failed to fetch notifications",
    }
  );
}

/**
 * Fetch total unread notification count for authenticated user
 * @param token - Bearer JWT token
 * @returns Promise<UnreadCountResponse>
 */
export async function getUnreadNotificationCount(
  token: string
): Promise<UnreadCountResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<UnreadCountResponse>(
    `${API_BASE_URL}/notifications/unread-count`,
    {
      cache: "no-store",
      token: cleanToken,
      fallbackError: "Failed to fetch unread count",
    }
  );
}

/**
 * Mark a single notification as read
 * @param id - Notification ObjectId
 * @param token - Bearer JWT token
 * @returns Promise<NotificationActionResponse>
 */
export async function markNotificationAsRead(
  id: string,
  token: string
): Promise<NotificationActionResponse> {
  if (!id) {
    throw new ApiError("Notification ID is required.", { status: 400 });
  }
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<NotificationActionResponse>(
    `${API_BASE_URL}/notifications/${id}/read`,
    {
      method: "PATCH",
      token: cleanToken,
      fallbackError: "Failed to mark notification as read",
    }
  );
}

/**
 * Mark all notifications belonging to authenticated user as read
 * @param token - Bearer JWT token
 * @returns Promise<NotificationActionResponse>
 */
export async function markAllNotificationsAsRead(
  token: string
): Promise<NotificationActionResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<NotificationActionResponse>(
    `${API_BASE_URL}/notifications/read-all`,
    {
      method: "PATCH",
      token: cleanToken,
      fallbackError: "Failed to mark all notifications as read",
    }
  );
}

/**
 * Upload a new video with optional custom thumbnail to the backend and Cloudinary
 * @param formData - FormData with 'video' (or 'videoFile'), 'thumbnail' (or 'thumbnailFile'), 'title', 'description', 'category', 'tags'
 * @param token - Bearer JWT authentication token
 * @param onProgress - Optional callback for tracking upload progress (0 to 100%)
 * @returns Promise<SingleVideoResponse>
 */
/**
 * Shared multipart upload helper supporting XMLHttpRequest progress tracking & 401 handling
 */
async function uploadMediaWithProgress(
  endpoint: string,
  formData: FormData,
  token: string,
  onProgress?: (percent: number) => void
): Promise<SingleVideoResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required to upload a video.", {
      status: 401,
      isAuthError: true,
    });
  }

  // If running in browser and XMLHttpRequest is supported, use it for granular progress reporting
  if (typeof window !== "undefined" && typeof XMLHttpRequest !== "undefined") {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${API_BASE_URL}${endpoint}`);
      xhr.setRequestHeader("Authorization", `Bearer ${cleanToken}`);

      if (xhr.upload && onProgress) {
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const percentComplete = Math.round((event.loaded / event.total) * 100);
            onProgress(percentComplete);
          }
        };
      }

      xhr.onload = () => {
        let data: any;
        try {
          data = JSON.parse(xhr.responseText);
        } catch (e) {
          data = null;
        }

        if (xhr.status >= 200 && xhr.status < 300 && data?.success) {
          resolve(data);
        } else {
          const errorMsg =
            data?.message || `Video upload failed (Status: ${xhr.status})`;
          if (xhr.status === 401) {
            notifyInvalidAuth(errorMsg, data?.code);
            reject(
              new ApiError(errorMsg, {
                status: 401,
                code: data?.code,
                isAuthError: true,
              })
            );
            return;
          }
          reject(new ApiError(errorMsg, { status: xhr.status, code: data?.code }));
        }
      };

      xhr.onerror = () => {
        reject(
          new ApiError("Network error during video upload. Please check your connection.", {
            status: 0,
            isNetworkError: true,
          })
        );
      };

      xhr.ontimeout = () => {
        reject(
          new ApiError("Upload timed out. Please try again with a smaller file.", {
            status: 408,
          })
        );
      };

      xhr.send(formData);
    });
  }

  // Fallback to fetch API
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cleanToken}`,
    },
    body: formData,
  });

  const data: SingleVideoResponse = await response.json().catch(() => null as any);
  if (!response.ok) {
    const msg = data?.message || `Video upload failed (Status: ${response.status})`;
    if (response.status === 401) {
      notifyInvalidAuth(msg);
      throw new ApiError(msg, { status: 401, isAuthError: true });
    }
    throw new ApiError(msg, { status: response.status });
  }
  return data;
}

/**
 * Upload a new standard video with optional custom thumbnail to the backend and Cloudinary
 */
export async function uploadVideo(
  formData: FormData,
  token: string,
  onProgress?: (percent: number) => void
): Promise<SingleVideoResponse> {
  return uploadMediaWithProgress("/videos/upload", formData, token, onProgress);
}

/**
 * Upload a new vertical Short video with optional custom thumbnail to the backend and Cloudinary
 */
export async function uploadShort(
  formData: FormData,
  token: string,
  onProgress?: (percent: number) => void
): Promise<SingleVideoResponse> {
  return uploadMediaWithProgress("/videos/upload/shorts", formData, token, onProgress);
}

export interface ShortFeedItem extends Video {
  videoType: "short";
  likesCount: number;
  commentsCount: number;
  isLiked?: boolean;
}

export interface ShortsFeedResponse {
  success: boolean;
  count: number;
  totalCount: number;
  page: number;
  limit: number;
  totalPages: number;
  hasMore: boolean;
  shorts: ShortFeedItem[];
  message?: string;
}

/**
 * Fetch paginated vertical Shorts feed (newest first, strictly videoType: "short")
 */
export async function getShortsFeed(
  params: { page?: number; limit?: number } = {},
  token?: string | null
): Promise<ShortsFeedResponse> {
  const query = new URLSearchParams();
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();

  const cleanToken = sanitizeToken(token);
  const headers: Record<string, string> = {};
  if (cleanToken) {
    headers.Authorization = `Bearer ${cleanToken}`;
  }

  const res = await fetch(`${API_BASE_URL}/videos/shorts${qs ? `?${qs}` : ""}`, {
    cache: "no-store",
    headers,
  });

  const data = await res.json().catch(() => null as unknown as ShortsFeedResponse);
  if (!res.ok) {
    throw new ApiError(data?.message || `Failed to load Shorts feed (${res.status})`, {
      status: res.status,
    });
  }
  return data;
}

/**
 * Creator Studio Dashboard Data Models & API Helpers
 */
export interface StudioChannelProfile {
  _id: string;
  username: string;
  avatar: string;
  channelDescription?: string;
  createdAt?: string;
}

export interface StudioStats {
  totalVideos: number;
  totalViews: number;
  totalLikes: number;
  totalComments: number;
  subscribersCount: number;
}

export interface StudioRecentVideo {
  _id: string;
  title: string;
  thumbnailUrl: string;
  duration: number;
  views: number;
  category: string;
  videoType?: "normal" | "short";
  likesCount: number;
  commentsCount: number;
  createdAt: string;
}

export interface StudioLatestVideo extends StudioRecentVideo {
  channelViewsSharePercent: number;
}

export interface StudioActivityItem {
  id: string;
  type: "COMMENT" | "SUBSCRIBER";
  actor: {
    _id: string;
    username: string;
    avatar: string;
  };
  video: {
    _id: string;
    title: string;
    videoType?: "normal" | "short";
  } | null;
  text: string;
  createdAt: string;
}

export interface StudioDashboardResponse {
  success: boolean;
  channel: StudioChannelProfile;
  stats: StudioStats;
  latestVideo: StudioLatestVideo | null;
  recentVideos: StudioRecentVideo[];
  recentActivity: StudioActivityItem[];
  message?: string;
}

/**
 * Fetch authenticated creator's Studio dashboard overview
 * @param token - Bearer JWT token
 * @returns Promise<StudioDashboardResponse>
 */
export async function getStudioDashboard(
  token: string
): Promise<StudioDashboardResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required to access Creator Studio.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<StudioDashboardResponse>(`${API_BASE_URL}/studio/dashboard`, {
    cache: "no-store",
    token: cleanToken,
    fallbackError: "Failed to load Creator Studio dashboard",
  });
}

/**
 * Creator Studio Content Management Data Models & API Helpers
 */
export interface StudioContentVideo {
  _id: string;
  title: string;
  description: string;
  videoUrl: string;
  thumbnailUrl: string;
  duration: number;
  views: number;
  category: string;
  tags: string[];
  videoType?: "normal" | "short";
  visibility: "public";
  likesCount: number;
  commentsCount: number;
  createdAt: string;
  updatedAt?: string;
}

export interface StudioVideosQueryParams {
  search?: string;
  category?: string;
  visibility?: string;
  videoType?: "all" | "normal" | "short";
  sort?: "newest" | "oldest" | "views";
  page?: number;
  limit?: number;
}

export interface StudioVideosResponse {
  success: boolean;
  count: number;
  totalCount: number;
  page: number;
  limit: number;
  totalPages: number;
  hasMore: boolean;
  videos: StudioContentVideo[];
  message?: string;
}

export interface StudioUpdateVideoInput {
  title: string;
  description: string;
  category: string;
  tags: string | string[];
  thumbnailFile?: File | null;
}

export interface StudioUpdateVideoResponse {
  success: boolean;
  message: string;
  video: StudioContentVideo;
}

export interface StudioDeleteVideoResponse {
  success: boolean;
  message: string;
  deletedVideoId: string;
  cloudinaryCleanup?: {
    videoDeleted?: boolean;
    thumbnailDeleted?: boolean;
    skipped?: boolean;
  };
}

/**
 * Fetch authenticated creator's uploaded videos for Creator Studio Content Management
 */
export async function getStudioVideos(
  token: string,
  params: StudioVideosQueryParams = {}
): Promise<StudioVideosResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required to access Creator Studio.", {
      status: 401,
      isAuthError: true,
    });
  }

  const query = new URLSearchParams();
  if (params.search && params.search.trim()) {
    query.set("search", params.search.trim());
  }
  if (params.category && params.category !== "All") {
    query.set("category", params.category);
  }
  if (params.visibility && params.visibility !== "All") {
    query.set("visibility", params.visibility);
  }
  if (params.videoType && params.videoType !== "all") {
    query.set("videoType", params.videoType);
  }
  if (params.sort) {
    query.set("sort", params.sort);
  }
  if (params.page) {
    query.set("page", String(params.page));
  }
  if (params.limit) {
    query.set("limit", String(params.limit));
  }

  const qs = query.toString();
  const url = `${API_BASE_URL}/studio/videos${qs ? `?${qs}` : ""}`;

  return requestJson<StudioVideosResponse>(url, {
    cache: "no-store",
    token: cleanToken,
    fallbackError: "Failed to load Creator Studio videos",
  });
}

/**
 * Update creator-owned video metadata and optionally replace thumbnail image
 */
export async function updateStudioVideo(
  videoId: string,
  payload: StudioUpdateVideoInput,
  token: string
): Promise<StudioUpdateVideoResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required to update videos.", {
      status: 401,
      isAuthError: true,
    });
  }

  const normalizedTags = Array.isArray(payload.tags)
    ? payload.tags.join(",")
    : payload.tags;

  if (payload.thumbnailFile) {
    const formData = new FormData();
    formData.append("title", payload.title);
    formData.append("description", payload.description);
    formData.append("category", payload.category);
    formData.append("tags", normalizedTags);
    formData.append("thumbnail", payload.thumbnailFile);

    const response = await fetch(`${API_BASE_URL}/studio/videos/${videoId}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${cleanToken}`,
      },
      body: formData,
    });

    const data: StudioUpdateVideoResponse = await response
      .json()
      .catch(() => null as unknown as StudioUpdateVideoResponse);

    if (!response.ok) {
      const msg = data?.message || `Failed to update video (Status: ${response.status})`;
      if (response.status === 401) {
        notifyInvalidAuth(msg);
        throw new ApiError(msg, { status: 401, isAuthError: true });
      }
      throw new ApiError(msg, { status: response.status });
    }

    return data;
  }

  return requestJson<StudioUpdateVideoResponse>(
    `${API_BASE_URL}/studio/videos/${videoId}`,
    {
      method: "PUT",
      token: cleanToken,
      body: {
        title: payload.title,
        description: payload.description,
        category: payload.category,
        tags: normalizedTags,
      },
      fallbackError: "Failed to update video",
    }
  );
}

/**
 * Permanently delete creator-owned video and clean up related resources
 */
export async function deleteStudioVideo(
  videoId: string,
  token: string
): Promise<StudioDeleteVideoResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required to delete videos.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<StudioDeleteVideoResponse>(
    `${API_BASE_URL}/studio/videos/${videoId}`,
    {
      method: "DELETE",
      token: cleanToken,
      fallbackError: "Failed to delete video",
    }
  );
}

/**
 * Creator Studio Analytics Data Models & API Helpers
 */
export type StudioAnalyticsRange = "7d" | "28d" | "90d" | "all";

export interface StudioAnalyticsTimelinePoint {
  date: string;
  trackedViews: number;
  watchEvents: number;
  likes: number;
  comments: number;
}

export interface StudioAnalyticsVideoItem {
  _id: string;
  title: string;
  thumbnailUrl: string;
  duration: number;
  category: string;
  videoType?: "normal" | "short";
  createdAt: string;
  views: number;
  likesCount: number;
  commentsCount: number;
  rangeTrackedViews: number;
  rangeLikes: number;
  rangeComments: number;
}

export interface StudioSelectedVideoAnalytics {
  _id: string;
  title: string;
  thumbnailUrl: string;
  duration: number;
  category: string;
  videoType?: "normal" | "short";
  createdAt: string;
  lifetime: {
    views: number;
    likesCount: number;
    commentsCount: number;
    trackedViews: number;
  };
  rangeMetrics: {
    trackedViews: number;
    watchHistoryEvents: number;
    likes: number;
    comments: number;
  };
}

export interface StudioAnalyticsResponse {
  success: boolean;
  range: StudioAnalyticsRange;
  scope: "channel" | "video";
  channel: StudioChannelProfile;
  lifetime: {
    totalVideos: number;
    totalViews: number;
    totalLikes: number;
    totalComments: number;
    currentSubscribers: number;
    trackedViewsTotal: number;
  };
  rangeMetrics: {
    startDate: string | null;
    endDate: string;
    trackedViews: number;
    watchHistoryEvents: number;
    likes: number;
    comments: number;
    activeSubscribersJoined: number;
  };
  timeline: StudioAnalyticsTimelinePoint[];
  topVideos: StudioAnalyticsVideoItem[];
  recentVideos: StudioAnalyticsVideoItem[];
  videos: StudioAnalyticsVideoItem[];
  selectedVideo: StudioSelectedVideoAnalytics | null;
  dataNotes: {
    hasTrackedViews: boolean;
    trackedViewsTotalInScope: number;
    earliestTrackedViewAt: string | null;
    untrackedHistoricalViews: number;
    viewTrackingNote: string;
    watchHistoryNote: string;
    subscriberHistoryAvailable: boolean;
    subscriberHistoryNote: string;
  };
  message?: string;
}

/**
 * Fetch authenticated creator's analytics (channel-wide or scoped to one video)
 */
export async function getStudioAnalytics(
  token: string,
  params: { range?: StudioAnalyticsRange; videoId?: string | null } = {}
): Promise<StudioAnalyticsResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required to view Creator Studio analytics.", {
      status: 401,
      isAuthError: true,
    });
  }

  const query = new URLSearchParams();
  if (params.range) {
    query.set("range", params.range);
  }
  if (params.videoId) {
    query.set("videoId", params.videoId);
  }

  const qs = query.toString();
  const url = `${API_BASE_URL}/studio/analytics${qs ? `?${qs}` : ""}`;

  return requestJson<StudioAnalyticsResponse>(url, {
    cache: "no-store",
    token: cleanToken,
    fallbackError: "Failed to load Creator Studio analytics",
  });
}

/**
 * Creator Studio Comment Management Data Models & API Helpers
 */
export type StudioCommentTypeFilter = "all" | "top-level" | "replies";
export type StudioCommentDateRange = "all" | "7d" | "28d" | "90d";
export type StudioCommentSort = "newest" | "oldest";

export interface StudioCommentUser {
  _id: string | null;
  username: string;
  avatar: string;
}

export interface StudioCommentVideoOption {
  _id: string;
  title: string;
  thumbnailUrl: string;
  commentCount: number;
}

export interface StudioCommentItem {
  _id: string;
  text: string;
  createdAt: string;
  updatedAt?: string;
  isReply: boolean;
  isCreatorComment: boolean;
  repliesCount: number;
  user: StudioCommentUser;
  video: {
    _id: string;
    title: string;
    thumbnailUrl: string;
    videoType?: "normal" | "short";
  } | null;
  parentComment: {
    _id: string;
    text: string;
    createdAt: string;
    user: StudioCommentUser | null;
  } | null;
}

export interface StudioCommentsQueryParams {
  search?: string;
  videoId?: string;
  type?: StudioCommentTypeFilter;
  range?: StudioCommentDateRange;
  sort?: StudioCommentSort;
  page?: number;
  limit?: number;
}

export interface StudioCommentsResponse {
  success: boolean;
  count: number;
  totalCount: number;
  page: number;
  limit: number;
  totalPages: number;
  hasMore: boolean;
  channel: StudioChannelProfile;
  videos: StudioCommentVideoOption[];
  comments: StudioCommentItem[];
  message?: string;
}

export interface StudioReplyCommentResponse {
  success: boolean;
  message: string;
  reply: StudioCommentItem;
}

export interface StudioDeleteCommentResponse {
  success: boolean;
  message: string;
  deletedCommentId: string;
  deletedRepliesCount: number;
  totalRemovedCount: number;
}

/**
 * Fetch comments across authenticated creator's uploaded videos with filters and pagination
 */
export async function getStudioComments(
  token: string,
  params: StudioCommentsQueryParams = {}
): Promise<StudioCommentsResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required to manage Studio comments.", {
      status: 401,
      isAuthError: true,
    });
  }

  const query = new URLSearchParams();
  if (params.search && params.search.trim()) {
    query.set("search", params.search.trim());
  }
  if (params.videoId) {
    query.set("videoId", params.videoId);
  }
  if (params.type && params.type !== "all") {
    query.set("type", params.type);
  }
  if (params.range && params.range !== "all") {
    query.set("range", params.range);
  }
  if (params.sort) {
    query.set("sort", params.sort);
  }
  if (params.page) {
    query.set("page", String(params.page));
  }
  if (params.limit) {
    query.set("limit", String(params.limit));
  }

  const qs = query.toString();
  const url = `${API_BASE_URL}/studio/comments${qs ? `?${qs}` : ""}`;

  return requestJson<StudioCommentsResponse>(url, {
    cache: "no-store",
    token: cleanToken,
    fallbackError: "Failed to load Creator Studio comments",
  });
}

/**
 * Post a creator reply to a comment on one of the authenticated creator's videos
 */
export async function replyToStudioComment(
  commentId: string,
  text: string,
  token: string
): Promise<StudioReplyCommentResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required to reply to comments.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<StudioReplyCommentResponse>(
    `${API_BASE_URL}/studio/comments/${commentId}/reply`,
    {
      method: "POST",
      token: cleanToken,
      body: { text },
      fallbackError: "Failed to post reply",
    }
  );
}

/**
 * Delete a comment (and its replies if parent) on a creator-owned video
 */
export async function deleteStudioComment(
  commentId: string,
  token: string
): Promise<StudioDeleteCommentResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required to delete comments.", {
      status: 401,
      isAuthError: true,
    });
  }

  return requestJson<StudioDeleteCommentResponse>(
    `${API_BASE_URL}/studio/comments/${commentId}`,
    {
      method: "DELETE",
      token: cleanToken,
      fallbackError: "Failed to delete comment",
    }
  );
}

/**
 * Direct Messaging (Phase 11.3) Interfaces & API Helpers
 */
export interface DMUser {
  _id: string;
  username: string;
  displayName?: string;
  avatar: string;
}

export interface ConversationLastMessage {
  messageId?: string | null;
  text: string;
  sender?: string | null;
  createdAt?: string | null;
}

export interface ConversationItem {
  _id: string;
  otherParticipant: DMUser;
  lastMessage: ConversationLastMessage | null;
  lastMessageAt: string;
  unreadCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DirectMessageItem {
  _id: string;
  conversation: string;
  sender: DMUser | string;
  recipient: string;
  text: string;
  clientMessageId?: string | null;
  status: "sent" | "delivered" | "seen";
  deliveredAt?: string | null;
  seenAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationsResponse {
  success: boolean;
  conversations: ConversationItem[];
  message?: string;
}

export interface SingleConversationResponse {
  success: boolean;
  conversation: ConversationItem;
  message?: string;
}

export interface MessagesResponse {
  success: boolean;
  messages: DirectMessageItem[];
  pagination: {
    page: number;
    limit: number;
    totalCount: number;
    totalPages: number;
    hasMore: boolean;
  };
  message?: string;
}

export interface SendMessageResponse {
  success: boolean;
  deduplicated?: boolean;
  message: DirectMessageItem;
}

export interface MarkReadResponse {
  success: boolean;
  markedCount: number;
  message?: string;
}

export interface UnreadDMCountResponse {
  success: boolean;
  unreadCount: number;
  message?: string;
}

export async function getConversations(
  token: string,
  q?: string
): Promise<ConversationsResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }
  const params = new URLSearchParams();
  if (q && q.trim()) params.set("q", q.trim());
  const qs = params.toString();
  return requestJson<ConversationsResponse>(
    `${API_BASE_URL}/messages/conversations${qs ? `?${qs}` : ""}`,
    {
      token: cleanToken,
      fallbackError: "Failed to load conversations",
    }
  );
}

export async function getOrCreateConversation(
  payload: { recipientId?: string; username?: string },
  token: string
): Promise<SingleConversationResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }
  return requestJson<SingleConversationResponse>(
    `${API_BASE_URL}/messages/conversations`,
    {
      method: "POST",
      token: cleanToken,
      body: payload,
      fallbackError: "Failed to start conversation",
    }
  );
}

export async function getConversationMessages(
  conversationId: string,
  token: string,
  page = 1,
  limit = 30
): Promise<MessagesResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  return requestJson<MessagesResponse>(
    `${API_BASE_URL}/messages/conversations/${conversationId}/messages?${params.toString()}`,
    {
      token: cleanToken,
      fallbackError: "Failed to load messages",
    }
  );
}

export async function sendDirectMessage(
  conversationId: string,
  text: string,
  token: string,
  clientMessageId?: string
): Promise<SendMessageResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }
  return requestJson<SendMessageResponse>(
    `${API_BASE_URL}/messages/conversations/${conversationId}/messages`,
    {
      method: "POST",
      token: cleanToken,
      body: { text, clientMessageId },
      fallbackError: "Failed to send message",
    }
  );
}

export async function markConversationRead(
  conversationId: string,
  token: string
): Promise<MarkReadResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication token is required.", {
      status: 401,
      isAuthError: true,
    });
  }
  return requestJson<MarkReadResponse>(
    `${API_BASE_URL}/messages/conversations/${conversationId}/read`,
    {
      method: "PATCH",
      token: cleanToken,
      fallbackError: "Failed to mark messages as read",
    }
  );
}

export async function getUnreadDMCount(
  token: string
): Promise<UnreadDMCountResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    return { success: true, unreadCount: 0 };
  }
  return requestJson<UnreadDMCountResponse>(
    `${API_BASE_URL}/messages/unread-count`,
    {
      token: cleanToken,
      fallbackError: "Failed to fetch unread message count",
    }
  );
}













// ==================== ADMINISTRATOR MODERATION APIs ====================

export type ModerationActionType =
  | "RESOLVE_REPORT"
  | "DISMISS_REPORT"
  | "HIDE_COMMENT"
  | "RESTORE_COMMENT"
  | "REMOVE_COMMENT";

export interface ModerationReportItem {
  _id: string;
  reason: ReportReason;
  details: string;
  status: "pending" | "resolved" | "dismissed";
  resolutionNote?: string;
  reviewedAt?: string | null;
  createdAt: string;
  comment: {
    _id: string;
    text: string;
    moderationStatus: string;
    reportCount: number;
    isDeleted?: boolean;
    isEdited?: boolean;
    createdAt: string;
    user?: CommentUser | null;
  } | null;
  video: {
    _id: string;
    title: string;
    thumbnailUrl?: string;
  } | null;
  reporter: CommentUser | null;
  reviewedBy?: CommentUser | null;
}

export interface ModerationReportsResponse {
  success: boolean;
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
  reports: ModerationReportItem[];
  message?: string;
}

export interface ModerationAuditLogItem {
  _id: string;
  action: ModerationActionType;
  previousStatus: string;
  newStatus: string;
  note: string;
  createdAt: string;
  admin: CommentUser | null;
  targetComment: {
    _id: string;
    text: string;
    moderationStatus: string;
    isDeleted?: boolean;
  } | null;
  targetVideo: {
    _id: string;
    title: string;
  } | null;
}

export interface ModerationAuditLogsResponse {
  success: boolean;
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
  logs: ModerationAuditLogItem[];
  message?: string;
}

export async function getModerationReports(
  token: string,
  status: "pending" | "resolved" | "dismissed" | "all" = "pending",
  page = 1
): Promise<ModerationReportsResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication required.", { status: 401, isAuthError: true });
  }
  return requestJson<ModerationReportsResponse>(
    `${API_BASE_URL}/moderation/reports?status=${encodeURIComponent(status)}&page=${page}`,
    {
      cache: "no-store",
      token: cleanToken,
      fallbackError: "Failed to load moderation reports",
    }
  );
}

export async function submitModerationDecision(
  reportId: string,
  action: ModerationActionType,
  note: string,
  token: string
): Promise<ActionResponse & { commentStatus?: string }> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication required.", { status: 401, isAuthError: true });
  }
  return requestJson<ActionResponse & { commentStatus?: string }>(
    `${API_BASE_URL}/moderation/reports/${reportId}/decision`,
    {
      method: "POST",
      token: cleanToken,
      body: { action, note },
      fallbackError: "Failed to record moderation decision",
    }
  );
}

export async function getModerationAuditLogs(
  token: string,
  page = 1
): Promise<ModerationAuditLogsResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication required.", { status: 401, isAuthError: true });
  }
  return requestJson<ModerationAuditLogsResponse>(
    `${API_BASE_URL}/moderation/audit-logs?page=${page}`,
    {
      cache: "no-store",
      token: cleanToken,
      fallbackError: "Failed to load moderation audit logs",
    }
  );
}

// ============================================================================
// Task 2: Subscription-Based Video Download Management
// ============================================================================

export type SubscriptionPlanType = "free" | "bronze" | "silver" | "gold";
export type DownloadStatusType =
  | "reserved"
  | "streaming"
  | "completed"
  | "failed"
  | "cancelled"
  | "duplicate_reuse";

export interface DownloadQuotaSummary {
  effectivePlan: SubscriptionPlanType;
  configuredPlan: SubscriptionPlanType;
  subscriptionStatus: string;
  subscriptionExpiresAt: string | null;
  expiredPaidSubscription: boolean;
  priceInr: number;
  dailyLimit: number | null;
  monthlyLimit: number | null;
  isUnlimited: boolean;
  planLabel: string;
  dayKey: string;
  monthKey: string;
  dailyUsed: number;
  monthlyUsed: number;
  dailyRemaining: number | null;
  monthlyRemaining: number | null;
  dailyResetsAt: string;
  monthlyResetsAt: string;
}

export interface PlanCatalogItem {
  plan: SubscriptionPlanType;
  label: string;
  priceInr: number;
  dailyLimit: number | null;
  monthlyLimit: number | null;
  isUnlimited: boolean;
}

export interface DownloadPlansResponse {
  success: boolean;
  paymentIntegrationAvailable: boolean;
  plans: PlanCatalogItem[];
  currentQuota: DownloadQuotaSummary | null;
}

export interface DownloadRecordItem {
  _id: string;
  downloadId: string;
  video?: {
    _id: string;
    title: string;
    thumbnailUrl?: string;
    duration?: number;
    videoType?: "normal" | "short";
  } | null;
  user?: {
    _id: string;
    username: string;
    displayName?: string;
    email?: string;
    subscriptionPlan?: SubscriptionPlanType;
  };
  planUsed: SubscriptionPlanType;
  status: DownloadStatusType;
  fileSizeBytes: number;
  bytesTransferred: number;
  ipAddress?: string;
  deviceType?: string;
  browser?: string;
  os?: string;
  quotaConsumed: boolean;
  reservedAt: string;
  completedAt?: string | null;
  failedAt?: string | null;
  failureReason?: string;
  retryCount: number;
  suspiciousFlags?: string[];
  createdAt: string;
}

export interface DownloadQuotaResponse {
  success: boolean;
  quota: DownloadQuotaSummary;
  enforceRegisteredDevices: boolean;
  registeredDevicesCount: number;
}

export interface DownloadHistoryResponse {
  success: boolean;
  downloads: DownloadRecordItem[];
  totalCount: number;
  page: number;
  totalPages: number;
  quota: DownloadQuotaSummary;
}

export interface DownloadRequestResponse {
  success: boolean;
  downloadId: string;
  status?: DownloadStatusType;
  fileSizeBytes: number;
  streamUrl: string;
  duplicateWithin24h?: boolean;
  idempotentReuse?: boolean;
  quotaConsumed?: boolean;
  retryCount?: number;
  quota: DownloadQuotaSummary;
}

export interface AdminDownloadAuditResponse {
  success: boolean;
  records: DownloadRecordItem[];
  totalCount: number;
  page: number;
  totalPages: number;
  summary: {
    suspiciousCount: number;
    failedCount: number;
    completedCount: number;
  };
}

export function resolveBackendStreamUrl(streamPath: string): string {
  const origin = API_BASE_URL.replace(/\/api\/?$/, "");
  return streamPath.startsWith("http") ? streamPath : `${origin}${streamPath}`;
}

export async function getDownloadPlans(
  token?: string | null
): Promise<DownloadPlansResponse> {
  return requestJson<DownloadPlansResponse>(`${API_BASE_URL}/downloads/plans`, {
    cache: "no-store",
    token: sanitizeToken(token),
    fallbackError: "Failed to load subscription plans",
  });
}

export async function updateDeviceSettings(
  data: {
    enforceRegisteredDevices?: boolean;
    registerCurrentDevice?: boolean;
    removeDeviceId?: string;
  },
  token: string
): Promise<{
  success: boolean;
  enforceRegisteredDevices: boolean;
  registeredDevices: { deviceId: string; label: string; registeredAt: string }[];
}> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication required.", { status: 401, isAuthError: true });
  }
  return requestJson(`${API_BASE_URL}/downloads/devices`, {
    method: "PATCH",
    token: cleanToken,
    body: data,
    fallbackError: "Failed to update device settings",
  });
}

export async function getDownloadQuota(token: string): Promise<DownloadQuotaResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication required.", { status: 401, isAuthError: true });
  }
  return requestJson<DownloadQuotaResponse>(`${API_BASE_URL}/downloads/quota`, {
    cache: "no-store",
    token: cleanToken,
    fallbackError: "Failed to fetch download quota",
  });
}

export async function getDownloadHistory(
  token: string,
  page = 1
): Promise<DownloadHistoryResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication required.", { status: 401, isAuthError: true });
  }
  return requestJson<DownloadHistoryResponse>(
    `${API_BASE_URL}/downloads/history?page=${page}`,
    {
      cache: "no-store",
      token: cleanToken,
      fallbackError: "Failed to fetch download history",
    }
  );
}

export async function requestVideoDownload(
  videoId: string,
  token: string,
  idempotencyKey?: string
): Promise<DownloadRequestResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Please sign in to download videos.", { status: 401, isAuthError: true });
  }
  return requestJson<DownloadRequestResponse>(
    `${API_BASE_URL}/downloads/request/${videoId}`,
    {
      method: "POST",
      token: cleanToken,
      body: idempotencyKey ? { idempotencyKey } : {},
      fallbackError: "Unable to start video download",
    }
  );
}

export async function retryVideoDownload(
  downloadId: string,
  token: string
): Promise<DownloadRequestResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication required.", { status: 401, isAuthError: true });
  }
  return requestJson<DownloadRequestResponse>(
    `${API_BASE_URL}/downloads/${downloadId}/retry`,
    {
      method: "POST",
      token: cleanToken,
      fallbackError: "Unable to retry video download",
    }
  );
}

export async function getAdminDownloadAudit(
  token: string,
  page = 1,
  suspiciousOnly = false
): Promise<AdminDownloadAuditResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication required.", { status: 401, isAuthError: true });
  }
  const qs = new URLSearchParams({ page: String(page) });
  if (suspiciousOnly) qs.set("suspiciousOnly", "true");
  return requestJson<AdminDownloadAuditResponse>(
    `${API_BASE_URL}/downloads/admin/audit?${qs.toString()}`,
    {
      cache: "no-store",
      token: cleanToken,
      fallbackError: "Failed to load admin download audit",
    }
  );
}

// ---------------------------------------------------------------------------
// Task 3: Advanced Membership & Razorpay Test Payment System
// ---------------------------------------------------------------------------

export type MembershipPlanKey = "free" | "bronze" | "silver" | "gold";
export type BillingDurationKey = "monthly" | "quarterly" | "yearly";

export interface MembershipPlanEntitlements {
  videoAccess: string;
  maxStreamingQuality: string;
  dailyWatchMinutesLimit: number | null;
  dailyDownloadLimit: number | null;
  isDownloadUnlimited: boolean;
  isWatchUnlimited: boolean;
  premiumVideosAccess: boolean;
  premiumCoursesAccess: boolean;
  adFree: boolean;
  adsShown: boolean;
  priorityAccess: boolean;
  exclusiveGoldContent: boolean;
}

export interface MembershipCatalogItem {
  plan: MembershipPlanKey;
  label: string;
  rank: number;
  recommended: boolean;
  pricesInr: Record<BillingDurationKey, number | null>;
  entitlements: MembershipPlanEntitlements;
}

export interface MembershipPlansCatalogResponse {
  plans: MembershipCatalogItem[];
  durations: { key: BillingDurationKey; label: string; days: number }[];
  gateway: {
    provider: "razorpay";
    mode: "test";
    configured: boolean;
    keyId: string | null;
  };
  currentMembership: {
    plan: MembershipPlanKey;
    status: string;
    expiresAt: string | null;
  } | null;
}

export interface MembershipBillingItem {
  id: string;
  orderId: string;
  paymentId: string | null;
  plan: MembershipPlanKey;
  billingDuration: BillingDurationKey;
  amountInr: number;
  currency: string;
  status: "created" | "paid" | "failed" | "cancelled";
  invoiceNumber: string | null;
  invoiceUrl: string | null;
  failureReason: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface MembershipDashboardResponse {
  membership: {
    plan: MembershipPlanKey;
    configuredPlan: MembershipPlanKey;
    label: string;
    status: string;
    startDate: string | null;
    expiryDate: string | null;
    renewalDate: string | null;
    remainingDays: number;
    billingDuration: BillingDurationKey;
    pendingDowngradePlan: MembershipPlanKey | null;
    pendingDowngradeEffectiveAt: string | null;
    cancelledAt: string | null;
  };
  entitlements: MembershipPlanEntitlements;
  usage: {
    dayKey: string;
    nextResetAt: string;
    downloadsUsedToday: number;
    dailyDownloadLimit: number | null;
    downloadsRemainingToday: number | null;
    isDownloadUnlimited: boolean;
    watchSecondsToday: number;
    watchMinutesUsedToday: number;
    dailyWatchMinutesLimit: number | null;
    watchMinutesRemainingToday: number | null;
    isWatchUnlimited: boolean;
  };
  billingHistory: MembershipBillingItem[];
  diagnostics: {
    gatewayConfigured: boolean;
    gatewayMode: "test";
    emailConfigured: boolean;
  };
}

export interface CreateRazorpayOrderResponse {
  reused: boolean;
  orderId: string;
  amountPaise: number;
  amountInr: number;
  currency: string;
  keyId: string;
  plan: MembershipPlanKey;
  billingDuration: BillingDurationKey;
  isRenewal: boolean;
  isUpgrade: boolean;
  prefill: {
    name: string;
    email: string;
  };
}

export interface VerifyRazorpayPaymentResponse {
  verified: boolean;
  alreadyVerified: boolean;
  plan: MembershipPlanKey;
  status: string;
  expiresAt: string | null;
  invoiceNumber: string | null;
  invoiceUrl: string | null;
}

export async function getMembershipPlans(
  token?: string | null
): Promise<MembershipPlansCatalogResponse> {
  return requestJson<MembershipPlansCatalogResponse>(`${API_BASE_URL}/membership/plans`, {
    cache: "no-store",
    token,
    fallbackError: "Failed to load membership plans",
  });
}

export async function getMembershipDashboard(
  token: string
): Promise<MembershipDashboardResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication required.", { status: 401, isAuthError: true });
  }
  return requestJson<MembershipDashboardResponse>(`${API_BASE_URL}/membership/dashboard`, {
    cache: "no-store",
    token: cleanToken,
    fallbackError: "Failed to load membership dashboard",
  });
}

export async function createMembershipOrder(
  token: string,
  payload: { plan: "bronze" | "silver" | "gold"; billingDuration: BillingDurationKey; idempotencyKey?: string }
): Promise<CreateRazorpayOrderResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Please sign in to upgrade your plan.", { status: 401, isAuthError: true });
  }
  return requestJson<CreateRazorpayOrderResponse>(`${API_BASE_URL}/membership/orders`, {
    method: "POST",
    token: cleanToken,
    body: payload,
    fallbackError: "Unable to initiate Razorpay Test checkout",
  });
}

export async function verifyMembershipPayment(
  token: string,
  payload: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }
): Promise<VerifyRazorpayPaymentResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication required.", { status: 401, isAuthError: true });
  }
  return requestJson<VerifyRazorpayPaymentResponse>(`${API_BASE_URL}/membership/verify`, {
    method: "POST",
    token: cleanToken,
    body: payload,
    fallbackError: "Failed to verify Razorpay payment",
  });
}

export async function recordMembershipPaymentStatus(
  token: string,
  payload: { razorpay_order_id: string; status: "failed" | "cancelled"; reason?: string }
): Promise<{ updated: boolean; orderId: string; status: string }> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication required.", { status: 401, isAuthError: true });
  }
  return requestJson(`${API_BASE_URL}/membership/payment-status`, {
    method: "POST",
    token: cleanToken,
    body: payload,
    fallbackError: "Failed to record payment status",
  });
}

export async function scheduleMembershipDowngrade(
  token: string,
  targetPlan: "free" | "bronze" | "silver"
): Promise<{
  scheduled: boolean;
  currentPlan: MembershipPlanKey;
  pendingDowngradePlan: MembershipPlanKey;
  effectiveAt: string | null;
}> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication required.", { status: 401, isAuthError: true });
  }
  return requestJson(`${API_BASE_URL}/membership/downgrade`, {
    method: "POST",
    token: cleanToken,
    body: { targetPlan },
    fallbackError: "Failed to schedule downgrade",
  });
}

export async function cancelMembershipSubscription(
  token: string,
  reason?: string
): Promise<{
  cancelled: boolean;
  plan: MembershipPlanKey;
  status: string;
  validUntil: string | null;
}> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication required.", { status: 401, isAuthError: true });
  }
  return requestJson(`${API_BASE_URL}/membership/cancel`, {
    method: "POST",
    token: cleanToken,
    body: { reason: reason || "" },
    fallbackError: "Failed to cancel membership",
  });
}

export async function downloadMembershipInvoiceHtml(
  token: string,
  invoiceNumber: string
): Promise<string> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication required.", { status: 401, isAuthError: true });
  }
  const res = await fetch(
    `${API_BASE_URL}/membership/invoices/${encodeURIComponent(invoiceNumber)}/download`,
    {
      headers: { Authorization: `Bearer ${cleanToken}` },
      cache: "no-store",
    }
  );
  if (!res.ok) {
    throw new ApiError("Unable to download invoice.", { status: res.status });
  }
  return res.text();
}

export async function sendWatchHeartbeat(
  videoId: string,
  deltaSeconds: number,
  token?: string | null
): Promise<{
  success: boolean;
  tracked: boolean;
  currentPlan: MembershipPlanKey;
  dailyWatchMinutesLimit: number | null;
  watchedSeconds: number;
  remainingSeconds: number | null;
  limitReached: boolean;
}> {
  return requestJson(`${API_BASE_URL}/videos/${videoId}/watch-heartbeat`, {
    method: "POST",
    token,
    body: { deltaSeconds },
    fallbackError: "Failed to record watch heartbeat",
  });
}

export interface AdminMembershipOverviewResponse {
  summary: {
    planDistribution: { _id: { plan: string; status: string }; count: number }[];
    totalPaidRevenueInr: number;
    totalPaidTransactions: number;
    gatewayMode: "test";
    gatewayConfigured: boolean;
    emailConfigured: boolean;
  };
  payments: Array<
    MembershipBillingItem & {
      user: { _id: string; username: string; displayName?: string; email: string } | null;
      verifiedVia: string | null;
    }
  >;
  subscriptions: Array<{
    _id: string;
    user: {
      _id: string;
      username: string;
      displayName?: string;
      email: string;
      subscriptionPlan: string;
      subscriptionStatus: string;
    } | null;
    plan: MembershipPlanKey;
    billingDuration: BillingDurationKey;
    status: string;
    startDate: string | null;
    expiryDate: string | null;
    pendingDowngradePlan: MembershipPlanKey | null;
  }>;
}

export async function getAdminMembershipOverview(
  token: string,
  filters?: { status?: string; plan?: string }
): Promise<AdminMembershipOverviewResponse> {
  const cleanToken = sanitizeToken(token);
  if (!cleanToken) {
    throw new ApiError("Authentication required.", { status: 401, isAuthError: true });
  }
  const qs = new URLSearchParams();
  if (filters?.status) qs.set("status", filters.status);
  if (filters?.plan) qs.set("plan", filters.plan);
  const queryStr = qs.toString() ? `?${qs.toString()}` : "";
  return requestJson<AdminMembershipOverviewResponse>(
    `${API_BASE_URL}/membership/admin/overview${queryStr}`,
    {
      cache: "no-store",
      token: cleanToken,
      fallbackError: "Failed to load admin subscription overview",
    }
  );
}
