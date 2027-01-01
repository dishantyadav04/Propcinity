-- 1. Switch public.projects_public to security_invoker = true so RLS policies of the
--    calling role are respected (clears Supabase Security Advisor ERROR 0010_security_definer_view).
alter view if exists public.projects_public set (security_invoker = true);

-- 2. Pin search_path on remaining public functions
do $$
declare
  fn record;
begin
  for fn in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('compute_builder_score', 'match_projects')
  loop
    execute format('alter function %s set search_path = public, pg_temp', fn.sig);
  end loop;
end $$;

-- 3. Optimistic concurrency version columns on mutable core entities
alter table if exists public.projects
  add column if not exists version integer not null default 1;

alter table if exists public.loan_applications
  add column if not exists version integer not null default 1;

notify pgrst, 'reload schema';
