-- Banks and their home-loan products. Reads are public (active rows only); writes are service-role only.
create table if not exists banks (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  slug        text not null unique,
  aliases     text[] not null default '{}',
  logo_url    text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists loan_products (
  id                         uuid primary key default gen_random_uuid(),
  bank_id                    uuid not null references banks(id) on delete cascade,
  product_type               text not null default 'home_loan'
                             check (product_type in ('home_loan','balance_transfer','top_up','construction','lap')),
  rate_by_band               jsonb not null default '{}'::jsonb,   -- {"excellent":8.4,"good":8.6,...} annual %
  self_employed_premium_pct  numeric(4,2) not null default 0,
  processing_fee_pct         numeric(5,2) not null default 0,
  processing_fee_min         integer,
  processing_fee_max         integer,
  max_ltv_pct                numeric(5,2),
  max_tenure_years           integer,
  min_income_monthly         integer,
  rate_as_of                 date not null,
  source_url                 text,
  notes                      text,
  is_active                  boolean not null default true,
  updated_at                 timestamptz not null default now(),
  unique (bank_id, product_type)
);

create index if not exists loan_products_bank_id_idx
  on loan_products (bank_id);

create index if not exists loan_products_active_type_idx
  on loan_products (product_type)
  where is_active = true;

alter table banks enable row level security;
alter table loan_products enable row level security;

create policy "Public read active banks"
  on banks for select using (is_active = true);

create policy "Public read active loan products"
  on loan_products for select
  using (is_active = true and exists (select 1 from banks b where b.id = bank_id and b.is_active = true));

-- No insert/update/delete policies: only the service role (admin API) can write.
-- No seed data on purpose. Bank rates are entered by an admin with a rate_as_of date.
