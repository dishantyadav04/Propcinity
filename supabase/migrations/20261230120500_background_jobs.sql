-- Durable background job queue with retry backoff, deduplication,
-- FOR UPDATE SKIP LOCKED worker claiming, and dead-letter queue (DLQ).

create table if not exists public.background_jobs (
  id uuid primary key default gen_random_uuid(),
  job_type text not null,
  payload jsonb not null default '{}'::jsonb,
  dedupe_key text,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'completed', 'dead_letter')),
  attempts integer not null default 0,
  max_attempts integer not null default 5 check (max_attempts >= 1 and max_attempts <= 20),
  run_after timestamptz not null default now(),
  locked_at timestamptz,
  locked_by text,
  last_error text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Prevent duplicate active jobs for the same dedupe_key
create unique index if not exists background_jobs_active_dedupe_unique
  on public.background_jobs (dedupe_key)
  where dedupe_key is not null and status in ('pending', 'processing');

-- Fast worker polling for due jobs
create index if not exists background_jobs_pending_run_after_idx
  on public.background_jobs (run_after asc)
  where status = 'pending';

-- Fast DLQ & monitoring queries
create index if not exists background_jobs_status_updated_idx
  on public.background_jobs (status, updated_at desc);

-- Service-role only (no public anon/authenticated policies)
alter table public.background_jobs enable row level security;

-- Atomic, concurrency-safe job claiming via FOR UPDATE SKIP LOCKED.
-- Also reclaims stale 'processing' locks older than 5 minutes in case a worker crashed.
create or replace function public.claim_background_jobs(
  p_worker_id text,
  p_limit integer default 10,
  p_job_types text[] default null
)
returns setof public.background_jobs
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 10), 50));
begin
  return query
  with candidates as (
    select id
    from public.background_jobs
    where (
      (status = 'pending' and run_after <= now())
      or (status = 'processing' and locked_at < now() - interval '5 minutes')
    )
    and (p_job_types is null or job_type = any(p_job_types))
    order by run_after asc, created_at asc
    limit v_limit
    for update skip locked
  )
  update public.background_jobs j
  set
    status = 'processing',
    locked_at = now(),
    locked_by = p_worker_id,
    attempts = j.attempts + 1,
    updated_at = now()
  from candidates c
  where j.id = c.id
  returning j.*;
end;
$$;

revoke execute on function public.claim_background_jobs(text, integer, text[]) from public, anon, authenticated;
grant execute on function public.claim_background_jobs(text, integer, text[]) to service_role;

notify pgrst, 'reload schema';
