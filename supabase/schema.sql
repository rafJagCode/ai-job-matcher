BEGIN;

CREATE TABLE IF NOT EXISTS public.offers (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  external_id TEXT NOT NULL,
  source TEXT NOT NULL,
  url TEXT NOT NULL,
  title TEXT NOT NULL,
  company TEXT NOT NULL,
  company_logo_url TEXT,
  description TEXT NOT NULL DEFAULT '',
  locations JSONB NOT NULL DEFAULT '[]'::jsonb,
  work_mode TEXT NOT NULL,
  categories JSONB NOT NULL DEFAULT '[]'::jsonb,
  experience_levels JSONB NOT NULL DEFAULT '[]'::jsonb,
  employment_types JSONB NOT NULL DEFAULT '[]'::jsonb,
  salaries JSONB NOT NULL DEFAULT '[]'::jsonb,
  salary_monthly_min DOUBLE PRECISION,
  salary_monthly_max DOUBLE PRECISION,
  salary_currency TEXT,
  skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  languages JSONB NOT NULL DEFAULT '[]'::jsonb,
  benefits JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  published_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  scraped_at TIMESTAMPTZ NOT NULL,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source, external_id)
);

CREATE INDEX IF NOT EXISTS offers_source_is_active_idx ON public.offers (source, is_active);
CREATE INDEX IF NOT EXISTS offers_work_mode_idx ON public.offers (work_mode);
CREATE INDEX IF NOT EXISTS offers_salary_monthly_max_idx ON public.offers (salary_monthly_max);
CREATE INDEX IF NOT EXISTS offers_scraped_at_idx ON public.offers (scraped_at);

CREATE TABLE IF NOT EXISTS public.analysis_cache (
  cache_key TEXT PRIMARY KEY,
  offer_key TEXT NOT NULL,
  model_id TEXT NOT NULL,
  schema_version TEXT NOT NULL,
  user_prompt TEXT,
  result JSONB NOT NULL,
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS analysis_cache_is_pinned_created_at_idx
  ON public.analysis_cache (is_pinned, created_at);

CREATE TABLE IF NOT EXISTS public.decision_cache (
  cache_key TEXT PRIMARY KEY,
  offer_key TEXT NOT NULL,
  model_id TEXT NOT NULL,
  schema_version TEXT NOT NULL,
  decision_prompt TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('pass', 'reject')),
  probability DOUBLE PRECISION NOT NULL,
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS decision_cache_is_pinned_created_at_idx
  ON public.decision_cache (is_pinned, created_at);

ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analysis_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.decision_cache ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.offers, public.analysis_cache, public.decision_cache
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.offers, public.analysis_cache, public.decision_cache TO service_role;

-- A concurrent non-owner upsert must preserve an existing owner pin.
CREATE OR REPLACE FUNCTION public.preserve_cache_pin()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
  NEW.is_pinned := OLD.is_pinned OR NEW.is_pinned;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.preserve_cache_pin()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.preserve_cache_pin() TO service_role;

DROP TRIGGER IF EXISTS preserve_cache_pin ON public.analysis_cache;
CREATE TRIGGER preserve_cache_pin
  BEFORE UPDATE OF is_pinned ON public.analysis_cache
  FOR EACH ROW EXECUTE FUNCTION public.preserve_cache_pin();

DROP TRIGGER IF EXISTS preserve_cache_pin ON public.decision_cache;
CREATE TRIGGER preserve_cache_pin
  BEFORE UPDATE OF is_pinned ON public.decision_cache
  FOR EACH ROW EXECUTE FUNCTION public.preserve_cache_pin();

CREATE OR REPLACE FUNCTION public.prune_unpinned_cache(max_unpinned INTEGER DEFAULT 10000)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
  IF max_unpinned IS NULL OR max_unpinned < 0 THEN
    RAISE EXCEPTION 'max_unpinned must be a non-negative integer'
      USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.analysis_cache
  WHERE is_pinned = FALSE
    AND cache_key IN (
      SELECT cache_key
      FROM public.analysis_cache
      WHERE is_pinned = FALSE
      ORDER BY created_at DESC, cache_key DESC
      OFFSET max_unpinned
    );

  DELETE FROM public.decision_cache
  WHERE is_pinned = FALSE
    AND cache_key IN (
      SELECT cache_key
      FROM public.decision_cache
      WHERE is_pinned = FALSE
      ORDER BY created_at DESC, cache_key DESC
      OFFSET max_unpinned
    );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.prune_unpinned_cache(INTEGER)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prune_unpinned_cache(INTEGER) TO service_role;
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL ON TABLE public.offers, public.analysis_cache, public.decision_cache TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON FUNCTION public.prune_unpinned_cache(INTEGER) TO service_role;

COMMIT;
