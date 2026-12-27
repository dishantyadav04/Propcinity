-- Home loan aggregator applications, status events, KFS/penal charges on loan_products,
-- and loan lead metadata columns. Do not run directly against production without review.

create table if not exists loan_applications (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid references auth.users(id) on delete set null,
  product_id       uuid references loan_products(id) on delete set null,
  name             text not null,
  phone            text not null,
  amount           integer not null check (amount > 0),
  property_price   integer not null check (property_price > 0),
  tenure_years     integer not null check (tenure_years between 1 and 40),
  offer_snapshot   jsonb not null,
  status           text not null default 'submitted' check (status in
    ('submitted','documents_pending','under_review','sanctioned',
     'disbursed','rejected','withdrawn')),
  consent_version  text not null,
  consent_at       timestamptz not null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table if not exists loan_application_events (
  id             uuid primary key default gen_random_uuid(),
  application_id uuid not null references loan_applications(id) on delete cascade,
  status         text not null,
  note           text,
  created_at     timestamptz not null default now()
);

create unique index if not exists loan_applications_one_open
  on loan_applications (phone, product_id)
  where status not in ('disbursed','rejected','withdrawn');

-- Supporting indexes for user tracker, admin queue filtering, and foreign-key lookups
create index if not exists loan_applications_user_created_idx
  on loan_applications (user_id, created_at desc)
  where user_id is not null;

create index if not exists loan_applications_status_created_idx
  on loan_applications (status, created_at desc);

create index if not exists loan_applications_product_id_idx
  on loan_applications (product_id)
  where product_id is not null;

create index if not exists loan_application_events_app_created_idx
  on loan_application_events (application_id, created_at asc);

-- Keep updated_at current on every status/row update
create or replace function update_loan_applications_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists loan_applications_updated_at on loan_applications;
create trigger loan_applications_updated_at
  before update on loan_applications
  for each row execute function update_loan_applications_updated_at();

-- No public policies: only server routes using the service role can read or write.
alter table loan_applications enable row level security;
alter table loan_application_events enable row level security;

-- Penal charges & Key Fact Statement (KFS) URL fields on loan_products
alter table loan_products
  add column if not exists penal_charges text,
  add column if not exists kfs_url text;

-- Loan callback context on leads (requested loan amount & chosen bank)
alter table leads
  add column if not exists requested_loan_amount integer,
  add column if not exists chosen_bank text;

alter table leads
  drop constraint if exists leads_requested_loan_amount_positive;

alter table leads
  add constraint leads_requested_loan_amount_positive
  check (requested_loan_amount is null or requested_loan_amount > 0);

-- Scrub loan_applications PII during account deletion alongside leads
create or replace function delete_user_data(target_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  leads_anonymized integer := 0;
  loan_apps_anonymized integer := 0;
  intents_deleted integer := 0;
  embeddings_deleted integer := 0;
  saved_deleted integer := 0;
  rejected_deleted integer := 0;
  chat_deleted integer := 0;
  picks_deleted integer := 0;
  profile_deleted integer := 0;
begin
  if target_user_id is null then
    raise exception 'target_user_id is required';
  end if;

  update leads
     set name = 'Deleted user',
         phone = '0000000000',
         email = null,
         finance_snapshot = null,
         finance_consent_at = null,
         user_id = null,
         anonymized_at = now()
   where user_id = target_user_id
     and anonymized_at is null;
  get diagnostics leads_anonymized = row_count;

  update loan_applications
     set name = 'Deleted user',
         phone = '0000000000',
         user_id = null,
         status = case when status not in ('disbursed','rejected','withdrawn') then 'withdrawn' else status end
   where user_id = target_user_id;
  get diagnostics loan_apps_anonymized = row_count;

  delete from user_intents where user_id = target_user_id;
  get diagnostics intents_deleted = row_count;

  delete from user_intent_embeddings where user_id = target_user_id;
  get diagnostics embeddings_deleted = row_count;

  delete from saved_projects where user_id = target_user_id;
  get diagnostics saved_deleted = row_count;

  delete from rejected_projects where user_id = target_user_id;
  get diagnostics rejected_deleted = row_count;

  delete from ai_chat_messages where user_id = target_user_id;
  get diagnostics chat_deleted = row_count;

  delete from user_dashboard_picks where user_id = target_user_id;
  get diagnostics picks_deleted = row_count;

  delete from user_profiles where id = target_user_id;
  get diagnostics profile_deleted = row_count;

  return jsonb_build_object(
    'leads_anonymized', leads_anonymized,
    'loan_apps_anonymized', loan_apps_anonymized,
    'intents_deleted', intents_deleted,
    'embeddings_deleted', embeddings_deleted,
    'saved_deleted', saved_deleted,
    'rejected_deleted', rejected_deleted,
    'chat_deleted', chat_deleted,
    'picks_deleted', picks_deleted,
    'profile_deleted', profile_deleted
  );
end;
$$;

revoke all on function delete_user_data(uuid) from public, anon, authenticated;
grant execute on function delete_user_data(uuid) to service_role;
