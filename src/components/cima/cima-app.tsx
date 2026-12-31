"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Bookmark,
  Calendar,
  Check,
  Edit3,
  Grid,
  Heart,
  List,
  Loader2,
  Mic,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  CimaArtwork,
  CimaBrandLogo,
  CimaPosterQuickActions,
  HomeNavIcon,
  LibraryNavIcon,
  ProfileNavIcon,
  getCimaLanguageLabel,
  getCimaMoodTags,
  getCimaRatingDisplay,
  getCimaYear,
} from "@/components/cima/cima-visuals";
import {
  CimaQuickSearchModal,
  DEFAULT_CIMA_FILTERS,
  FilterBottomSheet,
  ProfileBottomSheet,
  VoiceDiscoveryOverlay,
  type CimaFilters,
} from "@/components/cima/cima-overlays";
import { CimaDetailView } from "@/components/cima/cima-detail-view";
import { CimaPersonView } from "@/components/cima/cima-person-view";
import {
  CimaAccountView,
  type CimaAccountTab,
} from "@/components/cima/cima-account-view";
import { CimaTimelineView } from "@/components/cima/cima-timeline-view";
import { filterSafePublicMovies } from "@/lib/content-safety";
import { useLibrary } from "@/lib/library-store";
import { getCompositeKey, getMediaType, isSameMedia } from "@/lib/media-identity";
import {
  getAutoSaveSharedPreference,
  setAutoSaveSharedPreference,
} from "@/lib/share/preferences";
import { isUnwatchedStatus, isWatchedStatus } from "@/lib/status-utils";
import { useExternalRatingsMap } from "@/lib/use-external-ratings";
import { useVoiceSearch } from "@/lib/use-voice-search";
import { useUser } from "@/lib/user-context";
import type { MediaType, Movie } from "@/types";

export type CimaTab = "home" | "library";
export type CimaLibrarySection = "watchlist" | "watched" | "favorites" | "diary";

const DIARY_DATE_OVERRIDES_KEY = "cineaste:library:diary_dates:v1";

function loadDiaryDateOverrides(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(DIARY_DATE_OVERRIDES_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveDiaryDateOverrides(map: Record<string, string>): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(DIARY_DATE_OVERRIDES_KEY, JSON.stringify(map));
  } catch {
    // Non-fatal
  }
}

const MOOD_TO_GENRE_ID: Record<string, number> = {
  Thriller: 53,
  Crime: 80,
  Drama: 18,
  "Sci-Fi": 878,
  Mystery: 9648,
  Action: 28,
  Horror: 27,
  Romance: 10749,
  Comedy: 35,
  Emotional: 18,
};

function parseOpenParam(raw: string | null): { id: number; mediaType: MediaType } | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  const match = trimmed.match(/^(movie|tv):(\d+)$/);
  if (match) {
    const id = Number(match[2]);
    if (Number.isInteger(id) && id > 0) {
      return { id, mediaType: match[1] as MediaType };
    }
  }
  const numeric = Number(trimmed);
  if (Number.isInteger(numeric) && numeric > 0) {
    return { id: numeric, mediaType: "movie" };
  }
  return null;
}

function resolveLibrarySectionParam(
  raw: string | null,
  fallback: CimaLibrarySection
): CimaLibrarySection {
  const c = (raw || "").trim().toLowerCase();
  if (c === "watchlist" || c === "watched" || c === "favorites" || c === "diary") return c;
  if (c === "history") return "diary";
  return fallback;
}

function applyClientFilters(items: Movie[], filters: CimaFilters): Movie[] {
  return items.filter((item) => {
    const mType = getMediaType(item);
    if (filters.type !== "all" && mType !== filters.type) return false;

    if (filters.language !== "all") {
      const lang = (item.original_language || "").toLowerCase();
      if (filters.language === "fr") {
        if (!["fr", "de", "it", "es", "sv", "da", "nl", "pl"].includes(lang)) return false;
      } else if (lang !== filters.language) {
        return false;
      }
    }

    if (filters.mood !== "all") {
      const tags = getCimaMoodTags(item, 8).map((t) => t.toLowerCase());
      const needle = filters.mood.toLowerCase();
      if (needle === "emotional") {
        const text = `${item.overview || ""}`.toLowerCase();
        if (!tags.includes("drama") && !tags.includes("romance") && !text.includes("emotion")) {
          return false;
        }
      } else if (!tags.some((t) => t.includes(needle))) {
        return false;
      }
    }

    if (filters.era !== "all") {
      const yearNum = Number(getCimaYear(item));
      if (!yearNum) return false;
      if (filters.era === "2020s" && yearNum < 2020) return false;
      if (filters.era === "2010s" && (yearNum < 2010 || yearNum >= 2020)) return false;
      if (filters.era === "classic" && yearNum >= 2010) return false;
    }

    if (filters.minRating > 0) {
      const score = Number(item.imdb_rating || item.vote_average || 0);
      if (score < filters.minRating) return false;
    }

    return true;
  });
}

function normalizeApiMovie(raw: any, forcedType?: MediaType): Movie | null {
  const id = Number(raw?.tmdb_id || raw?.id);
  const title = String(raw?.title || raw?.name || "").trim();
  if (!Number.isInteger(id) || id <= 0 || !title) return null;
  const mediaType: MediaType =
    forcedType || (raw?.media_type === "tv" ? "tv" : "movie");
  return {
    id,
    tmdb_id: id,
    media_type: mediaType,
    title,
    original_title: raw?.original_title || raw?.original_name || undefined,
    overview: String(raw?.overview || ""),
    poster_path: raw?.poster_path || undefined,
    backdrop_path: raw?.backdrop_path || undefined,
    release_date: String(raw?.release_date || raw?.first_air_date || ""),
    first_air_date: raw?.first_air_date || undefined,
    original_language: raw?.original_language || undefined,
    vote_average: Number(raw?.vote_average) || 0,
    vote_count: Number(raw?.vote_count) || 0,
    genre_ids: Array.isArray(raw?.genre_ids) ? raw.genre_ids : [],
    genres: Array.isArray(raw?.genres) ? raw.genres : undefined,
    director: typeof raw?.director === "string" ? raw.director : undefined,
    imdb_id: raw?.imdb_id ?? null,
    imdb_rating: typeof raw?.imdb_rating === "number" ? raw.imdb_rating : null,
    letterboxd_rating:
      typeof raw?.letterboxd_rating === "number" ? raw.letterboxd_rating : null,
    status: "want",
  };
}

interface DiaryRow {
  id: string;
  tmdbId: number;
  mediaType: MediaType;
  movie: Movie;
  dateCompleted: string;
  rewatchCount: number;
  note?: string;
  isActivityBacked: boolean;
  isLatestForMovie: boolean;
}

function formatDateIso(raw?: string | null): string {
  if (!raw) return new Date().toISOString().slice(0, 10);
  const d = String(raw).slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}

export function CimaApp({
  initialTab = "home",
  initialLibrarySection = "watchlist",
  initialDetail = null,
  initialAccountTab = null,
  initialTimelineOpen = false,
  initialPersonId = null,
}: {
  initialTab?: CimaTab;
  initialLibrarySection?: CimaLibrarySection;
  initialDetail?: { id: number; mediaType: MediaType } | null;
  initialAccountTab?: CimaAccountTab | null;
  initialTimelineOpen?: boolean;
  initialPersonId?: number | null;
}) {
  const searchParams = useSearchParams();
  const library = useLibrary();
  const { user, isAuthenticated, isLoaded: isUserLoaded, openAuthModal, signOut } = useUser();

  const activeUid =
    isUserLoaded && isAuthenticated && user?.id && user.id !== "guest-cinephile"
      ? user.id
      : null;

  const [activeTab, setActiveTab] = React.useState<CimaTab>(initialTab);
  const [librarySection, setLibrarySection] = React.useState<CimaLibrarySection>(() =>
    resolveLibrarySectionParam(searchParams.get("tab"), initialLibrarySection)
  );
  const [accountTab, setAccountTab] = React.useState<CimaAccountTab | null>(
    initialAccountTab
  );
  const [timelineOpen, setTimelineOpen] = React.useState(initialTimelineOpen);
  const [selectedPerson, setSelectedPerson] = React.useState<{
    id: number;
    name?: string;
    returnDetail?: { id: number; mediaType: MediaType; seed?: Partial<Movie> | null } | null;
  } | null>(() =>
    initialPersonId && Number.isInteger(initialPersonId) && initialPersonId > 0
      ? { id: initialPersonId, returnDetail: null }
      : null
  );
  const [selectedDetail, setSelectedDetail] = React.useState<{
    id: number;
    mediaType: MediaType;
    seed?: Partial<Movie> | null;
  } | null>(() => {
    const fromQuery = parseOpenParam(searchParams.get("open"));
    if (fromQuery) return { ...fromQuery, seed: null };
    return initialDetail ? { ...initialDetail, seed: null } : null;
  });

  // Sync URL query params if navigating across /dashboard?open=... or /library?tab=...
  React.useEffect(() => {
    const rawOpen = (searchParams.get("open") || "").trim().toLowerCase();
    const personMatch = rawOpen.match(/^person:(\d+)$/);
    if (personMatch) {
      const pid = Number(personMatch[1]);
      if (Number.isInteger(pid) && pid > 0) {
        setAccountTab(null);
        setSelectedDetail(null);
        setSelectedPerson({ id: pid, returnDetail: null });
      }
    } else {
      const openTarget = parseOpenParam(searchParams.get("open"));
      if (openTarget) {
        setAccountTab(null);
        setSelectedPerson(null);
        setSelectedDetail({ ...openTarget, seed: null });
      }
    }
    const panelParam = (searchParams.get("panel") || "").trim().toLowerCase();
    if (panelParam === "settings" || panelParam === "profile" || panelParam === "billing") {
      setSelectedDetail(null);
      setSelectedPerson(null);
      setAccountTab(panelParam);
      if (typeof window !== "undefined") {
        // Strip transient panel param immediately so reloading/reopening always lands on Home
        window.history.replaceState({}, "", "/");
      }
      return;
    }
    const tabParam = searchParams.get("tab");
    if (tabParam) {
      if (tabParam === "preferences") {
        setSelectedDetail(null);
        setSelectedPerson(null);
        setAccountTab("settings");
        if (typeof window !== "undefined") {
          window.history.replaceState({}, "", "/");
        }
      } else if (tabParam === "home") {
        setAccountTab(null);
        setSelectedPerson(null);
        setActiveTab("home");
      } else {
        setAccountTab(null);
        setSelectedPerson(null);
        setLibrarySection(resolveLibrarySectionParam(tabParam, initialLibrarySection));
        setActiveTab("library");
      }
    }
  }, [searchParams, initialLibrarySection]);

  // Trending hero state (live TMDB via /api/tmdb, falling back to user's own Library if offline)
  const [trendingItems, setTrendingItems] = React.useState<Movie[]>([]);
  const [trendingLoaded, setTrendingLoaded] = React.useState(false);
  const [heroIndex, setHeroIndex] = React.useState(0);

  // Search & Discovery state
  const [searchQuery, setSearchQuery] = React.useState("");
  const [searchFocused, setSearchFocused] = React.useState(false);
  const [filters, setFilters] = React.useState<CimaFilters>(DEFAULT_CIMA_FILTERS);
  const [filterOpen, setFilterOpen] = React.useState(false);
  const [searchResults, setSearchResults] = React.useState<Array<{ item: Movie; reason?: string }>>([]);
  const [searchLoading, setSearchLoading] = React.useState(false);
  const [searchNote, setSearchNote] = React.useState<string | null>(null);

  // Overlays
  const [voiceOpen, setVoiceOpen] = React.useState(false);
  const [profileOpen, setProfileOpen] = React.useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = React.useState(false);
  const [profilePulse, setProfilePulse] = React.useState(false);
  const [autoSaveEnabled, setAutoSaveEnabled] = React.useState(true);

  // Library UI controls
  const [librarySearchOpen, setLibrarySearchOpen] = React.useState(false);
  const [librarySearch, setLibrarySearch] = React.useState("");
  const [libraryCatalogResults, setLibraryCatalogResults] = React.useState<Movie[]>([]);
  const [libraryCatalogLoading, setLibraryCatalogLoading] = React.useState(false);
  const [libraryViewMode, setLibraryViewMode] = React.useState<"grid" | "list">("grid");
  const [librarySort, setLibrarySort] = React.useState<"recent" | "rating" | "year" | "title">("recent");
  const [editingLogId, setEditingLogId] = React.useState<string | null>(null);
  const [diaryDateOverrides, setDiaryDateOverrides] = React.useState<Record<string, string>>({});
  const homeSearchInputRef = React.useRef<HTMLInputElement | null>(null);

  // Toast
  const [toast, setToast] = React.useState<string | null>(null);
  const toastTimerRef = React.useRef<number | null>(null);

  const showToast = React.useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  React.useEffect(() => {
    setDiaryDateOverrides(loadDiaryDateOverrides());
  }, []);

  // Keyboard Escape closes open overlays smoothly on desktop
  React.useEffect(() => {
    if (!voiceOpen && !filterOpen && !profileOpen && !quickSearchOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (voiceOpen) {
          setVoiceOpen(false);
        }
        setFilterOpen(false);
        setProfileOpen(false);
        setQuickSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [voiceOpen, filterOpen, profileOpen, quickSearchOpen]);

  React.useEffect(() => {
    setAutoSaveEnabled(getAutoSaveSharedPreference(activeUid));
    const onPref = (e: Event) => {
      const enabled = (e as CustomEvent<{ enabled?: boolean }>).detail?.enabled;
      if (typeof enabled === "boolean") setAutoSaveEnabled(enabled);
    };
    window.addEventListener("cima:auto-save-pref-change", onPref);
    return () => window.removeEventListener("cima:auto-save-pref-change", onPref);
  }, [activeUid]);

  const handleToggleAutoSave = () => {
    const next = !autoSaveEnabled;
    setAutoSaveEnabled(next);
    setAutoSaveSharedPreference(activeUid, next);
    showToast(next ? "Auto-save enabled" : "Auto-save set to ask first");
  };

  // Real voice search wired cleanly into VoiceDiscoveryOverlay
  const voice = useVoiceSearch({
    lang: user?.settings?.language === "ta" ? "ta-IN" : "en-IN",
    onTranscript: (text) => {
      if (text.trim()) setSearchQuery(text.trim());
    },
    onFinalTranscript: (text) => {
      if (text.trim()) {
        setSearchQuery(text.trim());
        setVoiceOpen(false);
      }
    },
  });

  const openVoiceMode = () => {
    setVoiceOpen(true);
    voice.toggleVoice();
  };

  const closeVoiceMode = () => {
    voice.stopVoice();
    setVoiceOpen(false);
  };

  // Load real trending hero items
  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/tmdb", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "trending", page: 1 }),
        });
        const data = await res.json().catch(() => null);
        if (cancelled) return;
        if (res.ok && Array.isArray(data?.results)) {
          const normalizedList = data.results
            .map((r: any) => normalizeApiMovie(r))
            .filter((x: Movie | null): x is Movie => Boolean(x));
          const safe = filterSafePublicMovies(normalizedList) as Movie[];
          setTrendingItems(safe.slice(0, 5));
        }
      } catch {
        // Fallback smoothly to user library
      } finally {
        if (!cancelled) setTrendingLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Real Library buckets (all sorted consistently for "Recent")
  const watchedMovies = React.useMemo(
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

  const watchlistMovies = React.useMemo(
    () =>
      (library.movies || [])
        .filter((m) => isUnwatchedStatus(m.status))
        .sort((a, b) =>
          String(b.created_date || b.updated_date || "").localeCompare(
            String(a.created_date || a.updated_date || "")
          )
        ),
    [library.movies]
  );

  // Personalized Homepage Hero: strictly driven by the authenticated user's Watchlist
  // (never Watched or Favorites). Falls back to live trending discovery when empty.
  const isPersonalizedHero = watchlistMovies.length > 0;
  const heroPool = React.useMemo(() => {
    if (watchlistMovies.length > 0) return watchlistMovies.slice(0, 8);
    return trendingItems;
  }, [watchlistMovies, trendingItems]);

  const topWatchlistKey = watchlistMovies[0] ? getCompositeKey(watchlistMovies[0]) : "";
  const prevTopWatchlistKeyRef = React.useRef<string>("");
  React.useEffect(() => {
    if (topWatchlistKey && topWatchlistKey !== prevTopWatchlistKeyRef.current) {
      // Promote newly added Watchlist item straight to the featured hero slot
      setHeroIndex(0);
    }
    prevTopWatchlistKeyRef.current = topWatchlistKey;
  }, [topWatchlistKey]);

  React.useEffect(() => {
    if (heroPool.length === 0) {
      setHeroIndex(0);
    } else if (heroIndex >= heroPool.length) {
      setHeroIndex(0);
    }
  }, [heroPool.length, heroIndex]);

  const { enrichMovie } = useExternalRatingsMap(heroPool);
  const enrichedHeroPool = React.useMemo(
    () => heroPool.map((m) => enrichMovie(m)),
    [heroPool, enrichMovie]
  );

  const activeFilterCount =
    (filters.type !== "all" ? 1 : 0) +
    (filters.language !== "all" ? 1 : 0) +
    (filters.mood !== "all" ? 1 : 0) +
    (filters.era !== "all" ? 1 : 0) +
    (filters.minRating > 0 ? 1 : 0);

  const isSearchActive = searchQuery.trim().length > 0 || activeFilterCount > 0;

  // Auto-cycle hero spotlight intelligently without repeating the active item
  React.useEffect(() => {
    if (activeTab !== "home" || selectedDetail || isSearchActive || enrichedHeroPool.length <= 1) {
      return;
    }
    const timer = window.setInterval(() => {
      setHeroIndex((i) => (i + 1) % enrichedHeroPool.length);
    }, 7500);
    return () => window.clearInterval(timer);
  }, [activeTab, selectedDetail, isSearchActive, enrichedHeroPool.length]);

  const featuredFilm =
    enrichedHeroPool[heroIndex % Math.max(1, enrichedHeroPool.length)] || null;

  // Debounced live search & discovery
  React.useEffect(() => {
    if (!isSearchActive) {
      setSearchResults([]);
      setSearchNote(null);
      setSearchLoading(false);
      return;
    }

    let cancelled = false;
    setSearchLoading(true);
    setSearchNote(null);

    const timer = window.setTimeout(() => {
      void (async () => {
        const q = searchQuery.trim();
        const combined: Array<{ item: Movie; reason?: string }> = [];
        const seen = new Set<string>();
        let tvNote: string | null = null;

        const pushItem = (movie: Movie, reason?: string) => {
          const ck = getCompositeKey(movie);
          if (seen.has(ck)) return;
          seen.add(ck);
          combined.push({ item: movie, reason });
        };

        // 1. Local library matches first (instant & includes TV items already saved)
        if (q) {
          const ql = q.toLowerCase();
          for (const m of library.movies || []) {
            const hay = `${m.title} ${m.original_title || ""} ${m.director || ""} ${m.overview || ""}`.toLowerCase();
            if (hay.includes(ql)) {
              pushItem(m, "In your Library");
            }
          }
        }

        // 2. Live TMDB / AI vibe search (sending exact proxy parameter names like min_rating)
        try {
          let payload: Record<string, unknown> | null = null;
          if (q) {
            const wantsTv = filters.type === "tv";
            payload = wantsTv
              ? { action: "multi_search", query: q, page: 1 }
              : q.split(/\s+/).length >= 3
                ? { action: "ai_search", query: q, page: 1 }
                : { action: "search", query: q, page: 1 };
          } else {
            const genreId = filters.mood !== "all" ? MOOD_TO_GENRE_ID[filters.mood] : undefined;
            payload = {
              action: "discover",
              page: 1,
              ...(filters.language !== "all" ? { language: filters.language } : {}),
              ...(genreId ? { with_genres: String(genreId) } : {}),
              ...(filters.minRating > 0 ? { min_rating: filters.minRating } : {}),
              sort_by: "popularity.desc",
            };
          }

          let res = await fetch("/api/tmdb", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          let data = await res.json().catch(() => null);

          // Graceful fallback if multi_search requires direct TMDB credentials (503)
          if (res.status === 503 && payload.action === "multi_search") {
            tvNote =
              "Live TV search requires server TMDB credentials (TMDB_API_KEY or TMDB_READ_ACCESS_TOKEN). Showing matching saved TV series only.";
            data = { results: [] };
          } else if (filters.type === "tv" && !q) {
            tvNote =
              "Live TV discover requires server TMDB credentials. Showing TV series saved in your Library.";
          }

          if (res.ok && Array.isArray(data?.results)) {
            const reasonHint =
              typeof data?.interpretation === "string" ? data.interpretation : undefined;
            const normalizedList = data.results
              .map((r: any) => normalizeApiMovie(r))
              .filter((x: Movie | null): x is Movie => Boolean(x));
            const safe = filterSafePublicMovies(normalizedList) as Movie[];
            for (const m of safe) {
              pushItem(m, q.split(/\s+/).length >= 3 ? reasonHint : undefined);
            }
          } else if (!res.ok && data?.error && !tvNote) {
            tvNote = String(data.error);
          }
        } catch {
          tvNote = "Could not reach catalogue search right now.";
        }

        if (cancelled) return;

        // If no search query, include matching user Library items as well
        if (!q) {
          for (const m of library.movies || []) {
            pushItem(m, "In your Library");
          }
        }

        const filtered = combined.filter(
          ({ item }) => applyClientFilters([item], filters).length > 0
        );
        setSearchResults(filtered.slice(0, 24));
        setSearchNote(tvNote);
        setSearchLoading(false);
      })();
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, filters, isSearchActive, library.movies]);

  const favoriteMovies = React.useMemo(
    () =>
      (library.movies || [])
        .filter((m) => Boolean(m.is_favorite))
        .sort((a, b) =>
          String(b.updated_date || b.created_date || "").localeCompare(
            String(a.updated_date || a.created_date || "")
          )
        ),
    [library.movies]
  );

  // Real Diary built from library.activities + watched movies missing an activity record
  const diaryEntries = React.useMemo<DiaryRow[]>(() => {
    const byKey = new Map<string, Movie>();
    const byId = new Map<number, Movie>();
    for (const m of library.movies || []) {
      byKey.set(getCompositeKey(m), m);
      byId.set(Number(m.tmdb_id || m.id), m);
    }

    const rows: DiaryRow[] = [];
    const seenCounts = new Map<string, number>();
    const coveredKeys = new Set<string>();

    const watchedActivities = [...(library.activities || [])]
      .filter((a) => a.type === "watched")
      .sort((a, b) => String(a.occurred_at || "").localeCompare(String(b.occurred_at || "")));

    for (const act of watchedActivities) {
      const mt: MediaType = act.media_type === "tv" ? "tv" : "movie";
      const tid = Number(act.tmdb_id);
      if (!Number.isInteger(tid) || tid <= 0) continue;
      const ck = `${mt}:${tid}`;
      const matchMovie = byKey.get(ck) || byId.get(tid);
      const movieObj: Movie =
        matchMovie ||
        ({
          id: tid,
          tmdb_id: tid,
          media_type: mt,
          title: act.title || "Untitled",
          poster_path: act.poster_path || undefined,
          overview: "",
          release_date: "",
          status: "watched",
        } as Movie);

      const prevCount = seenCounts.get(ck) || 0;
      seenCounts.set(ck, prevCount + 1);
      coveredKeys.add(ck);

      rows.push({
        id: act.id,
        tmdbId: tid,
        mediaType: mt,
        movie: movieObj,
        dateCompleted:
          diaryDateOverrides[act.id] || formatDateIso(act.occurred_at || matchMovie?.watched_date),
        rewatchCount: prevCount,
        note: act.review || undefined,
        isActivityBacked: true,
        isLatestForMovie: false,
      });
    }

    for (const m of watchedMovies) {
      const ck = getCompositeKey(m);
      if (coveredKeys.has(ck)) continue;
      const syntheticId = `movie-log:${ck}`;
      rows.push({
        id: syntheticId,
        tmdbId: Number(m.tmdb_id || m.id),
        mediaType: getMediaType(m),
        movie: m,
        dateCompleted:
          diaryDateOverrides[syntheticId] ||
          formatDateIso(m.watched_date || m.watched_at || m.updated_date),
        rewatchCount: 0,
        note: m.review || undefined,
        isActivityBacked: false,
        isLatestForMovie: true,
      });
    }

    rows.sort((a, b) => b.dateCompleted.localeCompare(a.dateCompleted));

    // Mark only the newest entry per movie so editing older rewatch dates
    // never overwrites the movie's primary watched_date.
    const latestSeen = new Set<string>();
    for (const row of rows) {
      const ck = `${row.mediaType}:${row.tmdbId}`;
      if (!latestSeen.has(ck)) {
        latestSeen.add(ck);
        row.isLatestForMovie = true;
      }
    }

    return rows;
  }, [library.activities, library.movies, watchedMovies, diaryDateOverrides]);

  const groupedDiary = React.useMemo(() => {
    const q = librarySearch.trim().toLowerCase();
    const filtered = q
      ? diaryEntries.filter(
          (e) =>
            e.movie.title.toLowerCase().includes(q) ||
            (e.note || "").toLowerCase().includes(q)
        )
      : diaryEntries;
    const groups: Record<string, DiaryRow[]> = {};
    for (const entry of filtered) {
      const d = new Date(`${entry.dateCompleted}T00:00:00`);
      const label = Number.isNaN(d.getTime())
        ? "Undated"
        : d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
      if (!groups[label]) groups[label] = [];
      groups[label].push(entry);
    }
    return Object.entries(groups);
  }, [diaryEntries, librarySearch]);

  const visibleLibraryItems = React.useMemo(() => {
    let list =
      librarySection === "watchlist"
        ? [...watchlistMovies]
        : librarySection === "watched"
          ? [...watchedMovies]
          : [...favoriteMovies];

    if (librarySearch.trim()) {
      const q = librarySearch.trim().toLowerCase();
      list = list.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          (m.director || "").toLowerCase().includes(q)
      );
    }
    if (librarySort === "rating") {
      list.sort(
        (a, b) =>
          (getCimaRatingDisplay(b)?.numeric || 0) -
          (getCimaRatingDisplay(a)?.numeric || 0)
      );
    } else if (librarySort === "year") {
      list.sort((a, b) => (Number(getCimaYear(b)) || 0) - (Number(getCimaYear(a)) || 0));
    } else if (librarySort === "title") {
      list.sort((a, b) => a.title.localeCompare(b.title));
    }
    return list;
  }, [librarySection, watchlistMovies, watchedMovies, favoriteMovies, librarySearch, librarySort]);

  // Debounced live catalogue search inside Library so the Library search icon
  // finds both saved Library titles AND discoverable movies/series.
  React.useEffect(() => {
    const q = librarySearch.trim();
    if (activeTab !== "library" || !librarySearchOpen || q.length < 2) {
      setLibraryCatalogResults([]);
      setLibraryCatalogLoading(false);
      return;
    }

    let cancelled = false;
    setLibraryCatalogLoading(true);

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
          if (res.ok && Array.isArray(data?.results)) {
            const normalized = data.results
              .map((r: any) => normalizeApiMovie(r))
              .filter((x: Movie | null): x is Movie => Boolean(x));
            setLibraryCatalogResults((filterSafePublicMovies(normalized) as Movie[]).slice(0, 12));
          } else {
            setLibraryCatalogResults([]);
          }
        } catch {
          if (!cancelled) setLibraryCatalogResults([]);
        } finally {
          if (!cancelled) setLibraryCatalogLoading(false);
        }
      })();
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeTab, librarySearchOpen, librarySearch]);

  const openDetail = (item: Partial<Movie>, mediaType?: MediaType) => {
    const id = Number(item.tmdb_id || item.id);
    if (!Number.isInteger(id) || id <= 0) return;
    setAccountTab(null);
    setTimelineOpen(false);
    setSelectedPerson(null);
    setSelectedDetail({
      id,
      mediaType: mediaType || getMediaType(item),
      seed: item,
    });
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  };

  const openPerson = (personId: number, name?: string) => {
    if (!Number.isInteger(personId) || personId <= 0) return;
    setAccountTab(null);
    setTimelineOpen(false);
    setSelectedPerson({ id: personId, name, returnDetail: selectedDetail });
    setSelectedDetail(null);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  };

  const goHomeAndFocusSearch = () => {
    setSelectedDetail(null);
    setSelectedPerson(null);
    setAccountTab(null);
    setTimelineOpen(false);
    setActiveTab("home");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "auto" });
      window.setTimeout(() => homeSearchInputRef.current?.focus(), 60);
    }
  };

  const handleQuickWatchlist = async (e: React.MouseEvent, film: Movie) => {
    e.stopPropagation();
    const existing = (library.movies || []).find((m) => isSameMedia(m, film)) || null;
    if (existing && isWatchedStatus(existing.status)) {
      showToast("Already in Watched — Diary preserved");
      return;
    }
    const tid = Number(film.tmdb_id || film.id);
    const mt = getMediaType(film);
    if (existing && isUnwatchedStatus(existing.status)) {
      const res = await library.removeFromWatchlist(tid, mt);
      if (res.ok) showToast(`Removed ${film.title} from Watchlist`);
      else showToast(res.error || "Could not update Watchlist");
      return;
    }
    const res = await library.addToWatchlist(film);
    if (res.ok) showToast(`Saved ${film.title} to Watchlist`);
    else showToast(res.error || "Could not save to Watchlist");
  };

  const handleQuickFavorite = async (e: React.MouseEvent, film: Movie) => {
    e.stopPropagation();
    const existing = (library.movies || []).find((m) => isSameMedia(m, film)) || null;
    const wasFav = Boolean(existing?.is_favorite);
    const res = await library.toggleFavorite(film);
    if (res.ok) {
      showToast(wasFav ? `Removed ${film.title} from Favorites` : `Favorited ${film.title}`);
    } else {
      showToast(res.error || "Could not update Favorites");
    }
  };

  const handleHeroWatchlistToggle = async (film: Movie) => {
    const existing = (library.movies || []).find((m) => isSameMedia(m, film)) || null;
    if (existing && isWatchedStatus(existing.status)) {
      showToast("Already in Watched — Diary preserved");
      return;
    }
    const tid = Number(film.tmdb_id || film.id);
    const mt = getMediaType(film);
    if (existing && isUnwatchedStatus(existing.status)) {
      const res = await library.removeFromWatchlist(tid, mt);
      if (res.ok) showToast(`Removed ${film.title} from Watchlist`);
      else showToast(res.error || "Could not update Watchlist");
      return;
    }
    const res = await library.addToWatchlist(film);
    if (res.ok) showToast(`Saved ${film.title} to Watchlist`);
    else showToast(res.error || "Could not save to Watchlist");
  };

  const handleLogRewatch = async (entry: DiaryRow) => {
    await library.addActivity({
      type: entry.mediaType === "tv" ? "series_rewatched" : "rewatched",
      tmdb_id: entry.tmdbId,
      title: entry.movie.title,
      poster_path: entry.movie.poster_path,
      media_type: entry.mediaType,
      review: "Rewatch logged",
    });
    showToast(`Rewatch logged · ${entry.movie.title}`);
  };

  const handleUpdateDiaryDate = async (entry: DiaryRow, newDate: string, closeAfter = false) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate)) return;
    const nextOverrides = { ...diaryDateOverrides, [entry.id]: newDate };
    setDiaryDateOverrides(nextOverrides);
    saveDiaryDateOverrides(nextOverrides);
    // Use updateRating (not updateStatus) so editing a watch date persists watched_date
    // on the latest movie record WITHOUT pushing a duplicate "watched" Diary activity.
    if (entry.isLatestForMovie && library.movies.some((m) => isSameMedia(m, entry.movie))) {
      await library.updateRating(entry.tmdbId, undefined, undefined, newDate, entry.mediaType);
    }
    if (closeAfter) setEditingLogId(null);
    showToast("Watch date updated");
  };

  const handleProfileTap = () => {
    setProfilePulse(true);
    window.setTimeout(() => {
      setProfilePulse(false);
      setProfileOpen(true);
    }, 180);
  };

  const heroSaved = featuredFilm
    ? (library.movies || []).some(
        (m) => isSameMedia(m, featuredFilm) && isUnwatchedStatus(m.status)
      )
    : false;
  const heroWatched = featuredFilm
    ? (library.movies || []).some(
        (m) => isSameMedia(m, featuredFilm) && isWatchedStatus(m.status)
      )
    : false;

  const heroBadge = getCimaRatingDisplay(featuredFilm);

  const displayName =
    isAuthenticated && user?.display_name ? user.display_name : "Guest Cinephile";
  const handleLabel =
    isAuthenticated && user?.handle
      ? `@${user.handle.replace(/^@/, "")}`
      : "Local vault · Sign in to sync";

  const isOverlayPage = Boolean(selectedDetail || selectedPerson || accountTab || timelineOpen);

  return (
    <div className="min-h-[100dvh] w-full bg-[#08080A] cima-body antialiased text-[#F5F5F7] selection:bg-[#E0A958]/30 overflow-x-clip">
      <main
        className={
          isOverlayPage
            ? "min-h-[100dvh]"
            : "min-h-[100dvh] pb-[calc(6rem+env(safe-area-inset-bottom))]"
        }
      >
        {selectedDetail ? (
          <CimaDetailView
            tmdbId={selectedDetail.id}
            mediaType={selectedDetail.mediaType}
            seedMovie={selectedDetail.seed}
            onBack={() => setSelectedDetail(null)}
            onOpenDetail={(m, t) => openDetail(m, t)}
            onOpenPerson={openPerson}
            onToast={showToast}
          />
        ) : selectedPerson ? (
          <CimaPersonView
            personId={selectedPerson.id}
            initialName={selectedPerson.name}
            onBack={() => {
              const prev = selectedPerson.returnDetail || null;
              setSelectedPerson(null);
              if (prev) setSelectedDetail(prev);
            }}
            onGoHome={() => {
              setSelectedPerson(null);
              setSelectedDetail(null);
              setAccountTab(null);
              setActiveTab("home");
            }}
            onOpenSearch={() => setQuickSearchOpen(true)}
            onOpenProfile={() => {
              setSelectedPerson(null);
              setAccountTab("profile");
            }}
            onOpenDetail={(m, t) => openDetail(m, t)}
            onToast={showToast}
          />
        ) : timelineOpen ? (
          <CimaTimelineView
            onBack={() => {
              setTimelineOpen(false);
              if (typeof window !== "undefined" && /^\/timeline\b/.test(window.location.pathname)) {
                window.history.replaceState({}, "", "/");
              }
            }}
            onGoHome={() => {
              setTimelineOpen(false);
              setActiveTab("home");
              if (typeof window !== "undefined" && /^\/timeline\b/.test(window.location.pathname)) {
                window.history.replaceState({}, "", "/");
              }
            }}
            onOpenSearch={() => setQuickSearchOpen(true)}
            onOpenProfile={() => {
              setTimelineOpen(false);
              setAccountTab("profile");
              if (typeof window !== "undefined" && /^\/timeline\b/.test(window.location.pathname)) {
                window.history.replaceState({}, "", "/");
              }
            }}
            onOpenDetail={(m, t) => openDetail(m, t)}
          />
        ) : accountTab ? (
          <CimaAccountView
            activeTab={accountTab}
            onTabChange={setAccountTab}
            onBack={() => {
              setAccountTab(null);
              if (typeof window !== "undefined" && /^\/(settings|profile|billing)\b/.test(window.location.pathname)) {
                window.history.replaceState({}, "", "/");
              }
            }}
            onGoHome={() => {
              setAccountTab(null);
              setActiveTab("home");
              if (typeof window !== "undefined" && /^\/(settings|profile|billing)\b/.test(window.location.pathname)) {
                window.history.replaceState({}, "", "/");
              }
            }}
            onOpenSearch={() => setQuickSearchOpen(true)}
            onOpenLibrarySection={(section) => {
              setAccountTab(null);
              setLibrarySection(section);
              setActiveTab("library");
              if (typeof window !== "undefined" && /^\/(settings|profile|billing)\b/.test(window.location.pathname)) {
                window.history.replaceState({}, "", "/library");
              }
            }}
            onOpenDetail={(m) => openDetail(m)}
            autoSaveEnabled={autoSaveEnabled}
            onToggleAutoSave={handleToggleAutoSave}
            onSignIn={() => openAuthModal("signin")}
            onSignOut={() => void signOut()}
            onToast={showToast}
          />
        ) : activeTab === "home" ? (
          /* ================================================================
             PAGE 1 — HOME (RESPONSIVE, BORDERLESS, STRICTLY TWO RAILS)
             ================================================================ */
          <div className="relative">
            {/* 1. TOP HEADER */}
            <header className="absolute top-0 inset-x-0 z-20 pt-[max(1.25rem,env(safe-area-inset-top))]">
              <div className="max-w-[1200px] mx-auto px-5 md:px-10 flex items-center justify-between">
                <CimaBrandLogo size="md" />

                <button
                  type="button"
                  onClick={handleProfileTap}
                  className={`relative w-9 h-9 rounded-full bg-[#1B1B21]/90 hover:bg-[#24242C] backdrop-blur-md flex items-center justify-center text-[#F5F5F7] transition-all duration-200 cursor-pointer ${
                    profilePulse ? "scale-90" : "scale-100"
                  }`}
                  aria-label="Profile"
                >
                  {profilePulse && (
                    <span className="absolute inset-0 rounded-full bg-[#E0A958]/25 animate-ping" />
                  )}
                  <ProfileNavIcon />
                </button>
              </div>
            </header>

            {/* 2. FULL-BLEED CINEMATIC HERO (PERSONALIZED WATCHLIST → TRENDING FALLBACK) */}
            <section className="relative w-full h-[375px] sm:h-[410px] md:h-[465px] lg:h-[505px] overflow-hidden bg-[#08080A]">
              {featuredFilm ? (
                <>
                  <div
                    onClick={() => openDetail(featuredFilm)}
                    className="w-full h-full cursor-pointer"
                  >
                    <div
                      key={getCompositeKey(featuredFilm)}
                      className="w-full h-full cima-ambient-hero transition-opacity duration-500"
                    >
                      <CimaArtwork item={featuredFilm} variant="backdrop" />
                    </div>
                    <div className="absolute inset-0 bg-gradient-to-b from-[#08080A]/60 via-[#08080A]/25 to-[#08080A]" />
                    <div className="hidden lg:block absolute inset-0 bg-gradient-to-r from-[#08080A]/85 via-[#08080A]/30 to-[#08080A]/70 pointer-events-none" />
                  </div>

                  <div className="absolute bottom-5 md:bottom-8 inset-x-0 z-10">
                    <div className="max-w-[1200px] mx-auto px-5 md:px-10">
                      <div className="flex flex-wrap items-center gap-2 text-[12px] md:text-[13px] text-[#E0A958] font-medium tabular-nums">
                        {isPersonalizedHero && (
                          <>
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#1B1B21]/90 text-[#E0A958] text-[10.5px] font-semibold tracking-wide uppercase">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#E0A958]" />
                              From Your Watchlist
                            </span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span>{getMediaType(featuredFilm) === "tv" ? "TV Series" : "Movie"}</span>
                        {getCimaYear(featuredFilm) && (
                          <>
                            <span>·</span>
                            <span>{getCimaYear(featuredFilm)}</span>
                          </>
                        )}
                        <span>·</span>
                        <span>{getCimaLanguageLabel(featuredFilm.original_language)}</span>
                        {heroBadge && (
                          <>
                            <span>·</span>
                            <span>
                              {heroBadge.source} {heroBadge.value}
                            </span>
                          </>
                        )}
                      </div>

                      <h1
                        onClick={() => openDetail(featuredFilm)}
                        className="cima-display text-[29px] sm:text-[34px] md:text-[46px] font-semibold leading-[1.06] text-[#F5F5F7] mt-1.5 cursor-pointer line-clamp-2 max-w-2xl"
                      >
                        {featuredFilm.title}
                      </h1>

                      {featuredFilm.overview && (
                        <p className="text-[12.5px] md:text-[14px] text-[#F5F5F7]/78 leading-snug line-clamp-2 max-w-xl mt-1.5">
                          {featuredFilm.overview}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {getCimaMoodTags(featuredFilm, 3).map((tag) => (
                          <span
                            key={tag}
                            className="px-2.5 py-0.5 rounded-full bg-[#1B1B21]/85 text-[11px] md:text-[12px] font-medium text-[#F5F5F7]/90"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => openDetail(featuredFilm)}
                            className="px-4 md:px-5 py-2 md:py-2.5 rounded-full bg-[#F5F5F7] text-[#08080A] text-[12.5px] md:text-[13px] font-semibold active:scale-95 transition-transform cursor-pointer"
                          >
                            View Details
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleHeroWatchlistToggle(featuredFilm)}
                            aria-label={heroSaved ? "Remove from Watchlist" : heroWatched ? "Watched" : "Add to Watchlist"}
                            className="px-4 md:px-5 py-2 md:py-2.5 rounded-full bg-[#1B1B21]/90 hover:bg-[#24242C] backdrop-blur-md text-[#F5F5F7] text-[12.5px] md:text-[13px] font-medium flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                          >
                            {heroSaved ? (
                              <>
                                <X className="w-3.5 h-3.5 text-[#E0A958]" />
                                <span className="text-[#E0A958]">Remove from Watchlist</span>
                              </>
                            ) : heroWatched ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-[#E0A958]" />
                                <span className="text-[#E0A958]">Watched</span>
                              </>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5" />
                                <span>Watchlist</span>
                              </>
                            )}
                          </button>
                        </div>

                        {enrichedHeroPool.length > 1 && (
                          <div className="flex items-center gap-1.5">
                            {enrichedHeroPool.map((item, idx) => (
                              <button
                                key={getCompositeKey(item)}
                                type="button"
                                onClick={() => setHeroIndex(idx)}
                                aria-label={`Featured ${idx + 1}: ${item.title}`}
                                className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                                  heroIndex === idx ? "w-5 bg-[#E0A958]" : "w-1.5 bg-[#F5F5F7]/30"
                                }`}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="w-full h-full flex flex-col justify-end bg-gradient-to-b from-[#121216] to-[#08080A]">
                  <div className="max-w-[1200px] w-full mx-auto px-5 md:px-10 pb-8">
                    <p className="text-[12px] text-[#E0A958] font-medium">
                      {trendingLoaded ? "Personal Cinema Vault" : "Loading featured cinema…"}
                    </p>
                    <h1 className="cima-display text-[30px] md:text-[42px] font-semibold leading-[1.1] text-[#F5F5F7] mt-1">
                      Discover something unforgettable.
                    </h1>
                    <p className="text-[13px] md:text-[14.5px] text-[#A1A1AA] mt-2">
                      Search a movie or share any link directly to CIMA.
                    </p>
                  </div>
                </div>
              )}
            </section>

            {/* 3. COMPACT FLOATING SEARCH BAR (CENTERED ON DESKTOP) */}
            <section className="max-w-[1200px] mx-auto px-5 md:px-10 mt-3 md:mt-4">
              <div
                className={`mx-auto h-[38px] md:h-[42px] rounded-full bg-[#16161C] flex items-center px-3 md:px-3.5 gap-2 transition-all duration-300 ease-out max-w-[460px] ${
                  searchFocused
                    ? "w-full -translate-y-0.5 bg-[#1B1B21] shadow-[0_8px_22px_rgba(224,169,88,0.14)]"
                    : "w-full md:w-[92%] shadow-[0_6px_18px_rgba(0,0,0,0.4)]"
                }`}
              >
                <Search
                  className={`w-3.5 h-3.5 shrink-0 transition-colors duration-200 ${
                    searchFocused ? "text-[#E0A958]" : "text-[#A1A1AA]"
                  }`}
                />
                <input
                  ref={homeSearchInputRef}
                  type="text"
                  value={searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setSearchFocused(false)}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search or describe a story..."
                  className="flex-1 bg-transparent text-[12.5px] md:text-[13px] text-[#F5F5F7] placeholder-[#6E6E78] focus:outline-none min-w-0"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="p-0.5 text-[#A1A1AA] hover:text-[#F5F5F7] cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={openVoiceMode}
                  className="w-7 h-7 rounded-full bg-[#24242C] hover:bg-[#2C2C36] flex items-center justify-center text-[#E0A958] active:scale-95 transition-all shrink-0 cursor-pointer"
                  aria-label="Voice Search"
                >
                  <Mic className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setFilterOpen(true)}
                  className="relative w-7 h-7 rounded-full bg-[#24242C] hover:bg-[#2C2C36] flex items-center justify-center text-[#F5F5F7] active:scale-95 transition-all shrink-0 cursor-pointer"
                  aria-label="Filter"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  {activeFilterCount > 0 && (
                    <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#E0A958]" />
                  )}
                </button>
              </div>
            </section>

            {/* 4. INTELLIGENT SEARCH RESULTS OR STRICTLY TWO HOME RAILS */}
            {isSearchActive ? (
              <section className="max-w-[1200px] mx-auto px-5 md:px-10 mt-6 md:mt-8 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="cima-display text-[18px] md:text-[22px] font-semibold text-[#F5F5F7]">
                    Results ({searchResults.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setFilters(DEFAULT_CIMA_FILTERS);
                    }}
                    className="text-[12.5px] text-[#E0A958] font-medium cursor-pointer"
                  >
                    Clear
                  </button>
                </div>

                {searchNote && (
                  <p className="px-4 py-3 rounded-2xl bg-[#121216] text-[12.5px] text-[#A1A1AA]">
                    {searchNote}
                  </p>
                )}

                {searchLoading ? (
                  <div className="p-8 rounded-2xl bg-[#121216] flex items-center justify-center gap-2 text-[13px] text-[#A1A1AA]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#E0A958]" />
                    <span>Searching cinema…</span>
                  </div>
                ) : searchResults.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-[#121216] text-center">
                    <p className="text-[15px] font-medium text-[#F5F5F7]">No matches found</p>
                    <p className="text-[13px] text-[#A1A1AA] mt-1">
                      Try describing a mood, ending, or language.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {searchResults.map(({ item, reason }) => {
                      const badge = getCimaRatingDisplay(item);
                      const existingMatch =
                        (library.movies || []).find((m) => isSameMedia(m, item)) || null;
                      const inWl = existingMatch ? isUnwatchedStatus(existingMatch.status) : false;
                      const isFav = Boolean(existingMatch?.is_favorite);
                      return (
                        <div
                          key={getCompositeKey(item)}
                          role="button"
                          tabIndex={0}
                          onClick={() => openDetail(item)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              openDetail(item);
                            }
                          }}
                          className="group p-3 rounded-2xl bg-[#121216] hover:bg-[#1B1B21] flex gap-3.5 text-left cursor-pointer active:scale-[0.99] transition-all min-w-0 focus:outline-none"
                        >
                          <div className="relative w-[76px] aspect-[2/3] rounded-xl overflow-hidden shrink-0 bg-[#08080A]">
                            <CimaArtwork item={item} variant="poster" />
                            <CimaPosterQuickActions
                              compact
                              inWatchlist={inWl}
                              isFavorite={isFav}
                              onToggleWatchlist={(e) => void handleQuickWatchlist(e, item)}
                              onToggleFavorite={(e) => void handleQuickFavorite(e, item)}
                            />
                          </div>
                          <div className="flex-1 min-w-0 flex flex-col justify-center">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="cima-display text-[17px] font-semibold text-[#F5F5F7] truncate">
                                {item.title}
                              </h3>
                              {badge && (
                                <span className="text-[11px] font-medium text-[#E0A958] shrink-0 tabular-nums">
                                  {badge.source} {badge.value}
                                </span>
                              )}
                            </div>
                            <p className="text-[12px] text-[#A1A1AA] mt-0.5 truncate">
                              {[
                                getCimaYear(item),
                                getCimaLanguageLabel(item.original_language),
                                item.director,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                            {reason && (
                              <p className="text-[12px] text-[#F5F5F7]/80 mt-2 leading-snug line-clamp-2">
                                {reason}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            ) : (
              <div className="max-w-[1200px] mx-auto px-5 md:px-10 mt-6 md:mt-9 space-y-6 md:space-y-9">
                {/* RAIL 1: RECENTLY WATCHED */}
                <section>
                  <div className="flex items-baseline justify-between mb-3">
                    <h2 className="cima-display text-[18px] md:text-[21px] font-semibold text-[#F5F5F7]">
                      Recently Watched
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab("library");
                        setLibrarySection("watched");
                      }}
                      className="text-[12.5px] text-[#A1A1AA] hover:text-[#E0A958] transition-colors cursor-pointer"
                    >
                      See all
                    </button>
                  </div>
                  {watchedMovies.length === 0 ? (
                    <div className="p-4 rounded-2xl bg-[#121216] text-[12.5px] md:text-[13.5px] text-[#A1A1AA]">
                      Films you mark as watched appear here automatically.
                    </div>
                  ) : (
                    <div className="flex gap-3.5 md:gap-5 overflow-x-auto no-scrollbar pb-1">
                      {watchedMovies.slice(0, 12).map((item) => {
                        const badge = getCimaRatingDisplay(item);
                        return (
                          <div
                            key={getCompositeKey(item)}
                            role="button"
                            tabIndex={0}
                            onClick={() => openDetail(item)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                openDetail(item);
                              }
                            }}
                            className="group w-[116px] sm:w-[132px] md:w-[152px] lg:w-[164px] shrink-0 text-left active:scale-[0.98] transition-transform cursor-pointer focus:outline-none"
                          >
                            <div className="relative aspect-[2/3] w-full rounded-2xl overflow-hidden bg-[#121216]">
                              <CimaArtwork item={item} variant="poster" />
                              <CimaPosterQuickActions
                                compact
                                inWatchlist={isUnwatchedStatus(item.status)}
                                isFavorite={Boolean(item.is_favorite)}
                                onToggleWatchlist={(e) => void handleQuickWatchlist(e, item)}
                                onToggleFavorite={(e) => void handleQuickFavorite(e, item)}
                              />
                            </div>
                            <p className="text-[13px] font-medium text-[#F5F5F7] truncate mt-2">
                              {item.title}
                            </p>
                            <p className="text-[11.5px] text-[#A1A1AA] mt-0.5 tabular-nums truncate">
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

                {/* RAIL 2: RECENTLY ADDED */}
                <section>
                  <div className="flex items-baseline justify-between mb-3">
                    <h2 className="cima-display text-[18px] md:text-[21px] font-semibold text-[#F5F5F7]">
                      Recently Added
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab("library");
                        setLibrarySection("watchlist");
                      }}
                      className="text-[12.5px] text-[#A1A1AA] hover:text-[#E0A958] transition-colors cursor-pointer"
                    >
                      See all
                    </button>
                  </div>
                  {watchlistMovies.length === 0 ? (
                    <div className="p-4 rounded-2xl bg-[#121216] text-[12.5px] md:text-[13.5px] text-[#A1A1AA] flex items-center justify-between gap-3">
                      <span>Save a film or share a Reel to build your queue.</span>
                      <Link
                        href="/share-target"
                        className="text-[#E0A958] font-medium shrink-0"
                      >
                        Share
                      </Link>
                    </div>
                  ) : (
                    <div className="flex gap-3.5 md:gap-5 overflow-x-auto no-scrollbar pb-1">
                      {watchlistMovies.slice(0, 12).map((item) => {
                        const badge = getCimaRatingDisplay(item);
                        return (
                          <div
                            key={getCompositeKey(item)}
                            role="button"
                            tabIndex={0}
                            onClick={() => openDetail(item)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                openDetail(item);
                              }
                            }}
                            className="group w-[116px] sm:w-[132px] md:w-[152px] lg:w-[164px] shrink-0 text-left active:scale-[0.98] transition-transform cursor-pointer focus:outline-none"
                          >
                            <div className="relative aspect-[2/3] w-full rounded-2xl overflow-hidden bg-[#121216]">
                              <CimaArtwork item={item} variant="poster" />
                              <CimaPosterQuickActions
                                compact
                                inWatchlist={isUnwatchedStatus(item.status)}
                                isFavorite={Boolean(item.is_favorite)}
                                onToggleWatchlist={(e) => void handleQuickWatchlist(e, item)}
                                onToggleFavorite={(e) => void handleQuickFavorite(e, item)}
                              />
                            </div>
                            <p className="text-[13px] font-medium text-[#F5F5F7] truncate mt-2">
                              {item.title}
                            </p>
                            <p className="text-[11.5px] text-[#A1A1AA] mt-0.5 tabular-nums truncate">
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
              </div>
            )}
          </div>
        ) : (
          /* ================================================================
             PAGE 2 — LIBRARY (Watchlist, Watched, Favorites, Diary)
             ================================================================ */
          <div className="max-w-[1200px] mx-auto pt-[max(2rem,env(safe-area-inset-top))] md:pt-10 px-5 md:px-10 space-y-5 md:space-y-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <h1 className="cima-display text-[28px] md:text-[34px] font-semibold text-[#F5F5F7] leading-none">
                  Library
                </h1>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLibrarySearchOpen((v) => !v)}
                  className="w-10 h-10 rounded-full bg-[#121216] hover:bg-[#1B1B21] flex items-center justify-center text-[#F5F5F7] cursor-pointer transition-colors"
                  aria-label="Search Library"
                >
                  <Search className="w-4 h-4" />
                </button>
                {librarySection !== "diary" && (
                  <button
                    type="button"
                    onClick={() =>
                      setLibraryViewMode((m) => (m === "grid" ? "list" : "grid"))
                    }
                    className="w-10 h-10 rounded-full bg-[#121216] hover:bg-[#1B1B21] flex items-center justify-center text-[#F5F5F7] cursor-pointer transition-colors"
                    aria-label="Toggle View"
                  >
                    {libraryViewMode === "grid" ? (
                      <List className="w-4 h-4" />
                    ) : (
                      <Grid className="w-4 h-4" />
                    )}
                  </button>
                )}
              </div>
            </div>

            {librarySearchOpen && (
              <div className="h-[40px] max-w-[440px] rounded-full bg-[#121216] flex items-center px-3.5 gap-2">
                <Search className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" />
                <input
                  type="text"
                  value={librarySearch}
                  onChange={(e) => setLibrarySearch(e.target.value)}
                  placeholder="Search Library or discover movies…"
                  className="flex-1 bg-transparent text-[13px] text-[#F5F5F7] placeholder-[#6E6E78] focus:outline-none min-w-0"
                  autoFocus
                />
                {librarySearch && (
                  <button
                    type="button"
                    onClick={() => setLibrarySearch("")}
                    className="text-[#A1A1AA] hover:text-[#F5F5F7] cursor-pointer"
                    aria-label="Clear library search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              {/* 4 Borderless Pill Tabs */}
              <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-[#121216] md:w-[460px]">
                {(
                  [
                    { id: "watchlist", label: "Watchlist" },
                    { id: "watched", label: "Watched" },
                    { id: "favorites", label: "Favorites" },
                    { id: "diary", label: "Diary" },
                  ] as const
                ).map((seg) => (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => setLibrarySection(seg.id)}
                    className={`py-2 rounded-xl text-[12px] md:text-[12.5px] font-medium transition-colors cursor-pointer ${
                      librarySection === seg.id
                        ? "bg-[#24242C] text-[#F5F5F7]"
                        : "text-[#A1A1AA] hover:text-[#F5F5F7]"
                    }`}
                  >
                    {seg.label}
                  </button>
                ))}
              </div>

              {/* Sort Pills */}
              {librarySection !== "diary" && (
                <div className="flex gap-2 overflow-x-auto no-scrollbar">
                  {(
                    [
                      { id: "recent", label: "Recent" },
                      { id: "rating", label: "Top Rated" },
                      { id: "year", label: "Newest" },
                      { id: "title", label: "A–Z" },
                    ] as const
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setLibrarySort(s.id)}
                      className={`px-3.5 py-1.5 rounded-full text-[11.5px] md:text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        librarySort === s.id
                          ? "bg-[#24242C] text-[#E0A958]"
                          : "bg-[#121216] text-[#A1A1AA] hover:text-[#F5F5F7]"
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* DIARY VIEW */}
            {librarySection === "diary" ? (
              groupedDiary.length === 0 ? (
                <div className="p-8 rounded-2xl bg-[#121216] text-center max-w-[540px]">
                  <p className="text-[15px] font-medium text-[#F5F5F7]">No diary logs yet</p>
                  <p className="text-[13px] text-[#A1A1AA] mt-1">
                    Mark a film or episode watched to build your viewing diary.
                  </p>
                </div>
              ) : (
                <div className="space-y-6 max-w-[780px]">
                  {groupedDiary.map(([monthYear, entries]) => (
                    <div key={monthYear} className="space-y-3">
                      <h3 className="cima-display text-[17px] md:text-[19px] font-semibold text-[#E0A958]">
                        {monthYear}
                      </h3>
                      <div className="space-y-2.5">
                        {entries.map((entry) => {
                          const day = entry.dateCompleted?.split("-")[2] || "--";
                          return (
                            <div
                              key={entry.id}
                              className="p-3.5 rounded-2xl bg-[#121216] flex items-start gap-3.5"
                            >
                              <div className="w-10 text-center pt-1 shrink-0">
                                <span className="cima-display text-[18px] font-semibold text-[#F5F5F7] block leading-none tabular-nums">
                                  {day}
                                </span>
                                <span className="text-[9.5px] text-[#6E6E78] uppercase font-medium">
                                  {entry.rewatchCount > 0 ? `RW×${entry.rewatchCount}` : "LOG"}
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={() => openDetail(entry.movie, entry.mediaType)}
                                className="w-12 aspect-[2/3] rounded-xl overflow-hidden shrink-0 bg-[#08080A] cursor-pointer"
                              >
                                <CimaArtwork item={entry.movie} variant="poster" />
                              </button>

                              <div className="flex-1 min-w-0">
                                <div className="flex items-start justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() => openDetail(entry.movie, entry.mediaType)}
                                    className="text-left min-w-0 cursor-pointer"
                                  >
                                    <h4 className="text-[14.5px] font-medium text-[#F5F5F7] leading-snug truncate">
                                      {entry.movie.title}
                                    </h4>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleLogRewatch(entry)}
                                    className="p-1.5 rounded-full bg-[#1B1B21] text-[#A1A1AA] hover:text-[#E0A958] shrink-0 cursor-pointer"
                                    aria-label="Log Rewatch"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                {entry.note && (
                                  <p className="text-[12.5px] text-[#A1A1AA] mt-1 leading-relaxed line-clamp-2">
                                    {entry.note}
                                  </p>
                                )}

                                <div className="mt-2">
                                  {editingLogId === entry.id ? (
                                    <input
                                      type="date"
                                      value={entry.dateCompleted}
                                      onChange={(e) =>
                                        void handleUpdateDiaryDate(entry, e.target.value, false)
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter" || e.key === "Escape") {
                                          setEditingLogId(null);
                                        }
                                      }}
                                      onBlur={() => setEditingLogId(null)}
                                      autoFocus
                                      className="bg-[#1B1B21] rounded-lg px-2 py-1 text-[12px] text-[#F5F5F7] focus:outline-none focus:ring-1 focus:ring-[#E0A958]/50"
                                    />
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setEditingLogId(entry.id)}
                                      className="inline-flex items-center gap-1.5 text-[11.5px] text-[#6E6E78] hover:text-[#E0A958] cursor-pointer tabular-nums"
                                    >
                                      <Calendar className="w-3 h-3" />
                                      <span>{entry.dateCompleted}</span>
                                      <Edit3 className="w-2.5 h-2.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : visibleLibraryItems.length === 0 ? (
              <div className="p-8 rounded-2xl bg-[#121216] text-center max-w-[540px]">
                <p className="text-[15px] font-medium text-[#F5F5F7]">
                  Nothing in {librarySection} yet
                </p>
                <p className="text-[13px] text-[#A1A1AA] mt-1">
                  {librarySection === "watchlist"
                    ? "Discover a title on Home or share any link directly to CIMA."
                    : "Update a movie from its Details view to see it here."}
                </p>
              </div>
            ) : libraryViewMode === "grid" ? (
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3 md:gap-5">
                {visibleLibraryItems.map((item) => {
                  const badge = getCimaRatingDisplay(item);
                  return (
                    <div
                      key={getCompositeKey(item)}
                      role="button"
                      tabIndex={0}
                      onClick={() => openDetail(item)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          openDetail(item);
                        }
                      }}
                      className="group text-left active:scale-[0.98] transition-transform cursor-pointer min-w-0 focus:outline-none"
                    >
                      <div className="relative aspect-[2/3] w-full rounded-2xl overflow-hidden bg-[#121216]">
                        <CimaArtwork item={item} variant="poster" />
                        <CimaPosterQuickActions
                          compact
                          inWatchlist={isUnwatchedStatus(item.status)}
                          isFavorite={Boolean(item.is_favorite)}
                          onToggleWatchlist={(e) => void handleQuickWatchlist(e, item)}
                          onToggleFavorite={(e) => void handleQuickFavorite(e, item)}
                        />
                      </div>
                      <p className="text-[12.5px] md:text-[13px] font-medium text-[#F5F5F7] truncate mt-1.5">
                        {item.title}
                      </p>
                      {badge && (
                        <p className="text-[11px] text-[#A1A1AA] tabular-nums">
                          {badge.source} {badge.value}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {visibleLibraryItems.map((item) => {
                  const badge = getCimaRatingDisplay(item);
                  return (
                    <button
                      key={getCompositeKey(item)}
                      type="button"
                      onClick={() => openDetail(item)}
                      className="p-3 rounded-2xl bg-[#121216] hover:bg-[#1B1B21] flex items-center gap-3.5 text-left cursor-pointer transition-colors min-w-0"
                    >
                      <div className="w-12 aspect-[2/3] rounded-xl overflow-hidden shrink-0 bg-[#08080A]">
                        <CimaArtwork item={item} variant="poster" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-[14.5px] font-medium text-[#F5F5F7] truncate">
                          {item.title}
                        </h4>
                        <p className="text-[12px] text-[#A1A1AA] truncate">
                          {[
                            getCimaYear(item),
                            getCimaLanguageLabel(item.original_language),
                            item.director,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {badge && (
                          <span className="text-[11.5px] font-medium text-[#E0A958] tabular-nums mr-1">
                            {badge.source} {badge.value}
                          </span>
                        )}
                        <span
                          role="button"
                          tabIndex={0}
                          aria-label={
                            isUnwatchedStatus(item.status)
                              ? "Remove from Watchlist"
                              : "Add to Watchlist"
                          }
                          onClick={(e) => void handleQuickWatchlist(e, item)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              void handleQuickWatchlist(e as unknown as React.MouseEvent, item);
                            }
                          }}
                          className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                            isUnwatchedStatus(item.status)
                              ? "bg-[#E0A958] text-[#08080A]"
                              : "bg-[#1B1B21] text-[#A1A1AA] hover:text-[#F5F5F7]"
                          }`}
                        >
                          <Bookmark
                            className={`w-3.5 h-3.5 ${
                              isUnwatchedStatus(item.status) ? "fill-[#08080A]" : ""
                            }`}
                          />
                        </span>
                        <span
                          role="button"
                          tabIndex={0}
                          aria-label={
                            item.is_favorite ? "Remove from Favorites" : "Add to Favorites"
                          }
                          onClick={(e) => void handleQuickFavorite(e, item)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              void handleQuickFavorite(e as unknown as React.MouseEvent, item);
                            }
                          }}
                          className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                            item.is_favorite
                              ? "bg-[#E0A958] text-[#08080A]"
                              : "bg-[#1B1B21] text-[#A1A1AA] hover:text-[#F5F5F7]"
                          }`}
                        >
                          <Heart
                            className={`w-3.5 h-3.5 ${
                              item.is_favorite ? "fill-[#08080A]" : ""
                            }`}
                          />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Live catalogue search results directly inside Library */}
            {librarySearchOpen && librarySearch.trim().length >= 2 && (
              <section className="pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="cima-display text-[16px] md:text-[18px] font-semibold text-[#F5F5F7]">
                    From Catalogue
                  </h2>
                  {libraryCatalogLoading && (
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#A1A1AA]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E0A958]" />
                      Searching…
                    </span>
                  )}
                </div>

                {!libraryCatalogLoading && libraryCatalogResults.length === 0 ? (
                  <p className="text-[12.5px] text-[#A1A1AA]">
                    No additional catalogue matches for “{librarySearch.trim()}”.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3 md:gap-4">
                    {libraryCatalogResults.map((item) => {
                      const badge = getCimaRatingDisplay(item);
                      const existingMatch =
                        (library.movies || []).find((m) => isSameMedia(m, item)) || null;
                      const inWl = existingMatch ? isUnwatchedStatus(existingMatch.status) : false;
                      const isFav = Boolean(existingMatch?.is_favorite);
                      return (
                        <div
                          key={`cat:${getCompositeKey(item)}`}
                          role="button"
                          tabIndex={0}
                          onClick={() => openDetail(item)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              openDetail(item);
                            }
                          }}
                          className="group text-left active:scale-[0.98] transition-transform cursor-pointer min-w-0 focus:outline-none"
                        >
                          <div className="relative aspect-[2/3] w-full rounded-2xl overflow-hidden bg-[#121216]">
                            <CimaArtwork item={item} variant="poster" />
                            <CimaPosterQuickActions
                              compact
                              inWatchlist={inWl}
                              isFavorite={isFav}
                              onToggleWatchlist={(e) => void handleQuickWatchlist(e, item)}
                              onToggleFavorite={(e) => void handleQuickFavorite(e, item)}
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
        )}
      </main>

      {/* Bottom fade scrim so scrolling content clears the floating dock cleanly */}
      {!isOverlayPage && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed bottom-0 inset-x-0 h-20 bg-gradient-to-t from-[#08080A] via-[#08080A]/80 to-transparent z-20"
        />
      )}

      {/* ==================================================================
          COMPACT FLOATING BORDERLESS BOTTOM DOCK (HOME & LIBRARY)
         ================================================================== */}
      {!isOverlayPage && (
        <nav
          aria-label="Primary Navigation"
          className="fixed bottom-[calc(0.85rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-30"
        >
          <div className="flex items-center gap-1 p-1 rounded-full bg-[#141419]/95 backdrop-blur-md shadow-[0_12px_28px_rgba(0,0,0,0.7)]">
            <button
              type="button"
              onClick={() => setActiveTab("home")}
              className={`px-4 py-1.5 rounded-full flex items-center gap-1.5 text-[11.5px] font-medium transition-all duration-200 cursor-pointer ${
                activeTab === "home"
                  ? "bg-[#F5F5F7] text-[#08080A]"
                  : "text-[#A1A1AA] hover:text-[#F5F5F7]"
              }`}
            >
              <HomeNavIcon active={activeTab === "home"} />
              <span>Home</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("library")}
              className={`px-4 py-1.5 rounded-full flex items-center gap-1.5 text-[11.5px] font-medium transition-all duration-200 cursor-pointer ${
                activeTab === "library"
                  ? "bg-[#F5F5F7] text-[#08080A]"
                  : "text-[#A1A1AA] hover:text-[#F5F5F7]"
              }`}
            >
              <LibraryNavIcon active={activeTab === "library"} />
              <span>Library</span>
            </button>
          </div>
        </nav>
      )}

      {/* Voice Discovery Overlay */}
      <VoiceDiscoveryOverlay
        isOpen={voiceOpen}
        isListening={voice.isListening}
        statusText={voice.voiceError || voice.voiceStatusText}
        onClose={closeVoiceMode}
        onPickPrompt={(prompt) => {
          voice.stopVoice();
          setSearchQuery(prompt);
          setVoiceOpen(false);
        }}
      />

      {/* Filter Bottom Sheet / Desktop Modal */}
      <FilterBottomSheet
        isOpen={filterOpen}
        filters={filters}
        onChange={setFilters}
        onReset={() => setFilters(DEFAULT_CIMA_FILTERS)}
        onApply={() => setFilterOpen(false)}
        onClose={() => setFilterOpen(false)}
      />

      {/* Profile Slide-Up Sheet / Desktop Modal */}
      <ProfileBottomSheet
        isOpen={profileOpen}
        displayName={displayName}
        handleLabel={handleLabel}
        isAuthenticated={isAuthenticated}
        counts={{
          watched: watchedMovies.length,
          watchlist: watchlistMovies.length,
          favorites: favoriteMovies.length,
          diary: diaryEntries.length,
        }}
        autoSaveEnabled={autoSaveEnabled}
        onToggleAutoSave={handleToggleAutoSave}
        onOpenAccount={(tab) => {
          setSelectedDetail(null);
          setSelectedPerson(null);
          setTimelineOpen(false);
          setAccountTab(tab);
          if (typeof window !== "undefined") {
            window.scrollTo({ top: 0, behavior: "auto" });
          }
        }}
        onOpenTimeline={() => {
          setSelectedDetail(null);
          setSelectedPerson(null);
          setAccountTab(null);
          setTimelineOpen(true);
          if (typeof window !== "undefined") {
            window.scrollTo({ top: 0, behavior: "auto" });
          }
        }}
        onSignIn={() => {
          setProfileOpen(false);
          openAuthModal("signin");
        }}
        onSignOut={() => {
          setProfileOpen(false);
          void signOut();
        }}
        onClose={() => setProfileOpen(false)}
      />

      {/* In-place Quick Search Modal (used from Settings, Profile, Plans, and Person views) */}
      <CimaQuickSearchModal
        isOpen={quickSearchOpen}
        libraryMovies={library.movies || []}
        onClose={() => setQuickSearchOpen(false)}
        onSelectMovie={(m, t) => openDetail(m, t)}
        onToggleWatchlist={(e, m) => void handleQuickWatchlist(e, m)}
        onToggleFavorite={(e, m) => void handleQuickFavorite(e, m)}
      />

      {/* Subtle Borderless Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#1B1B21]/95 backdrop-blur-md text-[12px] font-medium text-[#F5F5F7] shadow-xl whitespace-nowrap max-w-[90vw] truncate"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
