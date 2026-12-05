"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import ClipozaLogo from "@/components/ClipozaLogo";
import GoogleSignInButton from "@/components/GoogleSignInButton";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { Play, Eye, EyeOff, AlertCircle, Loader2 } from "lucide-react";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawRedirect = searchParams.get("redirect") || "/";
  const redirect =
    rawRedirect.startsWith("/") && !rawRedirect.startsWith("//")
      ? rawRedirect
      : "/";

  const { login, isAuthenticated, loading: authLoading } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // If already logged in, redirect away
  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      router.push(redirect);
    }
  }, [isAuthenticated, authLoading, redirect, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Please enter your email address.");
      return;
    }

    if (!password) {
      setError("Please enter your password.");
      return;
    }

    setIsLoading(true);

    try {
      await login({ email: trimmedEmail, password });
      router.push(redirect);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Invalid email or password. Please try again.";
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center p-4 sm:p-6">
      <div className="clipoza-auth-card-enter w-full max-w-md rounded-2xl border border-white/10 bg-[#121212]/80 backdrop-blur-xl p-6 sm:p-8 shadow-[0_20px_60px_rgba(0,0,0,0.75)] transition-all duration-300 hover:border-[#FF1538]/40 hover:shadow-[0_0_42px_rgba(255,21,56,0.16)]">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <Link href="/" className="relative mb-3 group">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -inset-x-6 -inset-y-3 rounded-full bg-[#FF1538]/20 blur-2xl opacity-75 transition-opacity duration-300 group-hover:opacity-100"
            />
            <span className="relative block">
              <ClipozaLogo size="lg" showTagline />
            </span>
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-white">
            Sign In
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#A1A1AA]">
            to continue to CLIPOZA
          </p>
        </div>

        {/* Error Notification */}
        {error && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs sm:text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-300 animate-in fade-in zoom-in-95"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="email"
              className="block text-xs sm:text-sm font-medium text-zinc-200 mb-1.5"
            >
              Email or @username
            </label>
            <input
              id="email"
              name="email"
              type="text"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com or @username"
              className="w-full rounded-xl border border-white/10 bg-[#151515] px-3.5 py-2.5 text-sm text-white placeholder-[#A1A1AA] focus:border-[#FF1538] focus:outline-none focus:ring-2 focus:ring-[#FF1538]/25 transition-all"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="password"
                className="block text-xs sm:text-sm font-medium text-zinc-700 dark:text-zinc-300"
              >
                Password
              </label>
            </div>
            <div className="relative">
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-white/10 bg-[#151515] px-3.5 py-2.5 pr-10 text-sm text-white placeholder-[#A1A1AA] focus:border-[#FF1538] focus:outline-none focus:ring-2 focus:ring-[#FF1538]/25 transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 focus:outline-none cursor-pointer"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full mt-2 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF1538] to-[#A90020] hover:opacity-90 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-[#FF1538]/20 transition-opacity disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Signing in...</span>
              </>
            ) : (
              <span>Sign In</span>
            )}
          </button>
        </form>

        {/* Divider & Google Sign-In */}
        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-white/10" />
          <span className="text-xs font-medium uppercase tracking-wider text-[#A1A1AA]">
            or
          </span>
          <div className="h-px flex-1 bg-white/10" />
        </div>

        <GoogleSignInButton
          mode="signin"
          disabled={isLoading}
          onSuccess={() => router.push(redirect)}
          onError={(msg) => setError(msg)}
        />

        {/* Footer: Link to Register */}
        <div className="mt-6 border-t border-zinc-100 dark:border-zinc-800 pt-4 text-center">
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
            Don&apos;t have an account?{" "}
            <Link
              href={redirect !== "/" ? `/register?redirect=${encodeURIComponent(redirect)}` : "/register"}
              className="font-semibold text-[#FF1538] hover:text-[#A90020] hover:underline ml-1"
            >
              Create account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-red-600" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
