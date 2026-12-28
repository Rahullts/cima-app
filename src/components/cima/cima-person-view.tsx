"use client";

import * as React from "react";
import { ChevronLeft, Loader2, Search } from "lucide-react";
import {
  CimaArtwork,
  CimaBrandLogo,
  CimaPosterQuickActions,
  ProfileNavIcon,
  getCimaRatingDisplay,
  getCimaYear,
} from "@/components/cima/cima-visuals";
import { filterSafePublicMovies } from "@/lib/content-safety";
import { getTmdbImageUrl } from "@/lib/image-util";
import { useLibrary } from "@/lib/library-store";
import { getCompositeKey, getMediaType, isSameMedia } from "@/lib/media-identity";
import { isUnwatchedStatus, isWatchedStatus } from "@/lib/status-utils";
import type { MediaType, Movie } from "@/types";

interface PersonPayload {
  id: number;
  name: string;
  profile_path?: string | null;
  biography?: string;
  birthday?: string | null;
  deathday?: string | null;
  place_of_birth?: string | null;
  known_for_department?: string | null;
  castCredits?: any[];
  crewCredits?: any[];
  filmography?: any[];
  known_for?: any[];
  creditsMeta?: {
    source?: string;
    hasMovieCastCredits?: boolean;
    hasMovieCrewCredits?: boolean;
  };
}

function normalizeCredit(c: any): Movie | null {
  const id = Number(c?.tmdb_id || c?.id);
  const title = String(c?.title || c?.name || "").trim();
  if (!Number.isInteger(id) || id <= 0 || !title) return null;
  const mediaType: MediaType = c?.media_type === "tv" ? "tv" : "movie";
  return {
    id,
    tmdb_id: id,
    media_type: mediaType,
    title,
    overview: String(c?.overview || ""),
    poster_path: c?.poster_path || undefined,
    backdrop_path: c?.backdrop_path || undefined,
    release_date: String(c?.release_date || c?.first_air_date || ""),
    first_air_date: c?.first_air_date || undefined,
    original_language: c?.original_language || undefined,
    vote_average: Number(c?.vote_average) || 0,
    vote_count: Number(c?.vote_count) || 0,
    genre_ids: Array.isArray(c?.genre_ids) ? c.genre_ids : [],
    status: "want",
  };
}

function dedupeCredits(list: any[]): Movie[] {
  const seen = new Set<string>();
  const out: Movie[] = [];
  for (const raw of list) {
    const m = normalizeCredit(raw);
    if (!m) continue;
    const ck = getCompositeKey(m);
    if (seen.has(ck)) continue;
    seen.add(ck);
    out.push(m);
  }
  return (filterSafePublicMovies(out) as Movie[]).sort(
    (a, b) => (b.vote_count || 0) - (a.vote_count || 0)
  );
}

export function CimaPersonView({
  personId,
  initialName,
  onBack,
  onGoHome,
  onOpenSearch,
  onOpenProfile,
  onOpenDetail,
  onToast,
}: {
  personId: number;
  initialName?: string;
  onBack: () => void;
  onGoHome: () => void;
  onOpenSearch: () => void;
  onOpenProfile: () => void;
  onOpenDetail: (movie: Partial<Movie>, type: MediaType) => void;
  onToast: (msg: string) => void;
}) {
  const library = useLibrary();
  const [person, setPerson] = React.useState<PersonPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [bioExpanded, setBioExpanded] = React.useState(false);
  const [imgFailed, setImgFailed] = React.useState(false);
  const [tab, setTab] = React.useState<"all" | "crew" | "cast">("all");

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setPerson(null);
    setBioExpanded(false);
    setImgFailed(false);
    setTab("all");

    void (async () => {
      try {
        const res = await fetch("/api/tmdb", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "person",
            id: personId,
            includeCombined: true,
          }),
        });
        const data = await res.json().catch(() => null);
        if (cancelled) return;
        if (!res.ok || !data || data.error || !data.name) {
          setError(data?.error || "Could not load person details right now.");
          setLoading(false);
          return;
        }
        setPerson(data as PersonPayload);
        setLoading(false);
      } catch {
        if (!cancelled) {
          setError("Could not reach catalogue service right now.");
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [personId]);

  const crewList = React.useMemo(
    () => dedupeCredits(person?.crewCredits || []),
    [person?.crewCredits]
  );
  const castList = React.useMemo(
    () => dedupeCredits(person?.castCredits || []),
    [person?.castCredits]
  );
  const allCredits = React.useMemo(() => {
    const merged = [
      ...(person?.crewCredits || []),
      ...(person?.castCredits || []),
      ...(person?.filmography || []),
      ...(person?.known_for || []),
    ];
    return dedupeCredits(merged);
  }, [person]);

  const visibleCredits =
    tab === "crew" ? crewList : tab === "cast" ? castList : allCredits;

  const displayName = person?.name || initialName || "Person";
  const photoUrl =
    !imgFailed && person?.profile_path
      ? getTmdbImageUrl(person.profile_path, "w342")
      : null;
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const metaParts = [
    person?.known_for_department || null,
    person?.birthday
      ? `${person.birthday}${person.deathday ? ` – ${person.deathday}` : ""}`
      : null,
    person?.place_of_birth || null,
  ].filter(Boolean);

  const bio = (person?.biography || "").trim();
  const isLongBio = bio.length > 340;
  const isPartialProxy = person?.creditsMeta?.source === "base44_proxy_partial";

  const toggleWatchlist = async (e: React.MouseEvent, item: Movie) => {
    e.stopPropagation();
    const existing = (library.movies || []).find((m) => isSameMedia(m, item)) || null;
    if (existing && isWatchedStatus(existing.status)) {
      onToast("Already in Watched — Diary preserved");
      return;
    }
    const tid = Number(item.tmdb_id || item.id);
    const mt = getMediaType(item);
    if (existing && isUnwatchedStatus(existing.status)) {
      const res = await library.removeFromWatchlist(tid, mt);
      if (res.ok) onToast(`Removed ${item.title} from Watchlist`);
      else onToast(res.error || "Could not update Watchlist");
      return;
    }
    const res = await library.addToWatchlist(item);
    if (res.ok) onToast(`Saved ${item.title} to Watchlist`);
    else onToast(res.error || "Could not save to Watchlist");
  };

  const toggleFavorite = async (e: React.MouseEvent, item: Movie) => {
    e.stopPropagation();
    const existing = (library.movies || []).find((m) => isSameMedia(m, item)) || null;
    const wasFav = Boolean(existing?.is_favorite);
    const res = await library.toggleFavorite(item);
    if (res.ok) {
      onToast(wasFav ? `Removed ${item.title} from Favorites` : `Favorited ${item.title}`);
    } else {
      onToast(res.error || "Could not update Favorites");
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#08080A] pb-16">
      {/* Minimal unified CIMA header: Back, Logo, Search icon, Profile icon */}
      <header className="sticky top-0 z-30 bg-[#08080A]/90 backdrop-blur-md pt-[max(0.85rem,env(safe-area-inset-top))] pb-3">
        <div className="max-w-[1160px] mx-auto px-4 md:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="w-9 h-9 rounded-full bg-[#121216] hover:bg-[#1B1B21] flex items-center justify-center text-[#F5F5F7] shrink-0 cursor-pointer transition-colors"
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

      <div className="max-w-[1160px] mx-auto px-5 md:px-8 pt-4 space-y-7">
        {/* Profile Header */}
        <section className="flex flex-col sm:flex-row items-start gap-5 md:gap-7">
          <div className="w-[104px] sm:w-[132px] md:w-[152px] aspect-[2/3] rounded-2xl overflow-hidden bg-[#121216] shrink-0 flex items-center justify-center">
            {photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photoUrl}
                alt={displayName}
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="cima-display text-[30px] font-semibold text-[#E0A958]">
                {initials || "·"}
              </span>
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-2.5">
            <h1 className="cima-display text-[28px] md:text-[36px] font-semibold leading-[1.1] text-[#F5F5F7]">
              {displayName}
            </h1>
            {metaParts.length > 0 && (
              <p className="text-[12.5px] md:text-[13.5px] text-[#A1A1AA]">
                {metaParts.join(" · ")}
              </p>
            )}

            {loading ? (
              <div className="pt-2 flex items-center gap-2 text-[12.5px] text-[#A1A1AA]">
                <Loader2 className="w-4 h-4 animate-spin text-[#E0A958]" />
                <span>Loading filmography…</span>
              </div>
            ) : error ? (
              <p className="text-[13px] text-[#A1A1AA] bg-[#121216] rounded-2xl px-4 py-3 max-w-xl">
                {error}
              </p>
            ) : bio ? (
              <div className="max-w-2xl pt-1">
                <p
                  className={`text-[13.5px] md:text-[14.5px] leading-[1.65] text-[#F5F5F7]/82 whitespace-pre-line ${
                    bioExpanded ? "" : "line-clamp-4"
                  }`}
                >
                  {bio}
                </p>
                {isLongBio && (
                  <button
                    type="button"
                    onClick={() => setBioExpanded((v) => !v)}
                    className="mt-1.5 text-[12px] font-medium text-[#E0A958] cursor-pointer"
                  >
                    {bioExpanded ? "Show less" : "Read more"}
                  </button>
                )}
              </div>
            ) : (
              <p className="text-[13px] text-[#6E6E78]">
                No biography listed for this person.
              </p>
            )}
          </div>
        </section>

        {/* Filmography */}
        {!loading && !error && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="cima-display text-[18px] md:text-[21px] font-semibold text-[#F5F5F7]">
                Filmography ({visibleCredits.length})
              </h2>

              {(crewList.length > 0 || castList.length > 0) && (
                <div className="flex gap-1.5 p-1 rounded-full bg-[#121216]">
                  {[
                    { id: "all" as const, label: "All", count: allCredits.length },
                    ...(crewList.length > 0
                      ? [{ id: "crew" as const, label: "Directed / Crew", count: crewList.length }]
                      : []),
                    ...(castList.length > 0
                      ? [{ id: "cast" as const, label: "Acted", count: castList.length }]
                      : []),
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`px-3 py-1 rounded-full text-[11.5px] font-medium transition-colors cursor-pointer ${
                        tab === item.id
                          ? "bg-[#24242C] text-[#E0A958]"
                          : "text-[#A1A1AA] hover:text-[#F5F5F7]"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {isPartialProxy && (
              <p className="text-[12px] text-[#A1A1AA] bg-[#121216] rounded-2xl px-4 py-2.5 max-w-2xl">
                Showing verified filmography available without direct TMDB API credentials.
              </p>
            )}

            {visibleCredits.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[#121216] text-[13px] text-[#A1A1AA] max-w-md">
                No verified titles returned yet.
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3 md:gap-4">
                {visibleCredits.map((item) => {
                  const badge = getCimaRatingDisplay(item);
                  const existing =
                    (library.movies || []).find((m) => isSameMedia(m, item)) || null;
                  const inWatchlist = existing ? isUnwatchedStatus(existing.status) : false;
                  const isFavorite = Boolean(existing?.is_favorite);
                  return (
                    <div
                      key={getCompositeKey(item)}
                      role="button"
                      tabIndex={0}
                      onClick={() => onOpenDetail(item, getMediaType(item))}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onOpenDetail(item, getMediaType(item));
                        }
                      }}
                      className="group text-left active:scale-[0.98] transition-transform cursor-pointer min-w-0 focus:outline-none"
                    >
                      <div className="relative aspect-[2/3] w-full rounded-2xl overflow-hidden bg-[#121216]">
                        <CimaArtwork item={item} variant="poster" />
                        <CimaPosterQuickActions
                          compact
                          inWatchlist={inWatchlist}
                          isFavorite={isFavorite}
                          onToggleWatchlist={(e) => void toggleWatchlist(e, item)}
                          onToggleFavorite={(e) => void toggleFavorite(e, item)}
                        />
                      </div>
                      <p className="text-[12px] md:text-[13px] font-medium text-[#F5F5F7] truncate mt-1.5">
                        {item.title}
                      </p>
                      <p className="text-[10.5px] md:text-[11px] text-[#A1A1AA] truncate tabular-nums">
                        {[getCimaYear(item), badge ? `${badge.source} ${badge.value}` : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
