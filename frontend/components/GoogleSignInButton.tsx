"use client";

import React, { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (options: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
            ux_mode?: "popup" | "redirect";
            context?: "signin" | "signup" | "use";
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              type?: "standard" | "icon";
              theme?: "outline" | "filled_blue" | "filled_black";
              size?: "large" | "medium" | "small";
              text?: "signin_with" | "signup_with" | "continue_with" | "signin";
              width?: number;
            }
          ) => void;
          prompt: () => void;
        };
      };
    };
  }
}

interface GoogleSignInButtonProps {
  mode?: "signin" | "signup";
  onSuccess: () => void;
  onError: (message: string) => void;
  disabled?: boolean;
}

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";

export default function GoogleSignInButton({
  mode = "signin",
  onSuccess,
  onError,
  disabled = false,
}: GoogleSignInButtonProps) {
  const { loginWithGoogle } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [gisReady, setGisReady] = useState(false);
  const gisContainerRef = useRef<HTMLDivElement>(null);

  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  onSuccessRef.current = onSuccess;
  onErrorRef.current = onError;

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;

    let cancelled = false;

    const initializeGis = () => {
      if (cancelled || !window.google?.accounts?.id) return;
      try {
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          ux_mode: "popup",
          context: mode === "signup" ? "signup" : "signin",
          callback: async (response) => {
            if (!response?.credential) {
              onErrorRef.current("Google sign-in was cancelled or returned no credential.");
              return;
            }
            setIsLoading(true);
            try {
              await loginWithGoogle(response.credential);
              onSuccessRef.current();
            } catch (err) {
              onErrorRef.current(
                err instanceof Error
                  ? err.message
                  : "Google authentication failed. Please try again."
              );
            } finally {
              setIsLoading(false);
            }
          },
        });

        if (gisContainerRef.current) {
          gisContainerRef.current.innerHTML = "";
          window.google.accounts.id.renderButton(gisContainerRef.current, {
            type: "standard",
            theme: "filled_black",
            size: "large",
            text: "continue_with",
            width: 380,
          });
        }
        setGisReady(true);
      } catch {
        setGisReady(false);
      }
    };

    if (window.google?.accounts?.id) {
      initializeGis();
      return () => {
        cancelled = true;
      };
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existingScript) {
      existingScript.addEventListener("load", initializeGis);
      return () => {
        cancelled = true;
        existingScript.removeEventListener("load", initializeGis);
      };
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = initializeGis;
    script.onerror = () => {
      if (!cancelled) setGisReady(false);
    };
    document.head.appendChild(script);

    return () => {
      cancelled = true;
    };
  }, [loginWithGoogle, mode]);

  const handleFallbackClick = () => {
    if (disabled || isLoading) return;
    if (!GOOGLE_CLIENT_ID) {
      onErrorRef.current(
        "Google Sign-In is not configured yet. Set NEXT_PUBLIC_GOOGLE_CLIENT_ID in frontend/.env.local."
      );
      return;
    }
    if (window.google?.accounts?.id) {
      window.google.accounts.id.prompt();
    } else {
      onErrorRef.current("Google Identity Services is still loading. Please try again.");
    }
  };

  return (
    <div className="relative w-full">
      <button
        type="button"
        onClick={handleFallbackClick}
        disabled={disabled || isLoading}
        data-testid="google-signin-button"
        className="w-full flex items-center justify-center gap-3 rounded-xl border border-white/15 bg-[#151515] hover:bg-[#1E1E1E] hover:border-[#FF1538]/50 px-4 py-2.5 text-sm font-semibold text-white transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {isLoading ? (
          <Loader2 className="h-4 w-4 animate-spin text-[#FF1538]" />
        ) : (
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
        )}
        <span>{isLoading ? "Signing in with Google..." : "Continue with Google"}</span>
      </button>

      {/* Transparent official GIS button overlay when client ID is configured */}
      {GOOGLE_CLIENT_ID && !isLoading && !disabled && (
        <div
          ref={gisContainerRef}
          aria-hidden={!gisReady}
          className={`absolute inset-0 overflow-hidden rounded-xl ${
            gisReady ? "opacity-[0.001] cursor-pointer" : "pointer-events-none opacity-0"
          }`}
        />
      )}
    </div>
  );
}

