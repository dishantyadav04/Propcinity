-- Phase 2: Buyer Decision Profile table with strict owner-only RLS.
-- Additive and safe on a live database. No revenue or commission columns.

create table if not exists public.buyer_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  goal text not null default 'live_in' check (goal in ('live_in', 'invest')),
  property_type text not null default 'flat' check (property_type in ('flat', 'house', 'land')),
  city text not null default 'Pune',
  payment_mode text not null default 'loan' check (payment_mode in ('loan', 'cash')),
  budget_min numeric(14, 2) not null default 0,
  budget_max numeric(14, 2) not null default 12500000,
  monthly_income numeric(14, 2),
  existing_emis numeric(14, 2) not null default 0,
  down_payment numeric(14, 2),
  family_needs text[] not null default '{}',
  work_location text,
  family_location text,
  preferred_localities text[] not null default '{}',
  readiness_band text check (readiness_band in ('green', 'amber', 'red')),
  current_step int not null default 1 check (current_step between 1 and 9),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.buyer_profiles enable row level security;

drop policy if exists buyer_profiles_owner_select on public.buyer_profiles;
create policy buyer_profiles_owner_select on public.buyer_profiles
  for select to authenticated using (user_id = auth.uid());

drop policy if exists buyer_profiles_owner_insert on public.buyer_profiles;
create policy buyer_profiles_owner_insert on public.buyer_profiles
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists buyer_profiles_owner_update on public.buyer_profiles;
create policy buyer_profiles_owner_update on public.buyer_profiles
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists buyer_profiles_owner_delete on public.buyer_profiles;
create policy buyer_profiles_owner_delete on public.buyer_profiles
  for delete to authenticated using (user_id = auth.uid());
