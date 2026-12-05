"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  AuthUser,
  LoginCredentials,
  RegisterCredentials,
  ApiError,
  AUTH_INVALID_EVENT,
  clearStoredAuthTokens,
  getValidStoredToken,
  loginUser,
  registerUser,
  googleAuthUser,
  getCurrentUser,
} from "@/lib/api";

interface AuthContextType {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  loading: boolean;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  login: (credentials: LoginCredentials) => Promise<void>;
  register: (credentials: RegisterCredentials) => Promise<void>;
  loginWithGoogle: (credential: string) => Promise<void>;
  logout: () => void;
  updateUser: (updatedUser: AuthUser) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  // Listen for centralized 401 invalid/expired token notifications from any API request
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleInvalidAuth = (event: Event) => {
      const customEvent = event as CustomEvent<{ message?: string; code?: string }>;
      clearStoredAuthTokens();
      setToken(null);
      setUser(null);
      setSessionNotice(
        customEvent.detail?.message ||
          "Your session has expired. Please log in again."
      );
    };

    window.addEventListener(AUTH_INVALID_EVENT, handleInvalidAuth);
    return () => {
      window.removeEventListener(AUTH_INVALID_EVENT, handleInvalidAuth);
    };
  }, []);

  // Restore authenticated session on initial mount / page refresh
  useEffect(() => {
    let isMounted = true;

    const restoreSession = async () => {
      try {
        if (typeof window === "undefined") return;

        const storedToken = getValidStoredToken();

        if (!storedToken) {
          // Clean up any malformed placeholders (e.g. "null" / "undefined")
          clearStoredAuthTokens();
          if (isMounted) setLoading(false);
          return;
        }

        // Validate the JWT token against GET /api/auth/me
        const res = await getCurrentUser(storedToken);

        if (isMounted) {
          if (res.success && res.user) {
            setUser(res.user);
            setToken(storedToken);
            setSessionNotice(null);
            // Ensure canonical "token" key is synchronized in localStorage
            localStorage.setItem("token", storedToken);
          } else {
            clearStoredAuthTokens();
            setUser(null);
            setToken(null);
          }
        }
      } catch (err) {
        if (!isMounted) return;

        // Clear stored session ONLY when backend explicitly rejects the token (HTTP 401).
        // Preserve the stored token on ordinary network errors or HTTP 500/503 outages.
        if (err instanceof ApiError && err.status === 401) {
          clearStoredAuthTokens();
          setUser(null);
          setToken(null);
          setSessionNotice(
            err.message || "Your session has expired. Please log in again."
          );
        } else {
          // Transient backend/network issue: keep stored token intact for next reload
          setUser(null);
          setToken(null);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    restoreSession();

    return () => {
      isMounted = false;
    };
  }, []);

  const login = async (credentials: LoginCredentials): Promise<void> => {
    const data = await loginUser(credentials);
    if (data.token && data.user) {
      localStorage.setItem("token", data.token);
      setToken(data.token);
      setUser(data.user);
      setSessionNotice(null);
    } else {
      throw new Error("Invalid response received from authentication server.");
    }
  };

  const register = async (credentials: RegisterCredentials): Promise<void> => {
    const data = await registerUser(credentials);
    if (data.token && data.user) {
      localStorage.setItem("token", data.token);
      setToken(data.token);
      setUser(data.user);
      setSessionNotice(null);
    } else {
      throw new Error("Invalid response received from registration server.");
    }
  };

  const loginWithGoogle = async (credential: string): Promise<void> => {
    const data = await googleAuthUser(credential);
    if (data.token && data.user) {
      localStorage.setItem("token", data.token);
      setToken(data.token);
      setUser(data.user);
      setSessionNotice(null);
    } else {
      throw new Error("Invalid response received from Google authentication server.");
    }
  };

  const logout = (): void => {
    clearStoredAuthTokens();
    setToken(null);
    setUser(null);
    setSessionNotice(null);
  };

  const updateUser = (updatedUser: AuthUser): void => {
    setUser((prev) => (prev ? { ...prev, ...updatedUser } : updatedUser));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!user && !!token,
        loading,
        sessionNotice,
        clearSessionNotice,
        login,
        register,
        loginWithGoogle,
        logout,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

