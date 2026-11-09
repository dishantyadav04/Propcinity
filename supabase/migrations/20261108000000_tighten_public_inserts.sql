-- REVIEW BEFORE APPLYING. Generated from the production-hardening checklist.
-- The API uses the service role for inserts. Public inserts via the anon key
-- bypass rate limits and validation, so remove them.

do $$
declare r record;
begin
  for r in
    select policyname, tablename
    from pg_policies
    where schemaname = 'public'
      and tablename in ('leads','contact_messages')
      and cmd = 'INSERT'
      and (with_check is null or with_check = 'true')
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- Deleting a project must not be blocked by (or orphan) its leads.
alter table public.leads drop constraint if exists leads_project_id_fkey;
alter table public.leads
  add constraint leads_project_id_fkey
  foreign key (project_id) references public.projects(id) on delete set null;
