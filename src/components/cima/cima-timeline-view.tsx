"use client";

import * as React from "react";
import {
  Bookmark,
  Check,
  ChevronLeft,
  Clock,
  Heart,
  MinusCircle,
  PlayCircle,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Tv,
} from "lucide-react";
import {
  CimaArtwork,
  CimaBrandLogo,
  ProfileNavIcon,
} from "@/components/cima/cima-visuals";
import { useLibrary } from "@/lib/library-store";
import type { MediaType, Movie, TimelineActivity, TimelineActivityType } from "@/types";

export type TimelineRangeFilter = "weekly" | "monthly" | "yearly" | "all";

const RANGE_OPTIONS: Array<{ id: TimelineRangeFilter; label: string }> = [
  { id: "weekly", label: "Weekly" },
  { id: "monthly", label: "Monthly" },
  { id: "yearly", label: "Yearly" },
  { id: "all", label: "All time" },
];

const RANGE_WINDOW_MS: Record<Exclude<TimelineRangeFilter, "all">, number> = {
  weekly: 7 * 24 * 60 * 60 * 1000,
  monthly: 30 * 24 * 60 * 60 * 1000,
  yearly: 365 * 24 * 60 * 60 * 1000,
};

function getActivityMeta(type: TimelineActivityType, mediaType: MediaType): {
  label: string;
  accent?: boolean;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (type) {
    case "added":
      return { label: "Added to Watchlist", Icon: Bookmark };
    case "removed_from_watchlist":
      return { label: "Removed from Watchlist", Icon: MinusCircle };
    case "watched":
      return { label: mediaType === "tv" ? "Series Watched" : "Watched", accent: true, Icon: Check };
    case "rewatched":
      return { label: "Rewatched", accent: true, Icon: RotateCcw };
    case "series_started":
      return { label: "Series Started", accent: true, Icon: PlayCircle };
    case "episode_watched":
      return { label: "Episode Watched", accent: true, Icon: Tv };
    case "season_completed":
      return { label: "Season Completed", accent: true, Icon: Sparkles };
    case "series_completed":
      return { label: "Series Completed", accent: true, Icon: Check };
    case "series_rewatched":
      return { label: "Series Rewatched", accent: true, Icon: RotateCcw };
    case "favorited":
      return { label: "Favorited", accent: true, Icon: Heart };
    case "rated":
      return { label: "Rated", accent: true, Icon: Star };
    case "reviewed":
      return { label: "Reviewed", Icon: Star };
    case "imported":
      return { label: "Imported", Icon: Bookmark };
    default:
      return { label: "Activity", Icon: Clock };
  }
}

function formatActivityDateTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(ts));
  } catch {
    return iso.slice(0, 16).replace("T", " ");
  }
}

function getEpisodeDetailLine(activity: TimelineActivity): string | null {
  const sNum = activity.season_number ?? activity.metadata?.season_number;
  const eNum = activity.episode_number ?? activity.metadata?.episode_number;
  const eTitle = activity.episode_title ?? activity.metadata?.episode_title;

  if (activity.type === "season_completed" && sNum) {
    return `Season ${sNum}`;
  }
  if (sNum && eNum) {
    const code = `S${sNum} · E${eNum}`;
    return eTitle ? `${code} — ${eTitle}` : code;
  }
  if (sNum) {
    return `Season ${sNum}`;
  }
  return null;
}

const TIMELINE_DISPLAY_TYPES = new Set<TimelineActivityType>([
  "added",
  "removed_from_watchlist",
  "watched",
  "rewatched",
  "series_started",
  "episode_watched",
  "season_completed",
  "series_completed",
  "series_rewatched",
  "favorited",
  "rated",
  "reviewed",
  "imported",
]);

export function CimaTimelineView({
  onBack,
  onGoHome,
  onOpenSearch,
  onOpenProfile,
  onOpenDetail,
}: {
  onBack: () => void;
  onGoHome: () => void;
  onOpenSearch: () => void;
  onOpenProfile: () => void;
  onOpenDetail: (movie: Partial<Movie>, mediaType: MediaType) => void;
}) {
  const library = useLibrary();
  const [range, setRange] = React.useState<TimelineRangeFilter>("all");

  const entries = React.useMemo(() => {
    const now = Date.now();
    const cutoff = range === "all" ? 0 : now - RANGE_WINDOW_MS[range];
    return (library.activities || [])
      .filter((a) => {
        if (!a || !TIMELINE_DISPLAY_TYPES.has(a.type)) return false;
        const ts = Date.parse(a.occurred_at || "");
        if (!Number.isFinite(ts)) return range === "all";
        return ts >= cutoff;
      })
      .sort((a, b) => (Date.parse(b.occurred_at || "") || 0) - (Date.parse(a.occurred_at || "") || 0));
  }, [library.activities, range]);

  return (
    <div className="min-h-[100dvh] bg-[#08080A] pb-16">
      {/* Unified minimal CIMA header matching existing account views */}
      <header className="sticky top-0 z-30 bg-[#08080A]/92 backdrop-blur-md pt-[max(0.85rem,env(safe-area-inset-top))] pb-3">
        <div className="max-w-[540px] mx-auto px-4 md:px-5 flex items-center justify-between gap-3">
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
              onClick={onOpenProfile}
              aria-label="Profile"
              className="w-9 h-9 rounded-full bg-[#121216] hover:bg-[#1B1B21] flex items-center justify-center text-[#F5F5F7] cursor-pointer transition-colors"
            >
              <ProfileNavIcon />
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-[540px] mx-auto px-4 md:px-5 pt-4 space-y-4">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="cima-display text-[22px] font-semibold text-[#F5F5F7] leading-tight">
            Timeline
          </h1>
          <span className="text-[11.5px] text-[#A1A1AA] tabular-nums">
            {entries.length} {entries.length === 1 ? "event" : "events"}
          </span>
        </div>

        {/* Exact 4 chronological filters */}
        <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-[#121216]">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id)}
              className={`py-1.5 px-2 rounded-xl text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                range === opt.id
                  ? "bg-[#24242C] text-[#F5F5F7]"
                  : "text-[#A1A1AA] hover:text-[#F5F5F7]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {entries.length === 0 ? (
          <div className="p-8 rounded-2xl bg-[#121216] text-center space-y-1.5">
            <p className="cima-display text-[15px] font-semibold text-[#F5F5F7]">
              No activity yet
            </p>
            <p className="text-[12px] text-[#A1A1AA] leading-relaxed">
              {range === "all"
                ? "Add a movie or series to Watchlist, mark titles watched, or log TV episodes to build your timeline."
                : `No movie or TV activity recorded for this ${range.replace("ly", "")} window.`}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {entries.map((activity) => {
              const mType: MediaType = activity.media_type === "tv" ? "tv" : "movie";
              const { label, accent, Icon } = getActivityMeta(activity.type, mType);
              const epLine = mType === "tv" ? getEpisodeDetailLine(activity) : null;
              const dateLabel = formatActivityDateTime(activity.occurred_at);
              const canOpen = Boolean(activity.tmdb_id && Number(activity.tmdb_id) > 0);
              const artItem: Partial<Movie> = {
                id: activity.tmdb_id || 0,
                tmdb_id: activity.tmdb_id || 0,
                media_type: mType,
                title: activity.title,
                poster_path: activity.poster_path,
              };

              return (
                <button
                  key={activity.id}
                  type="button"
                  disabled={!canOpen}
                  onClick={() => {
                    if (canOpen) onOpenDetail(artItem, mType);
                  }}
                  className={`w-full p-3 rounded-2xl bg-[#121216] flex items-center gap-3 text-left transition-colors ${
                    canOpen ? "hover:bg-[#1B1B21] cursor-pointer" : "cursor-default"
                  }`}
                >
                  <div className="w-[42px] aspect-[2/3] rounded-lg overflow-hidden bg-[#1B1B21] shrink-0">
                    <CimaArtwork item={artItem} variant="poster" />
                  </div>

                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`inline-flex items-center gap-1 text-[10.5px] font-medium shrink-0 ${
                          accent ? "text-[#E0A958]" : "text-[#A1A1AA]"
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        <span>{label}</span>
                      </span>
                      {mType === "tv" && (
                        <span className="text-[10px] text-[#6E6E78] uppercase tracking-wide shrink-0">
                          TV
                        </span>
                      )}
                    </div>

                    <p className="cima-display text-[14px] font-semibold text-[#F5F5F7] leading-snug truncate">
                      {activity.title}
                    </p>

                    {epLine && (
                      <p className="text-[11.5px] text-[#D4D4D8] truncate">{epLine}</p>
                    )}

                    <p className="text-[11px] text-[#6E6E78] tabular-nums">{dateLabel}</p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
