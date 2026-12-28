"use client";

import * as React from "react";
import Link from "next/link";
import {
  ChevronLeft,
  Download,
  LogIn,
  LogOut,
  Search,
  Share2,
} from "lucide-react";
import {
  CimaBrandLogo,
  ProfileNavIcon,
} from "@/components/cima/cima-visuals";
import { useLibrary } from "@/lib/library-store";
import { useUser } from "@/lib/user-context";
import { isUnwatchedStatus, isWatchedStatus } from "@/lib/status-utils";
import type { Movie } from "@/types";

export type CimaAccountTab = "profile" | "settings" | "billing";

const REGION_OPTIONS = [
  { code: "IN", label: "India (IN)" },
  { code: "US", label: "United States (US)" },
  { code: "GB", label: "United Kingdom (GB)" },
  { code: "CA", label: "Canada (CA)" },
  { code: "AU", label: "Australia (AU)" },
  { code: "DE", label: "Germany (DE)" },
  { code: "FR", label: "France (FR)" },
  { code: "JP", label: "Japan (JP)" },
  { code: "KR", label: "South Korea (KR)" },
  { code: "SG", label: "Singapore (SG)" },
] as const;

export function CimaAccountView({
  activeTab,
  onTabChange,
  onBack,
  onGoHome,
  onOpenSearch,
  onOpenLibrarySection,
  onOpenDetail,
  autoSaveEnabled,
  onToggleAutoSave,
  onSignIn,
  onSignOut,
  onToast,
}: {
  activeTab: CimaAccountTab;
  onTabChange: (tab: CimaAccountTab) => void;
  onBack: () => void;
  onGoHome: () => void;
  onOpenSearch: () => void;
  onOpenLibrarySection: (section: "watchlist" | "watched" | "favorites" | "diary") => void;
  onOpenDetail: (movie: Movie) => void;
  autoSaveEnabled: boolean;
  onToggleAutoSave: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onToast: (msg: string) => void;
}) {
  const { user, isAuthenticated, updateSettings } = useUser();
  const library = useLibrary();

  const watched = React.useMemo(
    () =>
      (library.movies || [])
        .filter((m) => isWatchedStatus(m.status))
        .sort((a, b) =>
          String(b.watched_at || b.watched_date || b.updated_date || "").localeCompare(
            String(a.watched_at || a.watched_date || a.updated_date || "")
          )
        ),
    [library.movies]
  );
  const watchlist = React.useMemo(
    () => (library.movies || []).filter((m) => isUnwatchedStatus(m.status)),
    [library.movies]
  );
  const favorites = React.useMemo(
    () => (library.movies || []).filter((m) => Boolean(m.is_favorite)),
    [library.movies]
  );
  const diaryCount = React.useMemo(
    () =>
      Math.max(
        (library.activities || []).filter((a) => a.type === "watched").length,
        watched.length
      ),
    [library.activities, watched.length]
  );

  const displayName =
    isAuthenticated && user?.display_name ? user.display_name : "Guest Cinephile";
  const handleLabel =
    isAuthenticated && user?.handle
      ? `@${user.handle.replace(/^@/, "")}`
      : "Local vault · Sign in to sync across devices";
  const region = (user?.settings?.region || "IN").toUpperCase();
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const handleRegionChange = (nextRegion: string) => {
    void updateSettings({ region: nextRegion });
    onToast(`Streaming region set to ${nextRegion}`);
  };

  const handleExportBackup = () => {
    try {
      const payload = {
        app: "CIMA",
        exported_at: new Date().toISOString(),
        movies: library.movies || [],
        activities: library.activities || [],
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `cima-library-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast("Library backup exported");
    } catch {
      onToast("Could not export backup");
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#08080A] pb-16">
      {/* Unified minimal CIMA header: Back + CIMA logo + ONLY Search icon & Profile icon */}
      <header className="sticky top-0 z-30 bg-[#08080A]/92 backdrop-blur-md pt-[max(0.85rem,env(safe-area-inset-top))] pb-3">
        <div className="max-w-[780px] mx-auto px-4 md:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="w-9 h-9 rounded-full bg-[#121216] hover:bg-[#1B1B21] flex items-center justify-center text-[#F5F5F7] cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onGoHome}
              aria-label="CIMA Home"
              className="cursor-pointer"
            >
              <CimaBrandLogo size="sm" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search"
              className="w-9 h-9 rounded-full bg-[#121216] hover:bg-[#1B1B21] flex items-center justify-center text-[#F5F5F7] cursor-pointer transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onTabChange("profile")}
              aria-label="Profile"
              className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                activeTab === "profile"
                  ? "bg-[#E0A958] text-[#08080A]"
                  : "bg-[#121216] hover:bg-[#1B1B21] text-[#F5F5F7]"
              }`}
            >
              <ProfileNavIcon />
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-[780px] mx-auto px-5 md:px-6 pt-5 space-y-6">
        {/* Clean single tab bar combining Profile, Settings, and Plans & Billing */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#121216]">
          {(
            [
              { id: "profile", label: "Profile" },
              { id: "settings", label: "Settings" },
              { id: "billing", label: "Plans & Billing" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onTabChange(t.id)}
              className={`py-2 px-2 rounded-xl text-[12px] md:text-[12.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === t.id
                  ? "bg-[#24242C] text-[#F5F5F7]"
                  : "text-[#A1A1AA] hover:text-[#F5F5F7]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* ================================================================
            TAB 1: PROFILE — matches CIMA's clean profile UI + short history note
           ================================================================ */}
        {activeTab === "profile" && (
          <div className="space-y-4">
            <section className="p-5 rounded-3xl bg-[#121216] space-y-5">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-[#1B1B21] overflow-hidden flex items-center justify-center shrink-0">
                  {user?.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.avatar_url}
                      alt={displayName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="cima-display text-[20px] font-semibold text-[#E0A958]">
                      {initials || "C"}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <h1 className="cima-display text-[22px] md:text-[25px] font-semibold text-[#F5F5F7] leading-tight truncate">
                    {displayName}
                  </h1>
                  <p className="text-[12.5px] text-[#A1A1AA] mt-0.5 truncate">
                    {handleLabel}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center">
                {[
                  { id: "watched" as const, label: "Watched", count: watched.length, accent: true },
                  { id: "watchlist" as const, label: "Watchlist", count: watchlist.length },
                  { id: "favorites" as const, label: "Favorites", count: favorites.length },
                  { id: "diary" as const, label: "Diary", count: diaryCount },
                ].map((stat) => (
                  <button
                    key={stat.id}
                    type="button"
                    onClick={() => onOpenLibrarySection(stat.id)}
                    className="p-3 rounded-2xl bg-[#1B1B21] hover:bg-[#24242C] transition-colors cursor-pointer"
                  >
                    <span
                      className={`cima-display text-[18px] font-semibold block tabular-nums ${
                        stat.accent ? "text-[#E0A958]" : "text-[#F5F5F7]"
                      }`}
                    >
                      {stat.count}
                    </span>
                    <span className="text-[10.5px] text-[#A1A1AA]">{stat.label}</span>
                  </button>
                ))}
              </div>
            </section>

            {/* Concise history summary note */}
            <section className="p-5 rounded-3xl bg-[#121216] space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="cima-display text-[15px] font-semibold text-[#F5F5F7]">
                  Recent History
                </h2>
                {watched.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onOpenLibrarySection("diary")}
                    className="text-[12px] text-[#E0A958] cursor-pointer"
                  >
                    Open Diary
                  </button>
                )}
              </div>

              {watched.length === 0 ? (
                <p className="text-[12.5px] text-[#A1A1AA]">
                  No films logged yet. Mark a movie or series watched and a short summary will appear here.
                </p>
              ) : (
                <div className="space-y-2">
                  <p className="text-[12.5px] text-[#A1A1AA] leading-relaxed">
                    You have logged <span className="text-[#F5F5F7] font-medium">{watched.length}</span>{" "}
                    watched title{watched.length === 1 ? "" : "s"}, saved{" "}
                    <span className="text-[#F5F5F7] font-medium">{watchlist.length}</span> to your
                    Watchlist, and starred{" "}
                    <span className="text-[#F5F5F7] font-medium">{favorites.length}</span> favorite
                    {favorites.length === 1 ? "" : "s"}.
                  </p>
                  <div className="pt-1 divide-y divide-[#1B1B21]">
                    {watched.slice(0, 4).map((m) => (
                      <button
                        key={`${m.media_type || "movie"}:${m.tmdb_id || m.id}`}
                        type="button"
                        onClick={() => onOpenDetail(m)}
                        className="w-full py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer group"
                      >
                        <span className="text-[13px] text-[#F5F5F7] group-hover:text-[#E0A958] truncate transition-colors">
                          {m.title}
                        </span>
                        <span className="text-[11px] text-[#6E6E78] tabular-nums shrink-0">
                          {(m.watched_date || m.watched_at || m.updated_date || "").slice(0, 10) || "Watched"}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {isAuthenticated ? (
              <button
                type="button"
                onClick={onSignOut}
                className="w-full py-3 rounded-full bg-[#121216] hover:bg-[#1B1B21] text-[12.5px] font-medium text-[#A1A1AA] hover:text-[#F5F5F7] flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="w-full py-3 rounded-full bg-[#F5F5F7] text-[#08080A] text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In / Sync Cloud Library</span>
              </button>
            )}
          </div>
        )}

        {/* ================================================================
            TAB 2: SETTINGS — accurate CIMA-specific specifications
           ================================================================ */}
        {activeTab === "settings" && (
          <div className="space-y-3">
            <div className="p-4 rounded-2xl bg-[#121216] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[13.5px] font-medium text-[#F5F5F7]">
                  Streaming Availability Region
                </p>
                <p className="text-[11.5px] text-[#A1A1AA] mt-0.5">
                  Controls OTT provider logos shown in Movie Details
                </p>
              </div>
              <select
                value={region}
                onChange={(e) => handleRegionChange(e.target.value)}
                aria-label="Streaming Availability Region"
                className="bg-[#1B1B21] text-[#F5F5F7] text-[12.5px] rounded-xl px-3 py-2 focus:outline-none focus:ring-1 focus:ring-[#E0A958]/50 shrink-0 cursor-pointer"
              >
                {REGION_OPTIONS.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="p-4 rounded-2xl bg-[#121216] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[13.5px] font-medium text-[#F5F5F7]">
                  Auto-save recognized movies
                </p>
                <p className="text-[11.5px] text-[#A1A1AA] mt-0.5">
                  When sharing Reels, Shorts, or links to CIMA, save high-confidence matches directly to Watchlist
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoSaveEnabled}
                aria-label="Auto-save recognized movies"
                onClick={onToggleAutoSave}
                className={`min-w-[46px] min-h-[26px] p-1 rounded-full transition-colors relative shrink-0 cursor-pointer inline-flex items-center ${
                  autoSaveEnabled ? "bg-[#E0A958]" : "bg-[#24242C]"
                }`}
              >
                <span
                  className={`block w-4 h-4 rounded-full transition-transform duration-200 ${
                    autoSaveEnabled
                      ? "translate-x-[18px] bg-[#08080A]"
                      : "translate-x-0 bg-[#F5F5F7]"
                  }`}
                />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-[#121216] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[13.5px] font-medium text-[#F5F5F7]">
                  Share-to-Watchlist PWA Receiver
                </p>
                <p className="text-[11.5px] text-[#A1A1AA] mt-0.5">
                  Install CIMA from Chrome on Android to appear in the native Share sheet (`/share-target`)
                </p>
              </div>
              <Link
                href="/share-target"
                className="px-3.5 py-2 rounded-xl bg-[#1B1B21] hover:bg-[#24242C] text-[12px] font-medium text-[#E0A958] flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Open</span>
              </Link>
            </div>

            <div className="p-4 rounded-2xl bg-[#121216] space-y-2.5">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[13.5px] font-medium text-[#F5F5F7]">
                    Homepage Hero &amp; Inline Trailers
                  </p>
                  <p className="text-[11.5px] text-[#A1A1AA] mt-0.5">
                    Home hero prioritizes your Watchlist (falls back to Trending when empty). Movie Details plays official muted inline trailers when available and respects system reduced-motion settings.
                  </p>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#121216] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[13.5px] font-medium text-[#F5F5F7]">
                  Export Library Backup
                </p>
                <p className="text-[11.5px] text-[#A1A1AA] mt-0.5">
                  Download your {(library.movies || []).length} saved title
                  {(library.movies || []).length === 1 ? "" : "s"} and diary logs as JSON
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportBackup}
                className="px-3.5 py-2 rounded-xl bg-[#1B1B21] hover:bg-[#24242C] text-[12px] font-medium text-[#F5F5F7] flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-[#E0A958]" />
                <span>Export</span>
              </button>
            </div>
          </div>
        )}

        {/* ================================================================
            TAB 3: PLANS & BILLING — intentionally plain, simple, honest UI
           ================================================================ */}
        {activeTab === "billing" && (
          <div className="p-5 rounded-2xl bg-[#121216] space-y-3">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#6E6E78]">
                Current Plan
              </p>
              <h2 className="text-[18px] font-semibold text-[#F5F5F7] mt-0.5">
                CIMA Free — ₹0
              </h2>
            </div>

            <p className="text-[13px] text-[#A1A1AA] leading-relaxed">
              Every available CIMA feature is currently free to use — personal Watchlist, Watched history, Favorites, Viewing Diary, Share-to-Watchlist, and regional streaming info.
            </p>

            <div className="pt-2 border-t border-[#1B1B21] space-y-1 text-[12.5px] text-[#A1A1AA]">
              <p>Paid plans and payment methods are not enabled yet.</p>
              <p>No card, UPI, or subscription is required.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
