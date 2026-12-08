-- Phase 6: Case Documents, Negotiation Tracker, Post-Booking Tracking & Snagging
-- Strictly additive; RLS enabled on every table. Zero commission/fee columns.

create table if not exists public.case_documents (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  uploaded_by uuid references auth.users(id) on delete set null,
  category text not null check (category in ('rera', 'title', 'agreement', 'cost_sheet', 'sanction', 'verification', 'other')),
  title text not null,
  r2_key text,
  mime_type text,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_case_documents_case on public.case_documents(case_id, created_at desc);

alter table public.case_documents enable row level security;

create policy case_documents_access on public.case_documents
  for all using (
    exists (
      select 1 from public.cases c
      where c.id = case_documents.case_id
        and (
          c.buyer_id = auth.uid()
          or c.advisor_id = public.current_advisor_id()
          or public.current_staff_role() = 'legal_reviewer'
        )
    )
  )
  with check (
    exists (
      select 1 from public.cases c
      where c.id = case_documents.case_id
        and (
          c.buyer_id = auth.uid()
          or c.advisor_id = public.current_advisor_id()
          or public.current_staff_role() = 'legal_reviewer'
        )
    )
  );

create table if not exists public.case_negotiations (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  project_id text not null,
  project_name text not null,
  quoted_price numeric not null,
  target_price numeric,
  benchmark_median numeric,
  status text not null default 'reviewing' check (status in ('reviewing', 'countered', 'agreed', 'walked_away')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_case_negotiations_case on public.case_negotiations(case_id, updated_at desc);

alter table public.case_negotiations enable row level security;

create policy case_negotiations_access on public.case_negotiations
  for all using (
    exists (
      select 1 from public.cases c
      where c.id = case_negotiations.case_id
        and (c.buyer_id = auth.uid() or c.advisor_id = public.current_advisor_id())
    )
  )
  with check (
    exists (
      select 1 from public.cases c
      where c.id = case_negotiations.case_id
        and (c.buyer_id = auth.uid() or c.advisor_id = public.current_advisor_id())
    )
  );

create table if not exists public.case_tracking_milestones (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  title text not null,
  stage_label text not null default 'construction',
  due_date date,
  completed_at timestamptz,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_case_milestones_case on public.case_tracking_milestones(case_id, created_at asc);

alter table public.case_tracking_milestones enable row level security;

create policy case_milestones_access on public.case_tracking_milestones
  for all using (
    exists (
      select 1 from public.cases c
      where c.id = case_tracking_milestones.case_id
        and (c.buyer_id = auth.uid() or c.advisor_id = public.current_advisor_id())
    )
  )
  with check (
    exists (
      select 1 from public.cases c
      where c.id = case_tracking_milestones.case_id
        and (c.buyer_id = auth.uid() or c.advisor_id = public.current_advisor_id())
    )
  );

create table if not exists public.case_snagging_items (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  property_type text not null default 'flat' check (property_type in ('flat', 'house', 'land')),
  area text not null,
  item_label text not null,
  status text not null default 'pending' check (status in ('pending', 'ok', 'issue_logged', 'resolved')),
  notes text,
  updated_at timestamptz not null default now()
);

create index if not exists idx_case_snagging_case on public.case_snagging_items(case_id);

alter table public.case_snagging_items enable row level security;

create policy case_snagging_access on public.case_snagging_items
  for all using (
    exists (
      select 1 from public.cases c
      where c.id = case_snagging_items.case_id
        and (c.buyer_id = auth.uid() or c.advisor_id = public.current_advisor_id())
    )
  )
  with check (
    exists (
      select 1 from public.cases c
      where c.id = case_snagging_items.case_id
        and (c.buyer_id = auth.uid() or c.advisor_id = public.current_advisor_id())
    )
  );
