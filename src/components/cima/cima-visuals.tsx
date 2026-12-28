"use client";

import * as React from "react";
import { Bookmark, Heart } from "lucide-react";
import { getTmdbImageUrl } from "@/lib/image-util";
import type { Movie } from "@/types";

export const CIMA_LANGUAGE_NAMES: Record<string, string> = {
  ta: "Tamil",
  ml: "Malayalam",
  te: "Telugu",
  kn: "Kannada",
  hi: "Hindi",
  bn: "Bengali",
  mr: "Marathi",
  pa: "Punjabi",
  en: "English",
  ko: "Korean",
  ja: "Japanese",
  fr: "French",
  es: "Spanish",
  de: "German",
  it: "Italian",
  zh: "Chinese",
  pt: "Portuguese",
  sv: "Swedish",
  da: "Danish",
  fa: "Persian",
};

export function getCimaLanguageLabel(code?: string | null): string {
  if (!code) return "Cinema";
  const c = code.trim().toLowerCase();
  if (CIMA_LANGUAGE_NAMES[c]) return CIMA_LANGUAGE_NAMES[c];
  if (["fr", "de", "it", "es", "sv", "da", "nl", "pl"].includes(c)) return "European";
  return c.toUpperCase();
}

export function getCimaYear(item: Partial<Movie> | null | undefined): string {
  if (!item) return "";
  const raw = item.media_type === "tv" ? item.first_air_date || item.release_date : item.release_date || item.first_air_date;
  return raw ? String(raw).slice(0, 4) : "";
}

export function getCimaRuntimeLabel(item: Partial<Movie> | null | undefined): string {
  if (!item) return "";
  if (item.media_type === "tv") {
    const s = item.number_of_seasons;
    const e = item.number_of_episodes;
    if (s && e) return `${s} Season${s > 1 ? "s" : ""} · ${e} Eps`;
    if (s) return `${s} Season${s > 1 ? "s" : ""}`;
    return "TV Series";
  }
  if (typeof item.runtime === "number" && item.runtime > 0) {
    return `${item.runtime}m`;
  }
  return "Film";
}

const GENRE_ID_LABELS: Record<number, string> = {
  28: "Action",
  12: "Adventure",
  16: "Animation",
  35: "Comedy",
  80: "Crime",
  99: "Documentary",
  18: "Drama",
  10751: "Family",
  14: "Fantasy",
  36: "History",
  27: "Horror",
  10402: "Music",
  9648: "Mystery",
  10749: "Romance",
  878: "Sci-Fi",
  53: "Thriller",
  10752: "War",
  37: "Western",
  10759: "Action",
  10765: "Sci-Fi",
};

export function getCimaMoodTags(item: Partial<Movie> | null | undefined, max = 4): string[] {
  if (!item) return [];
  const out: string[] = [];
  if (Array.isArray(item.genres) && item.genres.length > 0) {
    for (const g of item.genres) {
      const label = typeof g === "string" ? g : g?.name;
      if (label && !out.includes(label)) out.push(label);
      if (out.length >= max) return out;
    }
    if (out.length > 0) return out;
  }
  if (Array.isArray(item.genre_ids)) {
    for (const id of item.genre_ids) {
      const label = GENRE_ID_LABELS[id];
      if (label && !out.includes(label)) out.push(label);
      if (out.length >= max) return out;
    }
  }
  return out;
}

export interface CimaRatingBadge {
  source: "IMDb" | "TMDB";
  value: string;
  numeric: number;
}

/**
 * Returns a strictly source-labeled rating. Never disguises TMDB vote_average as IMDb,
 * and returns null when no genuine rating (> 0) exists.
 */
export function getCimaRatingDisplay(item: Partial<Movie> | null | undefined): CimaRatingBadge | null {
  if (!item) return null;
  if (typeof item.imdb_rating === "number" && item.imdb_rating > 0) {
    return { source: "IMDb", value: item.imdb_rating.toFixed(1), numeric: item.imdb_rating };
  }
  if (typeof item.vote_average === "number" && item.vote_average > 0) {
    return { source: "TMDB", value: item.vote_average.toFixed(1), numeric: item.vote_average };
  }
  return null;
}

/**
 * Minimal bespoke CIMA brand mark + wordmark (strictly no trailing dot).
 */
export function CimaBrandLogo({ size = "md" }: { size?: "sm" | "md" }) {
  const iconSize = size === "sm" ? 18 : 21;
  const textClass =
    size === "sm"
      ? "text-[15px] tracking-[0.22em]"
      : "text-[17px] md:text-[18px] tracking-[0.24em]";
  return (
    <span className="inline-flex items-center gap-2 select-none">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="2.2"
          y="2.2"
          width="19.6"
          height="19.6"
          rx="5.4"
          stroke="#E0A958"
          strokeWidth="1.9"
        />
        <path
          d="M15.6 8.8A4.8 4.8 0 1 0 15.6 15.2"
          stroke="#F5F5F7"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M11.6 12H16.2"
          stroke="#E0A958"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
      <span
        className={`cima-display font-semibold text-[#F5F5F7] leading-none ${textClass}`}
      >
        CIMA
      </span>
    </span>
  );
}

export function HomeNavIcon({ active }: { active: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 10.5L12 4L20 10.5V19C20 19.8284 19.3284 20.5 18.5 20.5H5.5C4.67157 20.5 4 19.8284 4 19V10.5Z"
        fill={active ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      {active && <rect x="10" y="13.5" width="4" height="7" rx="1" fill="#08080A" />}
    </svg>
  );
}

export function LibraryNavIcon({ active }: { active: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4" y="4" width="6.5" height="7" rx="1.8" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.9" />
      <rect x="13.5" y="4" width="6.5" height="7" rx="1.8" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.9" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.9" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.9" />
    </svg>
  );
}

export function ProfileNavIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="8.5" r="3.5" stroke="currentColor" strokeWidth="1.9" />
      <path
        d="M5.5 19.5C6.8 16.4 9.2 15 12 15C14.8 15 17.2 16.4 18.5 19.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Instant Watchlist + Favorite quick-action icons shown inside movie/TV posters
 * on hover (desktop) and cleanly accessible whenever already saved/favorited or tapped.
 */
export function CimaPosterQuickActions({
  inWatchlist,
  isFavorite,
  onToggleWatchlist,
  onToggleFavorite,
  compact = false,
}: {
  inWatchlist: boolean;
  isFavorite: boolean;
  onToggleWatchlist: (e: React.MouseEvent) => void;
  onToggleFavorite: (e: React.MouseEvent) => void;
  compact?: boolean;
}) {
  const btnSize = compact ? "w-6 h-6" : "w-7 h-7";
  const iconSize = compact ? "w-3 h-3" : "w-3.5 h-3.5";
  const activeAny = inWatchlist || isFavorite;

  return (
    <div
      className={`absolute top-1.5 right-1.5 z-10 flex flex-col gap-1 transition-opacity duration-200 ${
        activeAny
          ? "opacity-100"
          : "opacity-85 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
      }`}
    >
      <button
        type="button"
        onClick={onToggleWatchlist}
        aria-label={inWatchlist ? "Remove from Watchlist" : "Add to Watchlist"}
        title={inWatchlist ? "Remove from Watchlist" : "Add to Watchlist"}
        className={`${btnSize} rounded-full backdrop-blur-md flex items-center justify-center transition-all active:scale-90 cursor-pointer ${
          inWatchlist
            ? "bg-[#E0A958] text-[#08080A]"
            : "bg-[#08080A]/72 hover:bg-[#08080A]/92 text-[#F5F5F7]"
        }`}
      >
        <Bookmark className={`${iconSize} ${inWatchlist ? "fill-[#08080A]" : ""}`} />
      </button>
      <button
        type="button"
        onClick={onToggleFavorite}
        aria-label={isFavorite ? "Remove from Favorites" : "Add to Favorites"}
        title={isFavorite ? "Remove from Favorites" : "Add to Favorites"}
        className={`${btnSize} rounded-full backdrop-blur-md flex items-center justify-center transition-all active:scale-90 cursor-pointer ${
          isFavorite
            ? "bg-[#E0A958] text-[#08080A]"
            : "bg-[#08080A]/72 hover:bg-[#08080A]/92 text-[#F5F5F7]"
        }`}
      >
        <Heart className={`${iconSize} ${isFavorite ? "fill-[#08080A]" : ""}`} />
      </button>
    </div>
  );
}

const FALLBACK_ACCENTS = [
  { bg: "#0E0D10", primary: "#E0A958", accent: "#2E2318" },
  { bg: "#0D1310", primary: "#6EB58A", accent: "#1B2E24" },
  { bg: "#120E14", primary: "#D98C5F", accent: "#2B1F30" },
  { bg: "#0B1216", primary: "#5DAEB0", accent: "#182E36" },
  { bg: "#150D10", primary: "#C95B5B", accent: "#361B21" },
];

/**
 * Displays real TMDB poster/backdrop artwork via local proxy (`/api/image`),
 * falling back cleanly to a minimalist geometric art-house SVG plate ONLY when
 * artwork is missing or fails to load.
 */
export function CimaArtwork({
  item,
  variant = "poster",
  className = "",
}: {
  item: Partial<Movie>;
  variant?: "poster" | "backdrop";
  className?: string;
}) {
  const isBackdrop = variant === "backdrop";
  const rawPath = isBackdrop ? item.backdrop_path || item.poster_path : item.poster_path || item.backdrop_path;
  const imgUrl = rawPath
    ? getTmdbImageUrl(rawPath, isBackdrop ? "w780" : "w342")
    : null;
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    setFailed(false);
  }, [imgUrl]);

  if (imgUrl && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={imgUrl}
        alt={`${item.title || "Cinema"} ${variant}`}
        onError={() => setFailed(true)}
        loading={isBackdrop ? "eager" : "lazy"}
        className={`w-full h-full object-cover block select-none ${className}`}
      />
    );
  }

  const seed = Math.abs(Number(item.tmdb_id || item.id || 0)) % FALLBACK_ACCENTS.length;
  const pal = FALLBACK_ACCENTS[seed];
  const uid = `cima-fb-${seed}-${variant}-${item.tmdb_id || item.id || "x"}`;
  const title = item.title || "CIMA";
  const year = getCimaYear(item);
  const lang = getCimaLanguageLabel(item.original_language).toUpperCase();

  return (
    <svg
      viewBox={isBackdrop ? "0 0 640 380" : "0 0 300 450"}
      className={`w-full h-full block select-none ${className}`}
      preserveAspectRatio="xMidYMid slice"
      aria-label={`${title} artwork`}
    >
      <defs>
        <radialGradient id={`${uid}-g`} cx="55%" cy="38%" r="72%">
          <stop offset="0%" stopColor={pal.accent} stopOpacity="1" />
          <stop offset="100%" stopColor={pal.bg} stopOpacity="1" />
        </radialGradient>
        <linearGradient id={`${uid}-v`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={pal.bg} stopOpacity="0.1" />
          <stop offset="68%" stopColor={pal.bg} stopOpacity="0.45" />
          <stop offset="100%" stopColor={pal.bg} stopOpacity="0.96" />
        </linearGradient>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${uid}-g)`} />
      <circle
        cx={isBackdrop ? 375 : 150}
        cy={isBackdrop ? 165 : 178}
        r={isBackdrop ? 78 : 56}
        fill="none"
        stroke={pal.primary}
        strokeWidth="2.2"
        opacity="0.82"
      />
      <circle
        cx={isBackdrop ? 375 : 150}
        cy={isBackdrop ? 165 : 178}
        r={isBackdrop ? 42 : 30}
        fill={pal.accent}
        opacity="0.88"
      />
      <rect width="100%" height="100%" fill={`url(#${uid}-v)`} />
      {!isBackdrop && (
        <g>
          <text
            x="20"
            y="34"
            fill="#E8E4DC"
            fontSize="10"
            fontFamily="'DM Sans', sans-serif"
            fontWeight="600"
            letterSpacing="1.6"
            opacity="0.78"
          >
            {lang}
            {year ? ` · ${year}` : ""}
          </text>
          <text
            x="20"
            y="380"
            fill="#F5F5F7"
            fontSize={title.length > 14 ? "24" : "28"}
            fontFamily="'Outfit', sans-serif"
            fontWeight="600"
            letterSpacing="-0.3"
          >
            {title.length > 17 ? `${title.slice(0, 16)}…` : title}
          </text>
        </g>
      )}
    </svg>
  );
}
