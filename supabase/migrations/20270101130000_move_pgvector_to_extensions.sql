-- 20270101130000_move_pgvector_to_extensions.sql
-- Move the pgvector extension out of `public` into `extensions` to clear Supabase's
-- `extension_in_public` security warning while preserving `match_projects` and HNSW vector queries.

CREATE SCHEMA IF NOT EXISTS extensions;
GRANT USAGE ON SCHEMA extensions TO postgres, anon, authenticated, service_role;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_extension e
    JOIN pg_namespace n ON n.oid = e.extnamespace
    WHERE e.extname = 'vector'
      AND n.nspname = 'public'
  ) THEN
    ALTER EXTENSION vector SET SCHEMA extensions;
  END IF;
END $$;

-- Ensure match_projects resolves the `<=>` cosine distance operator from `extensions`.
ALTER FUNCTION public.match_projects(extensions.vector, integer)
  SET search_path = public, extensions, pg_temp;

NOTIFY pgrst, 'reload schema';
