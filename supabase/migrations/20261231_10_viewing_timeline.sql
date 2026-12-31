-- ==============================================================================
-- CIMA: MIGRATION 10 - COMPLETE VIEWING TIMELINE (MOVIES & TV EPISODES)
-- ==============================================================================
-- Idempotent, strictly additive migration applied ONLY to CIMA Supabase project.
-- 1. Preserves all existing rows, Watchlist, Watched, Favorites, and RLS policies.
-- 2. Widens chk_movie_activities_type (NOT VALID) for full movie + TV events.
-- 3. Adds nullable structured columns for deduplication and TV episode metadata.
-- 4. Adds partial unique dedupe index (user_id, client_event_id) and timeline indexes.
-- ==============================================================================

-- 1. Additive structured columns on public.movie_activities
ALTER TABLE public.movie_activities
  ADD COLUMN IF NOT EXISTS client_event_id TEXT;

ALTER TABLE public.movie_activities
  ADD COLUMN IF NOT EXISTS season_number INTEGER;

ALTER TABLE public.movie_activities
  ADD COLUMN IF NOT EXISTS episode_id INTEGER;

ALTER TABLE public.movie_activities
  ADD COLUMN IF NOT EXISTS episode_number INTEGER;

ALTER TABLE public.movie_activities
  ADD COLUMN IF NOT EXISTS episode_title TEXT;

-- 2. Widen activity_type CHECK constraint non-destructively
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_movie_activities_type'
  ) THEN
    ALTER TABLE public.movie_activities
      DROP CONSTRAINT chk_movie_activities_type;
  END IF;

  ALTER TABLE public.movie_activities
    ADD CONSTRAINT chk_movie_activities_type
    CHECK (
      activity_type IN (
        'viewed',
        'added',
        'removed_from_watchlist',
        'watched',
        'rewatched',
        'series_started',
        'episode_watched',
        'season_completed',
        'series_completed',
        'series_rewatched',
        'favorited',
        'rated',
        'reviewed',
        'collected',
        'created_collection',
        'captured',
        'imported'
      )
    )
    NOT VALID;
END $$;

-- 3. Deduplication & query indexes
CREATE UNIQUE INDEX IF NOT EXISTS uq_movie_activities_user_client_event
  ON public.movie_activities(user_id, client_event_id)
  WHERE client_event_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_movie_activities_user_media_timeline
  ON public.movie_activities(user_id, media_type, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_movie_activities_user_series_ep
  ON public.movie_activities(user_id, tmdb_id, season_number, episode_number)
  WHERE media_type = 'tv';

-- 4. Ensure Row Level Security remains enabled (existing policies stay intact)
ALTER TABLE public.movie_activities ENABLE ROW LEVEL SECURITY;
