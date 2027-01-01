-- 20270101123000_schema_10_of_10_optimization.sql
-- Comprehensive 10/10 Postgres security, RLS performance, indexing, money precision,
-- legacy schema cleanup, and RERA snapshot retention migration.

-- =============================================================================
-- 1. CRITICAL SECURITY FIX + RLS CONSOLIDATION + INITPLAN OPTIMIZATION
-- =============================================================================

-- 1a. blogs: drop dangerous `{public} FOR ALL USING (true)` policy (service_role bypasses RLS natively).
DROP POLICY IF EXISTS "Service role full access blogs" ON public.blogs;

-- 1b. unit_configs: drop duplicate public read policy.
DROP POLICY IF EXISTS "unit_configs_public_read" ON public.unit_configs;

-- 1c. leads: remove no-op permissive false policy & wrap auth.uid() in (select auth.uid()) scoped to authenticated.
DROP POLICY IF EXISTS "No public lead reads" ON public.leads;
DROP POLICY IF EXISTS "Users can read own leads" ON public.leads;
CREATE POLICY "Users can read own leads"
  ON public.leads
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 1d. ai_chat_messages: scope to authenticated & wrap auth.uid() in (select auth.uid()).
DROP POLICY IF EXISTS "Users can read own chat messages" ON public.ai_chat_messages;
DROP POLICY IF EXISTS "Users can insert own chat messages" ON public.ai_chat_messages;
DROP POLICY IF EXISTS "Users can delete own chat messages" ON public.ai_chat_messages;

CREATE POLICY "Users can read own chat messages"
  ON public.ai_chat_messages
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can insert own chat messages"
  ON public.ai_chat_messages
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can delete own chat messages"
  ON public.ai_chat_messages
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 1e. rejected_projects: collapse 4 overlapping policies into 1 clean authenticated policy.
DROP POLICY IF EXISTS "Users can manage own rejected projects" ON public.rejected_projects;
DROP POLICY IF EXISTS "Users manage own rejected projects" ON public.rejected_projects;
DROP POLICY IF EXISTS "rejected_projects_own_insert" ON public.rejected_projects;
DROP POLICY IF EXISTS "rejected_projects_own_read" ON public.rejected_projects;
DROP POLICY IF EXISTS "rejected_projects_own" ON public.rejected_projects;

CREATE POLICY "rejected_projects_own"
  ON public.rejected_projects
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 1f. saved_projects: collapse 5 overlapping policies into 1 clean authenticated policy.
DROP POLICY IF EXISTS "Users can manage own saved projects" ON public.saved_projects;
DROP POLICY IF EXISTS "Users manage own saved projects" ON public.saved_projects;
DROP POLICY IF EXISTS "saved_projects_own_read" ON public.saved_projects;
DROP POLICY IF EXISTS "saved_projects_own_insert" ON public.saved_projects;
DROP POLICY IF EXISTS "saved_projects_own_delete" ON public.saved_projects;
DROP POLICY IF EXISTS "saved_projects_own" ON public.saved_projects;

CREATE POLICY "saved_projects_own"
  ON public.saved_projects
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 1g. user_dashboard_picks: wrap auth.uid() in (select auth.uid()).
DROP POLICY IF EXISTS "Users manage own dashboard picks" ON public.user_dashboard_picks;

CREATE POLICY "Users manage own dashboard picks"
  ON public.user_dashboard_picks
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 1h. user_intent_embeddings: scope to authenticated & wrap auth.uid() in (select auth.uid()).
DROP POLICY IF EXISTS "Users can read own embeddings" ON public.user_intent_embeddings;
DROP POLICY IF EXISTS "Auth users insert own embeddings" ON public.user_intent_embeddings;

CREATE POLICY "Users can read own embeddings"
  ON public.user_intent_embeddings
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Auth users insert own embeddings"
  ON public.user_intent_embeddings
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 1i. user_intents: collapse 5 overlapping policies into 1 clean authenticated policy.
DROP POLICY IF EXISTS "Auth users insert own intents" ON public.user_intents;
DROP POLICY IF EXISTS "Auth users update own intents" ON public.user_intents;
DROP POLICY IF EXISTS "Users can read own intents" ON public.user_intents;
DROP POLICY IF EXISTS "Users manage own intent" ON public.user_intents;
DROP POLICY IF EXISTS "user_intents_own" ON public.user_intents;

CREATE POLICY "user_intents_own"
  ON public.user_intents
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 1j. user_profiles: collapse 5 overlapping policies into 1 clean authenticated policy.
DROP POLICY IF EXISTS "Users can insert own profile" ON public.user_profiles;
DROP POLICY IF EXISTS "Users can read own profile" ON public.user_profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.user_profiles;
DROP POLICY IF EXISTS "Users manage own profile" ON public.user_profiles;
DROP POLICY IF EXISTS "user_profiles_own" ON public.user_profiles;

CREATE POLICY "user_profiles_own"
  ON public.user_profiles
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

-- 1k. Lock down SECURITY DEFINER RPC increment_blog_views to service_role only.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'increment_blog_views'
      AND p.pronargs = 1
  ) THEN
    REVOKE ALL ON FUNCTION public.increment_blog_views(text) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.increment_blog_views(text) TO service_role;
  END IF;
END $$;

-- =============================================================================
-- 2. INDEXING HYGIENE (5 MISSING FK INDEXES + REMOVE DUPLICATE/REDUNDANT INDEXES)
-- =============================================================================

CREATE INDEX IF NOT EXISTS lead_activities_actor_id_idx
  ON public.lead_activities (actor_id);

CREATE INDEX IF NOT EXISTS loan_application_events_actor_id_idx
  ON public.loan_application_events (actor_id);

CREATE INDEX IF NOT EXISTS loan_applications_lead_id_idx
  ON public.loan_applications (lead_id);

CREATE INDEX IF NOT EXISTS rejected_projects_project_id_idx
  ON public.rejected_projects (project_id);

CREATE INDEX IF NOT EXISTS saved_projects_project_id_idx
  ON public.saved_projects (project_id);

-- Drop exact duplicate index on unit_configs (unit_configs_project_id_idx remains).
DROP INDEX IF EXISTS public.idx_unit_configs_project_id;

-- Drop redundant single-column prefix indexes already covered by composite/PK indexes.
DROP INDEX IF EXISTS public.leads_intent_label_idx;
DROP INDEX IF EXISTS public.leads_status_idx;
DROP INDEX IF EXISTS public.idx_saved_projects_user_id;

-- =============================================================================
-- 3. MONEY PRECISION: UPGRADE 32-BIT INR AMOUNTS TO BIGINT
-- =============================================================================

ALTER TABLE public.loan_applications
  ALTER COLUMN amount TYPE bigint,
  ALTER COLUMN property_price TYPE bigint;

ALTER TABLE public.leads
  ALTER COLUMN requested_loan_amount TYPE bigint;

-- =============================================================================
-- 4. DROP DEAD LEGACY TABLE, TRIGGER, FUNCTION & UNUSED COLUMNS
-- =============================================================================

DROP TABLE IF EXISTS public.builder_project_updates;

ALTER TABLE public.projects
  DROP COLUMN IF EXISTS videos;

DROP TRIGGER IF EXISTS trg_builder_score ON public.builders;
DROP FUNCTION IF EXISTS public.compute_builder_score();

ALTER TABLE public.builders
  DROP COLUMN IF EXISTS on_time_delivery_percent,
  DROP COLUMN IF EXISTS avg_delay_months,
  DROP COLUMN IF EXISTS legal_cases,
  DROP COLUMN IF EXISTS customer_complaints,
  DROP COLUMN IF EXISTS refund_disputes,
  DROP COLUMN IF EXISTS established_year,
  DROP COLUMN IF EXISTS builder_score,
  DROP COLUMN IF EXISTS score_breakdown;

-- =============================================================================
-- 5. STORAGE RETENTION FOR rera_dossier_snapshots
-- =============================================================================

CREATE OR REPLACE FUNCTION public.prune_old_rera_snapshots(
  p_keep_per_rera integer DEFAULT 12,
  p_envelope_days integer DEFAULT 14
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_cleared integer := 0;
  v_deleted integer := 0;
  v_keep integer := GREATEST(1, COALESCE(p_keep_per_rera, 12));
  v_days integer := GREATEST(1, COALESCE(p_envelope_days, 14));
BEGIN
  UPDATE public.rera_dossier_snapshots
  SET raw_envelope = NULL
  WHERE raw_envelope IS NOT NULL
    AND captured_at < (now() - make_interval(days => v_days));
  GET DIAGNOSTICS v_cleared = ROW_COUNT;

  WITH ranked AS (
    SELECT
      id,
      row_number() OVER (PARTITION BY rera_id ORDER BY captured_at DESC, id DESC) AS rn
    FROM public.rera_dossier_snapshots
  )
  DELETE FROM public.rera_dossier_snapshots s
  USING ranked r
  WHERE s.id = r.id
    AND r.rn > v_keep;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  RETURN jsonb_build_object(
    'cleared_envelopes', v_cleared,
    'deleted_snapshots', v_deleted
  );
END;
$$;

REVOKE ALL ON FUNCTION public.prune_old_rera_snapshots(integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prune_old_rera_snapshots(integer, integer) TO service_role;

-- Run initial retention pass to reclaim old raw_envelope payload bloat.
SELECT public.prune_old_rera_snapshots(12, 14);

NOTIFY pgrst, 'reload schema';
