-- A6 — First-party per-project view counters
--
-- One row per project per UTC day. The public project page sends a single
-- beacon per browser session; the API calls increment_project_view() with the
-- service-role client. Bots are filtered in the route before the RPC.
--
-- Additive and safe on a live database.

create table if not exists project_daily_stats (
  project_id uuid not null references projects(id) on delete cascade,
  day date not null default ((now() at time zone 'utc')::date),
  views integer not null default 0 check (views >= 0),
  primary key (project_id, day)
);

create index if not exists project_daily_stats_day_idx
  on project_daily_stats (day desc);

create or replace function increment_project_view(p_project_id uuid)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  insert into project_daily_stats (project_id, day, views)
  values (p_project_id, (now() at time zone 'utc')::date, 1)
  on conflict (project_id, day)
  do update set views = project_daily_stats.views + 1;
$$;

revoke all on function increment_project_view(uuid) from public, anon, authenticated;
grant execute on function increment_project_view(uuid) to service_role;
