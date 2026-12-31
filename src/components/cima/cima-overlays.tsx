"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, CreditCard, History, Loader2, LogIn, LogOut, Search, Share2, Sliders, User, X } from "lucide-react";
import {
  CimaArtwork,
  CimaPosterQuickActions,
  getCimaLanguageLabel,
  getCimaRatingDisplay,
  getCimaYear,
} from "@/components/cima/cima-visuals";
import { filterSafePublicMovies } from "@/lib/content-safety";
import { getCompositeKey, getMediaType, isSameMedia } from "@/lib/media-identity";
import { isUnwatchedStatus } from "@/lib/status-utils";
import type { MediaType, Movie } from "@/types";

export const CIMA_VOICE_PROMPTS = [
  "Unpredictable endings",
  "Nonlinear storytelling",
  "Emotional real-life stories",
  "Tamil crime thrillers",
] as const;

export const CIMA_FILTER_LANGUAGES = [
  { code: "all", label: "All" },
  { code: "ta", label: "Tamil" },
  { code: "ml", label: "Malayalam" },
  { code: "te", label: "Telugu" },
  { code: "hi", label: "Hindi" },
  { code: "en", label: "English" },
  { code: "ko", label: "Korean" },
  { code: "ja", label: "Japanese" },
  { code: "fr", label: "European" },
] as const;

export const CIMA_FILTER_MOODS = [
  { id: "all", label: "All" },
  { id: "Thriller", label: "Thriller" },
  { id: "Crime", label: "Crime" },
  { id: "Drama", label: "Drama" },
  { id: "Emotional", label: "Emotional" },
  { id: "Sci-Fi", label: "Sci-Fi" },
  { id: "Mystery", label: "Mystery" },
  { id: "Action", label: "Action" },
  { id: "Horror", label: "Horror" },
  { id: "Romance", label: "Romance" },
  { id: "Comedy", label: "Comedy" },
] as const;

export interface CimaFilters {
  type: "all" | "movie" | "tv";
  language: string;
  mood: string;
  era: "all" | "2020s" | "2010s" | "classic";
  minRating: number;
}

export const DEFAULT_CIMA_FILTERS: CimaFilters = {
  type: "all",
  language: "all",
  mood: "all",
  era: "all",
  minRating: 0,
};

export function VoiceDiscoveryOverlay({
  isOpen,
  isListening,
  statusText,
  onClose,
  onPickPrompt,
}: {
  isOpen: boolean;
  isListening: boolean;
  statusText?: string | null;
  onClose: () => void;
  onPickPrompt: (prompt: string) => void;
}) {
  if (!isOpen) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Voice Discovery"
      className="fixed inset-0 z-50 bg-[#08080A]/94 backdrop-blur-xl flex flex-col justify-between p-6 md:p-10"
    >
      <div className="w-full max-w-[640px] mx-auto pt-2 flex items-center justify-between">
        <span className="text-[12px] font-medium tracking-wider uppercase text-[#E0A958]">
          Voice Discovery
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close voice search"
          className="w-10 h-10 rounded-full bg-[#1B1B21] hover:bg-[#24242C] flex items-center justify-center text-[#F5F5F7] cursor-pointer transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex flex-col items-center text-center space-y-5">
        <div className="h-14 flex items-center justify-center gap-2">
          {[0.45, 0.85, 1, 0.75, 0.45].map((h, i) => (
            <span
              key={i}
              className="w-[3px] rounded-full bg-[#E0A958] cima-minimal-bar"
              style={{
                height: `${Math.round(h * 44)}px`,
                animationDelay: `${i * 0.14}s`,
                animationPlayState: isListening ? "running" : "paused",
              }}
            />
          ))}
        </div>
        <div>
          <h2 className="cima-display text-[26px] md:text-[32px] font-semibold text-[#F5F5F7]">
            {isListening ? "Listening…" : "Speak or pick a mood"}
          </h2>
          <p className="text-[13.5px] text-[#A1A1AA] mt-1 max-w-md">
            {statusText || "Describe a story, mood, or ending"}
          </p>
        </div>
      </div>

      <div className="w-full max-w-[520px] mx-auto space-y-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {CIMA_VOICE_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => onPickPrompt(prompt)}
            className="w-full text-left px-4 py-3.5 rounded-2xl bg-[#121216] hover:bg-[#1B1B21] text-[13.5px] text-[#F5F5F7] flex items-center justify-between active:scale-[0.99] transition-all cursor-pointer"
          >
            <span>“{prompt}”</span>
            <ArrowUpRight className="w-4 h-4 text-[#E0A958]" />
          </button>
        ))}
      </div>
    </div>
  );
}

export function FilterBottomSheet({
  isOpen,
  filters,
  onChange,
  onReset,
  onApply,
  onClose,
}: {
  isOpen: boolean;
  filters: CimaFilters;
  onChange: (next: CimaFilters) => void;
  onReset: () => void;
  onApply: () => void;
  onClose: () => void;
}) {
  if (!isOpen) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Filters"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end md:items-center md:justify-center md:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full md:max-w-[500px] max-h-[86dvh] overflow-y-auto no-scrollbar rounded-t-[28px] md:rounded-[28px] bg-[#121216] p-5 md:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-5 shadow-[0_32px_90px_rgba(0,0,0,0.85)]">
        <div className="w-10 h-1 rounded-full bg-[#6E6E78]/40 mx-auto md:hidden" />
        <div className="flex items-center justify-between">
          <h3 className="cima-display text-[19px] font-semibold text-[#F5F5F7]">Filters</h3>
          <button
            type="button"
            onClick={onReset}
            className="text-[12.5px] text-[#E0A958] font-medium cursor-pointer"
          >
            Reset
          </button>
        </div>

        <div>
          <p className="text-[11.5px] font-medium text-[#A1A1AA] mb-2">Type</p>
          <div className="flex flex-wrap gap-2">
            {[
              { id: "all" as const, label: "All" },
              { id: "movie" as const, label: "Movie" },
              { id: "tv" as const, label: "TV Series" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onChange({ ...filters, type: t.id })}
                className={`px-3.5 py-1.5 rounded-full text-[12px] font-medium cursor-pointer ${
                  filters.type === t.id ? "bg-[#E0A958] text-[#08080A]" : "bg-[#1B1B21] text-[#F5F5F7]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-[11.5px] font-medium text-[#A1A1AA] mb-2">Language</p>
          <div className="flex flex-wrap gap-2">
            {CIMA_FILTER_LANGUAGES.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => onChange({ ...filters, language: l.code })}
                className={`px-3.5 py-1.5 rounded-full text-[12px] font-medium cursor-pointer ${
                  filters.language === l.code ? "bg-[#E0A958] text-[#08080A]" : "bg-[#1B1B21] text-[#F5F5F7]"
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-[11.5px] font-medium text-[#A1A1AA] mb-2">Genre / Mood</p>
          <div className="flex flex-wrap gap-2">
            {CIMA_FILTER_MOODS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onChange({ ...filters, mood: m.id })}
                className={`px-3.5 py-1.5 rounded-full text-[12px] font-medium cursor-pointer ${
                  filters.mood === m.id ? "bg-[#E0A958] text-[#08080A]" : "bg-[#1B1B21] text-[#F5F5F7]"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-[11.5px] font-medium text-[#A1A1AA] mb-2">Year</p>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: "all" as const, label: "Any" },
                { id: "2020s" as const, label: "2020s" },
                { id: "2010s" as const, label: "2010s" },
                { id: "classic" as const, label: "Classic" },
              ].map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => onChange({ ...filters, era: e.id })}
                  className={`px-2.5 py-1 rounded-full text-[11.5px] font-medium cursor-pointer ${
                    filters.era === e.id ? "bg-[#E0A958] text-[#08080A]" : "bg-[#1B1B21] text-[#F5F5F7]"
                  }`}
                >
                  {e.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-[11.5px] font-medium text-[#A1A1AA] mb-2">Min Rating</p>
            <div className="flex flex-wrap gap-1.5">
              {[0, 7.0, 8.0].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onChange({ ...filters, minRating: r })}
                  className={`px-2.5 py-1 rounded-full text-[11.5px] font-medium cursor-pointer ${
                    filters.minRating === r ? "bg-[#E0A958] text-[#08080A]" : "bg-[#1B1B21] text-[#F5F5F7]"
                  }`}
                >
                  {r === 0 ? "Any" : `${r.toFixed(1)}+`}
                </button>
              ))}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onApply}
          className="w-full py-3.5 rounded-full bg-[#F5F5F7] text-[#08080A] text-[13.5px] font-semibold cursor-pointer"
        >
          Apply Filters
        </button>
      </div>
    </div>
  );
}

export function ProfileBottomSheet({
  isOpen,
  displayName,
  handleLabel,
  isAuthenticated,
  counts,
  autoSaveEnabled,
  onToggleAutoSave,
  onOpenAccount,
  onOpenTimeline,
  onSignIn,
  onSignOut,
  onClose,
}: {
  isOpen: boolean;
  displayName: string;
  handleLabel: string;
  isAuthenticated: boolean;
  counts: { watched: number; watchlist: number; favorites: number; diary: number };
  autoSaveEnabled: boolean;
  onToggleAutoSave: () => void;
  onOpenAccount: (tab: "profile" | "settings" | "billing") => void;
  onOpenTimeline: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onClose: () => void;
}) {
  if (!isOpen) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Profile"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end md:items-center md:justify-center md:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full md:max-w-[330px] rounded-t-[24px] md:rounded-[24px] bg-[#121216] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-3 shadow-[0_24px_70px_rgba(0,0,0,0.85)]">
        <div className="w-8 h-1 rounded-full bg-[#6E6E78]/40 mx-auto md:hidden" />
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="cima-display text-[17px] font-semibold text-[#F5F5F7] leading-tight truncate">
              {displayName}
            </h3>
            <p className="text-[11px] text-[#A1A1AA] mt-0.5 truncate">{handleLabel}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="w-7 h-7 rounded-full bg-[#1B1B21] flex items-center justify-center text-[#F5F5F7] shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5 text-center">
          <div className="p-2 rounded-xl bg-[#1B1B21]">
            <span className="cima-display text-[15px] font-semibold text-[#E0A958] block tabular-nums leading-tight">
              {counts.watched}
            </span>
            <span className="text-[9.5px] text-[#A1A1AA]">Watched</span>
          </div>
          <div className="p-2 rounded-xl bg-[#1B1B21]">
            <span className="cima-display text-[15px] font-semibold text-[#F5F5F7] block tabular-nums leading-tight">
              {counts.watchlist}
            </span>
            <span className="text-[9.5px] text-[#A1A1AA]">Watchlist</span>
          </div>
          <div className="p-2 rounded-xl bg-[#1B1B21]">
            <span className="cima-display text-[15px] font-semibold text-[#F5F5F7] block tabular-nums leading-tight">
              {counts.favorites}
            </span>
            <span className="text-[9.5px] text-[#A1A1AA]">Favorites</span>
          </div>
          <div className="p-2 rounded-xl bg-[#1B1B21]">
            <span className="cima-display text-[15px] font-semibold text-[#F5F5F7] block tabular-nums leading-tight">
              {counts.diary}
            </span>
            <span className="text-[9.5px] text-[#A1A1AA]">Diary</span>
          </div>
        </div>

        {/* Share-to-Watchlist auto-save setting */}
        <div className="p-2.5 px-3 rounded-xl bg-[#1B1B21] flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-[11.5px] font-medium text-[#F5F5F7]">
              Auto-save recognized movies
            </p>
            <p className="text-[10px] text-[#A1A1AA]">
              Save high-confidence shares to Watchlist
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoSaveEnabled}
            aria-label="Auto-save recognized movies"
            onClick={onToggleAutoSave}
            className={`min-w-[38px] min-h-[22px] p-0.5 rounded-full transition-colors relative shrink-0 cursor-pointer inline-flex items-center ${
              autoSaveEnabled ? "bg-[#E0A958]" : "bg-[#24242C]"
            }`}
          >
            <span
              className={`block w-3.5 h-3.5 rounded-full transition-transform duration-200 ${
                autoSaveEnabled ? "translate-x-[16px] bg-[#08080A]" : "translate-x-0 bg-[#F5F5F7]"
              }`}
            />
          </button>
        </div>

        {/* Unified CIMA account sections + single Timeline option */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAccount("profile");
            }}
            className="py-2 px-2 rounded-xl bg-[#1B1B21] hover:bg-[#24242C] text-[11px] font-medium text-[#F5F5F7] flex items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <User className="w-3 h-3 text-[#E0A958]" />
            <span>Profile</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenTimeline();
            }}
            className="py-2 px-2 rounded-xl bg-[#1B1B21] hover:bg-[#24242C] text-[11px] font-medium text-[#F5F5F7] flex items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <History className="w-3 h-3 text-[#E0A958]" />
            <span>Timeline</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAccount("settings");
            }}
            className="py-2 px-2 rounded-xl bg-[#1B1B21] hover:bg-[#24242C] text-[11px] font-medium text-[#F5F5F7] flex items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <Sliders className="w-3 h-3 text-[#A1A1AA]" />
            <span>Settings</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAccount("billing");
            }}
            className="py-2 px-2 rounded-xl bg-[#1B1B21] hover:bg-[#24242C] text-[11px] font-medium text-[#F5F5F7] flex items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <CreditCard className="w-3 h-3 text-[#A1A1AA]" />
            <span>Plans</span>
          </button>
        </div>

        <Link
          href="/share-target"
          onClick={onClose}
          className="py-2 px-2.5 rounded-xl bg-[#1B1B21] hover:bg-[#24242C] text-[11px] font-medium text-[#F5F5F7] flex items-center justify-center gap-1.5 transition-colors"
        >
          <Share2 className="w-3 h-3 text-[#E0A958]" />
          <span>Share-to-Watchlist Receiver</span>
        </Link>

        {isAuthenticated ? (
          <button
            type="button"
            onClick={onSignOut}
            className="w-full py-2 rounded-full bg-[#1B1B21] text-[11.5px] font-medium text-[#A1A1AA] hover:text-[#F5F5F7] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3 h-3" />
            <span>Sign Out</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            className="w-full py-2 rounded-full bg-[#F5F5F7] text-[#08080A] text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sign In / Sync Cloud Library</span>
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * In-place quick search overlay used from Settings, Profile, Plans, and Person views
 * so clicking the Search icon opens movie/TV search immediately without leaving the page.
 */
export function CimaQuickSearchModal({
  isOpen,
  libraryMovies,
  onClose,
  onSelectMovie,
  onToggleWatchlist,
  onToggleFavorite,
}: {
  isOpen: boolean;
  libraryMovies: Movie[];
  onClose: () => void;
  onSelectMovie: (movie: Movie, type: MediaType) => void;
  onToggleWatchlist: (e: React.MouseEvent, movie: Movie) => void;
  onToggleFavorite: (e: React.MouseEvent, movie: Movie) => void;
}) {
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<Movie[]>([]);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!isOpen) {
      setQuery("");
      setResults([]);
      setLoading(false);
    }
  }, [isOpen]);

  React.useEffect(() => {
    if (!isOpen) return;
    const q = query.trim();
    if (!q) {
      setResults([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    const seen = new Set<string>();
    const localMatches: Movie[] = [];
    const ql = q.toLowerCase();
    for (const m of libraryMovies) {
      const hay = `${m.title} ${m.original_title || ""} ${m.director || ""}`.toLowerCase();
      if (hay.includes(ql)) {
        const ck = getCompositeKey(m);
        if (!seen.has(ck)) {
          seen.add(ck);
          localMatches.push(m);
        }
      }
    }
    setResults(localMatches.slice(0, 18));

    if (q.length < 2) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch("/api/tmdb", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "search", query: q, page: 1 }),
          });
          const data = await res.json().catch(() => null);
          if (cancelled) return;
          const merged = [...localMatches];
          if (res.ok && Array.isArray(data?.results)) {
            const safe = filterSafePublicMovies(
              data.results
                .map((r: any) => {
                  const id = Number(r?.tmdb_id || r?.id);
                  const title = String(r?.title || r?.name || "").trim();
                  if (!Number.isInteger(id) || id <= 0 || !title) return null;
                  const mt: MediaType = r?.media_type === "tv" ? "tv" : "movie";
                  return {
                    id,
                    tmdb_id: id,
                    media_type: mt,
                    title,
                    overview: String(r?.overview || ""),
                    poster_path: r?.poster_path || undefined,
                    backdrop_path: r?.backdrop_path || undefined,
                    release_date: String(r?.release_date || r?.first_air_date || ""),
                    original_language: r?.original_language || undefined,
                    vote_average: Number(r?.vote_average) || 0,
                    vote_count: Number(r?.vote_count) || 0,
                    genre_ids: Array.isArray(r?.genre_ids) ? r.genre_ids : [],
                    status: "want" as const,
                  } as Movie;
                })
                .filter((x: Movie | null): x is Movie => Boolean(x))
            ) as Movie[];
            for (const m of safe) {
              const ck = getCompositeKey(m);
              if (seen.has(ck)) continue;
              seen.add(ck);
              merged.push(m);
            }
          }
          setResults(merged.slice(0, 18));
        } catch {
          // Keep local matches
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, query, libraryMovies]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search movies"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center pt-[max(3.5rem,env(safe-area-inset-top))] px-4 pb-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[540px] max-h-[82dvh] rounded-3xl bg-[#121216] shadow-[0_28px_80px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden">
        <div className="p-3 flex items-center gap-2 border-b border-[#1B1B21]">
          <Search className="w-4 h-4 text-[#E0A958] ml-1 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search movies or TV series…"
            autoFocus
            className="flex-1 bg-transparent text-[13.5px] text-[#F5F5F7] placeholder-[#6E6E78] focus:outline-none min-w-0"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="p-1 text-[#A1A1AA] hover:text-[#F5F5F7] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="w-7 h-7 rounded-full bg-[#1B1B21] flex items-center justify-center text-[#F5F5F7] shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-3 overflow-y-auto no-scrollbar">
          {!query.trim() ? (
            <p className="py-8 text-center text-[12.5px] text-[#6E6E78]">
              Type a movie or series title to search right here.
            </p>
          ) : loading && results.length === 0 ? (
            <div className="py-8 flex items-center justify-center gap-2 text-[12.5px] text-[#A1A1AA]">
              <Loader2 className="w-4 h-4 animate-spin text-[#E0A958]" />
              <span>Searching…</span>
            </div>
          ) : results.length === 0 ? (
            <p className="py-8 text-center text-[12.5px] text-[#A1A1AA]">
              No matches found for “{query.trim()}”.
            </p>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
              {results.map((item) => {
                const badge = getCimaRatingDisplay(item);
                const existing = libraryMovies.find((m) => isSameMedia(m, item)) || null;
                return (
                  <div
                    key={getCompositeKey(item)}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      onClose();
                      onSelectMovie(item, getMediaType(item));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onClose();
                        onSelectMovie(item, getMediaType(item));
                      }
                    }}
                    className="group text-left cursor-pointer min-w-0 focus:outline-none"
                  >
                    <div className="relative aspect-[2/3] w-full rounded-xl overflow-hidden bg-[#08080A]">
                      <CimaArtwork item={item} variant="poster" />
                      <CimaPosterQuickActions
                        compact
                        inWatchlist={existing ? isUnwatchedStatus(existing.status) : false}
                        isFavorite={Boolean(existing?.is_favorite)}
                        onToggleWatchlist={(e) => onToggleWatchlist(e, item)}
                        onToggleFavorite={(e) => onToggleFavorite(e, item)}
                      />
                    </div>
                    <p className="text-[11.5px] font-medium text-[#F5F5F7] truncate mt-1">
                      {item.title}
                    </p>
                    <p className="text-[10px] text-[#A1A1AA] truncate tabular-nums">
                      {[getCimaYear(item), badge ? `${badge.source} ${badge.value}` : getCimaLanguageLabel(item.original_language)]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
