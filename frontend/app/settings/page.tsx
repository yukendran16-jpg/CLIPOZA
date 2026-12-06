"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Settings,
  LogIn,
  Shield,
  Globe,
  Crown,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  DownloadQuotaSummary,
  getDownloadQuota,
  updateDeviceSettings,
  updateUserProfile,
} from "@/lib/api";

const LANGUAGE_OPTIONS = [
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

export default function SettingsPage() {
  const { user, token, isAuthenticated, loading: authLoading, updateUser } = useAuth();

  const [displayName, setDisplayName] = useState("");
  const [location, setLocation] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState("en");
  const [quota, setQuota] = useState<DownloadQuotaSummary | null>(null);
  const [enforceDevices, setEnforceDevices] = useState(false);
  const [deviceCount, setDeviceCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [deviceSaving, setDeviceSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setDisplayName(user.displayName || "");
      setLocation(user.location || "");
      setPreferredLanguage(user.preferredLanguage || "en");
    }
  }, [user]);

  useEffect(() => {
    if (!isAuthenticated || !token) return;
    getDownloadQuota(token)
      .then((res) => {
        if (res.success) {
          setQuota(res.quota);
          setEnforceDevices(Boolean(res.enforceRegisteredDevices));
          setDeviceCount(res.registeredDevicesCount || 0);
        }
      })
      .catch(() => {});
  }, [isAuthenticated, token]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const res = await updateUserProfile(
        { displayName, location, preferredLanguage },
        token
      );
      if (res.success && res.user) {
        updateUser(res.user);
        localStorage.setItem("clipoza_preferred_lang", preferredLanguage);
        setNotice("Account settings saved.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleDeviceLock = async () => {
    if (!token) return;
    setDeviceSaving(true);
    setNotice(null);
    setError(null);
    try {
      const nextValue = !enforceDevices;
      const res = await updateDeviceSettings(
        {
          enforceRegisteredDevices: nextValue,
          registerCurrentDevice: nextValue,
        },
        token
      );
      if (res.success) {
        setEnforceDevices(res.enforceRegisteredDevices);
        setDeviceCount(res.registeredDevices?.length || 0);
        setNotice(
          res.enforceRegisteredDevices
            ? "Registered-device restriction enabled and current device registered."
            : "Registered-device restriction disabled."
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update device settings.");
    } finally {
      setDeviceSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-[960px] px-4 sm:px-6 lg:px-8 py-8 pb-16">
      <div className="mb-8 flex items-center gap-3 border-b border-white/[0.08] pb-4">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FF1538] to-[#A90020] text-white shadow-lg shadow-[#FF1538]/25">
          <Settings className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-white">Settings</h1>
          <p className="text-xs sm:text-sm text-zinc-400">
            Manage your profile preferences, translation language, and download security.
          </p>
        </div>
      </div>

      {authLoading ? (
        <div className="h-52 rounded-2xl bg-[#151515] animate-pulse" />
      ) : !isAuthenticated || !token ? (
        <div className="mx-auto my-12 max-w-md rounded-3xl border border-white/[0.08] bg-[#121212] p-8 text-center">
          <Settings className="mx-auto h-10 w-10 text-[#FF1538] mb-3" />
          <h2 className="text-lg font-bold text-white">Sign in to manage settings</h2>
          <Link
            href="/login?redirect=/settings"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] px-6 py-2.5 text-sm font-semibold text-white"
          >
            <LogIn className="h-4 w-4" />
            Sign In
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {notice && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs sm:text-sm text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>{notice}</span>
            </div>
          )}
          {error && (
            <div className="rounded-xl border border-[#FF1538]/35 bg-[#FF1538]/10 px-4 py-3 text-xs sm:text-sm text-[#FFB3BE]">
              {error}
            </div>
          )}

          {/* Profile & Language Preferences */}
          <form
            onSubmit={handleSaveProfile}
            className="rounded-2xl border border-white/[0.08] bg-[#131313] p-6 space-y-5"
          >
            <div className="flex items-center gap-2 text-base font-bold text-white">
              <Globe className="h-4 w-4 text-[#FF4D6A]" />
              <h2>Profile &amp; Translation Preferences</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Display Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={50}
                  className="w-full rounded-xl border border-white/10 bg-[#0B0B0B] px-3.5 py-2.5 text-sm text-white focus:border-[#FF1538] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Location
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  maxLength={80}
                  placeholder="City, Country"
                  className="w-full rounded-xl border border-white/10 bg-[#0B0B0B] px-3.5 py-2.5 text-sm text-white focus:border-[#FF1538] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                Preferred Comment Translation Language
              </label>
              <select
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value)}
                className="w-full sm:w-72 rounded-xl border border-white/10 bg-[#0B0B0B] px-3.5 py-2.5 text-sm text-white focus:border-[#FF1538] focus:outline-none"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FF1538] to-[#A90020] px-6 py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Changes
            </button>
          </form>

          {/* Subscription & Download Security */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#131313] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-base font-bold text-white">
                <Crown className="h-4 w-4 text-amber-300" />
                <h2>Subscription &amp; Download Security</h2>
              </div>
              <Link
                href="/plans"
                className="text-xs font-semibold text-[#FF4D6A] hover:underline"
              >
                Compare Plans →
              </Link>
            </div>

            {quota && (
              <div className="rounded-xl border border-white/[0.06] bg-black/40 p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div>
                  <p className="text-xs text-zinc-400">Active Plan</p>
                  <p className="font-bold text-white">{quota.planLabel}</p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Daily Allowance</p>
                  <p className="font-bold text-white">
                    {quota.isUnlimited
                      ? "Unlimited / day"
                      : `${quota.dailyRemaining} / ${quota.dailyLimit} remaining`}
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-white/[0.06] pt-4">
              <div className="flex items-start gap-3">
                <Shield className="h-5 w-5 text-[#FF4D6A] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-white">
                    Restrict Downloads to Registered Devices
                  </p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Optional security lock (disabled by default). Registered devices: {deviceCount}.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={deviceSaving}
                onClick={handleToggleDeviceLock}
                className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  enforceDevices
                    ? "bg-emerald-500/20 border border-emerald-500/40 text-emerald-300"
                    : "bg-[#1E1E1E] border border-white/10 text-zinc-200 hover:bg-[#2A2A2A]"
                }`}
              >
                {deviceSaving
                  ? "Updating..."
                  : enforceDevices
                  ? "Enabled (Click to Disable)"
                  : "Disabled (Click to Enable)"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

