-- One row per user: which projects they added to / removed from their Dashboard.
-- Lets phone and desktop show the same Dashboard (previously this lived only in each browser's localStorage).
create table if not exists user_dashboard_picks (
  user_id     uuid primary key references auth.users on delete cascade,
  curated_ids  text[] not null default '{}',
  rejected_ids text[] not null default '{}',
  updated_at  timestamptz not null default now()
);

alter table user_dashboard_picks enable row level security;

drop policy if exists "Users manage own dashboard picks" on user_dashboard_picks;
create policy "Users manage own dashboard picks"
  on user_dashboard_picks
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
