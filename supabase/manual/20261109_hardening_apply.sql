-- ============================================================================
-- Propcinity production hardening — manual apply script
-- Generated: 2026-11-09
--
-- Run in Supabase Dashboard → SQL Editor (or psql) as the database owner.
--
-- This one file consolidates the pending hardening SQL:
--   T7  — remove permissive public INSERT policies on leads/contact_messages
--         and make leads.project_id survive project deletion.
--   T20 — replace the ivfflat embedding index with HNSW and add a similarity
--         floor to match_projects so unrelated projects are not returned.
--
-- Each section is idempotent and independent. If the T20 vector section is
-- skipped because the embedding column does not exist, T7 still commits.
-- ============================================================================


-- ============================================================================
-- T7 — stop public/anonymous INSERTs
-- ============================================================================
-- The API writes with the service role, which bypasses RLS. Any INSERT policy
-- that allows anon/authenticated users to write directly bypasses rate limits,
-- server-side validation, and abuse controls.
begin;

do $$
declare
  r record;
begin
  for r in
    select policyname, tablename
    from pg_policies
    where schemaname = 'public'
      and tablename in ('leads', 'contact_messages')
      and cmd = 'INSERT'
      and (with_check is null or with_check = 'true')
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
    raise notice 'Dropped permissive INSERT policy %.%', r.tablename, r.policyname;
  end loop;
end $$;

-- Deleting a project must not be blocked by (or orphan) its leads.
-- Clear pre-existing orphans first so the new FK can be added safely.
update public.leads l
set project_id = null
where l.project_id is not null
  and not exists (
    select 1 from public.projects p where p.id = l.project_id
  );

alter table public.leads
  drop constraint if exists leads_project_id_fkey;

alter table public.leads
  add constraint leads_project_id_fkey
  foreign key (project_id) references public.projects(id) on delete set null;

commit;


-- ============================================================================
-- T20 — faster and more relevant vector search
-- ============================================================================
-- ivfflat needs a populated table plus lists/probes tuning. HNSW is a better
-- default for this read-heavy, low-write workload.
begin;

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'projects'
      and column_name = 'embedding'
  ) then
    drop index if exists public.projects_embedding_idx;

    create index if not exists projects_embedding_hnsw_idx
      on public.projects using hnsw (embedding vector_cosine_ops)
      with (m = 16, ef_construction = 64);

    raise notice 'HNSW index projects_embedding_hnsw_idx is ready';
  else
    raise notice 'Skipping HNSW: public.projects.embedding does not exist';
  end if;
exception
  when others then
    raise notice 'HNSW index not created: %', sqlerrm;
end $$;

-- Keep the same 2-argument signature the app already calls, but drop results
-- below the similarity floor. 0.20 is a conservative starting point; raise it
-- if the AI answers still include loosely related projects.
do $outer$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'projects'
      and column_name = 'embedding'
  ) then
    execute $fn$
      create or replace function public.match_projects(
        query_embedding vector(1536),
        match_count int default 15
      )
      returns table (
        id text,
        similarity float
      )
      language sql stable
      as $$
        select
          id::text,
          1 - (embedding <=> query_embedding) as similarity
        from public.projects
        where embedding is not null
          and is_published = true
          and 1 - (embedding <=> query_embedding) >= 0.20
        order by embedding <=> query_embedding
        limit match_count;
      $$;
    $fn$;

    raise notice 'match_projects similarity floor set to 0.20';
  else
    raise notice 'Skipping match_projects: public.projects.embedding does not exist';
  end if;
exception
  when others then
    raise notice 'match_projects not updated: %', sqlerrm;
end $outer$;

commit;


-- ============================================================================
-- Verification (read-only)
-- ============================================================================
-- 1) No permissive INSERT policies should remain on leads/contact_messages.
select schemaname, tablename, policyname, cmd, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('leads', 'contact_messages')
order by tablename, cmd, policyname;

-- 2) The embedding index should be HNSW, not ivfflat.
select indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and tablename = 'projects'
  and indexname in ('projects_embedding_idx', 'projects_embedding_hnsw_idx');

-- 3) The leads FK should be ON DELETE SET NULL.
select conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid = 'public.leads'::regclass
  and conname = 'leads_project_id_fkey';
