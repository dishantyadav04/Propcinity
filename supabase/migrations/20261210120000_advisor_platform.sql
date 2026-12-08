-- Phase 5A: Advisor platform — login-capable advisors, cases, events, messages, private notes, verification.
-- Additive and safe on a live database. No revenue or commission columns.

-- 1. Extend advisors (currently named people without logins)
alter table public.advisors
  add column if not exists user_id uuid unique references auth.users(id) on delete set null,
  add column if not exists staff_role text not null default 'advisor',
  add column if not exists languages text[] not null default '{}',
  add column if not exists cities text[] not null default '{}',
  add column if not exists specialisations text[] not null default '{}',
  add column if not exists budget_min numeric(14, 2),
  add column if not exists budget_max numeric(14, 2),
  add column if not exists max_active_cases int not null default 30,
  add column if not exists bio text,
  add column if not exists photo_url text,
  add column if not exists working_hours jsonb not null default '{}'::jsonb,
  add column if not exists invited_at timestamptz,
  add column if not exists onboarded_at timestamptz;

alter table public.advisors drop constraint if exists advisors_staff_role_check;
alter table public.advisors add constraint advisors_staff_role_check
  check (staff_role in ('advisor', 'senior_advisor', 'legal_reviewer', 'finance_consultant'));

create unique index if not exists advisors_email_lower_idx
  on public.advisors (lower(email)) where email is not null;

-- 2. Helpers: active signed-in advisor id and staff role
create or replace function public.current_advisor_id()
returns uuid
language sql stable security definer
set search_path = public
as $$
  select id from public.advisors
  where user_id = auth.uid() and is_active = true
  limit 1
$$;
revoke all on function public.current_advisor_id() from public;
grant execute on function public.current_advisor_id() to authenticated;

create or replace function public.current_staff_role()
returns text
language sql stable security definer
set search_path = public
as $$
  select staff_role from public.advisors
  where user_id = auth.uid() and is_active = true
  limit 1
$$;
revoke all on function public.current_staff_role() from public;
grant execute on function public.current_staff_role() to authenticated;

-- 3. Advisors RLS: an advisor can read their own row
drop policy if exists advisors_self_select on public.advisors;
create policy advisors_self_select on public.advisors
  for select to authenticated using (user_id = auth.uid());

-- 4. Public-safe view for /advisors (no phone, email, or user_id)
create or replace view public.advisors_public as
  select id, name, photo_url, bio, languages, cities, specialisations, staff_role
  from public.advisors
  where is_active = true and onboarded_at is not null;
grant select on public.advisors_public to anon, authenticated;

-- 5. Cases (supports optional non-destructive conversion from leads via source_lead_id)
create table if not exists public.cases (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references auth.users(id) on delete cascade,
  advisor_id uuid references public.advisors(id) on delete set null,
  source_lead_id uuid references public.leads(id) on delete set null,
  stage text not null default 'assigned' check (stage in (
    'assigned', 'intro', 'explore', 'recommend', 'pre_approval', 'verification',
    'negotiate', 'book', 'loan_or_plan', 'agreement', 'tracking', 'handover',
    'after_sale', 'closed', 'lost'
  )),
  payment_mode text check (payment_mode in ('loan', 'cash')),
  property_type text check (property_type in ('flat', 'house', 'land')),
  city text,
  language text,
  budget_min numeric(14, 2),
  budget_max numeric(14, 2),
  accepted_at timestamptz,
  summary jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cases_advisor_stage_idx on public.cases (advisor_id, stage);
create index if not exists cases_buyer_idx on public.cases (buyer_id);

alter table public.cases enable row level security;

drop policy if exists cases_buyer_select on public.cases;
create policy cases_buyer_select on public.cases
  for select to authenticated using (buyer_id = auth.uid());

drop policy if exists cases_advisor_select on public.cases;
create policy cases_advisor_select on public.cases
  for select to authenticated using (advisor_id = public.current_advisor_id());

drop policy if exists cases_advisor_update on public.cases;
create policy cases_advisor_update on public.cases
  for update to authenticated
  using (advisor_id = public.current_advisor_id())
  with check (advisor_id = public.current_advisor_id());

revoke update on public.cases from authenticated;
grant update (stage, summary, accepted_at, updated_at) on public.cases to authenticated;

-- 6. Case events (timeline)
create table if not exists public.case_events (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  actor_type text not null check (actor_type in ('buyer', 'advisor', 'system', 'admin')),
  actor_id uuid,
  kind text not null,
  payload jsonb not null default '{}'::jsonb,
  visible_to_buyer boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists case_events_case_idx on public.case_events (case_id, created_at desc);
alter table public.case_events enable row level security;

drop policy if exists events_buyer_select on public.case_events;
create policy events_buyer_select on public.case_events
  for select to authenticated using (
    visible_to_buyer and exists (
      select 1 from public.cases c where c.id = case_id and c.buyer_id = auth.uid()
    )
  );

drop policy if exists events_advisor_select on public.case_events;
create policy events_advisor_select on public.case_events
  for select to authenticated using (
    exists (
      select 1 from public.cases c
      where c.id = case_id and c.advisor_id = public.current_advisor_id()
    )
  );

-- 7. Messages (realtime)
create table if not exists public.case_messages (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  sender_type text not null check (sender_type in ('buyer', 'advisor', 'ai')),
  sender_id uuid,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists case_messages_case_idx on public.case_messages (case_id, created_at);
alter table public.case_messages enable row level security;

drop policy if exists msgs_select on public.case_messages;
create policy msgs_select on public.case_messages
  for select to authenticated using (
    exists (
      select 1 from public.cases c
      where c.id = case_id
        and (c.buyer_id = auth.uid() or c.advisor_id = public.current_advisor_id())
    )
  );

drop policy if exists msgs_insert_buyer on public.case_messages;
create policy msgs_insert_buyer on public.case_messages
  for insert to authenticated with check (
    sender_type = 'buyer' and sender_id = auth.uid()
    and exists (select 1 from public.cases c where c.id = case_id and c.buyer_id = auth.uid())
  );

drop policy if exists msgs_insert_advisor on public.case_messages;
create policy msgs_insert_advisor on public.case_messages
  for insert to authenticated with check (
    sender_type = 'advisor' and sender_id = public.current_advisor_id()
    and exists (
      select 1 from public.cases c
      where c.id = case_id and c.advisor_id = public.current_advisor_id()
    )
  );

do $$ begin
  alter publication supabase_realtime add table public.case_messages;
exception when duplicate_object then null; end $$;

-- 8. Private advisor notes (never visible to buyers)
create table if not exists public.advisor_private_notes (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  advisor_id uuid not null references public.advisors(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
alter table public.advisor_private_notes enable row level security;

drop policy if exists notes_advisor_all on public.advisor_private_notes;
create policy notes_advisor_all on public.advisor_private_notes
  for all to authenticated
  using (advisor_id = public.current_advisor_id())
  with check (
    advisor_id = public.current_advisor_id()
    and exists (
      select 1 from public.cases c
      where c.id = case_id and c.advisor_id = public.current_advisor_id()
    )
  );

-- 9. Verification summaries (gate before booking; writes via server routes only)
create table if not exists public.verification_summaries (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  project_id uuid not null,
  status text not null default 'pending' check (status in ('pending', 'green', 'amber', 'red')),
  findings jsonb not null default '[]'::jsonb,
  locality_flags jsonb not null default '[]'::jsonb,
  advocate_notes text,
  signed_off_by uuid references public.advisors(id),
  signed_off_at timestamptz,
  buyer_acknowledged_at timestamptz,
  created_at timestamptz not null default now(),
  unique (case_id, project_id)
);
alter table public.verification_summaries enable row level security;

drop policy if exists verif_buyer_select on public.verification_summaries;
create policy verif_buyer_select on public.verification_summaries
  for select to authenticated using (
    status <> 'pending' and exists (
      select 1 from public.cases c where c.id = case_id and c.buyer_id = auth.uid()
    )
  );

drop policy if exists verif_advisor_select on public.verification_summaries;
create policy verif_advisor_select on public.verification_summaries
  for select to authenticated using (
    exists (
      select 1 from public.cases c
      where c.id = case_id and c.advisor_id = public.current_advisor_id()
    )
    or public.current_staff_role() = 'legal_reviewer'
  );

-- 10. Allow active advisors to submit stale locality data reports
drop policy if exists stale_reports_advisor_insert on public.locality_stale_reports;
create policy stale_reports_advisor_insert on public.locality_stale_reports
  for insert to authenticated with check (
    reported_by_advisor_id = public.current_advisor_id()
  );

drop policy if exists stale_reports_advisor_select on public.locality_stale_reports;
create policy stale_reports_advisor_select on public.locality_stale_reports
  for select to authenticated using (
    reported_by_advisor_id = public.current_advisor_id()
  );
