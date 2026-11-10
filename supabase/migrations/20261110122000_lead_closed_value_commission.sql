-- A3 — Closed deal value and per-project commission tiers
--
-- Leads record the final negotiated value when they are marked closed_won.
-- Projects carry a simple two-band commission rule:
--   base rate (%) applies up to commission_tier_threshold (INR);
--   commission_tier_rate (%) applies to the amount above it.
-- NULL/zero threshold means the base rate applies to the whole deal.
--
-- The global fallback lives in admin_settings under key 'commission_default'
-- ({ rate, tier_threshold, tier_rate }); no row is inserted here so revenue is
-- 0 until an admin configures a project or the setting.
--
-- Additive and safe on a live database.

alter table leads
  add column if not exists closed_value numeric(14, 2);

alter table leads
  drop constraint if exists leads_closed_value_nonnegative;
alter table leads
  add constraint leads_closed_value_nonnegative
  check (closed_value is null or closed_value >= 0);

alter table projects
  add column if not exists commission_rate numeric(5, 2),
  add column if not exists commission_tier_threshold numeric(14, 2),
  add column if not exists commission_tier_rate numeric(5, 2);

alter table projects
  drop constraint if exists projects_commission_rate_range;
alter table projects
  add constraint projects_commission_rate_range
  check (commission_rate is null or (commission_rate >= 0 and commission_rate <= 100));

alter table projects
  drop constraint if exists projects_commission_tier_rate_range;
alter table projects
  add constraint projects_commission_tier_rate_range
  check (commission_tier_rate is null or (commission_tier_rate >= 0 and commission_tier_rate <= 100));

alter table projects
  drop constraint if exists projects_commission_tier_threshold_nonnegative;
alter table projects
  add constraint projects_commission_tier_threshold_nonnegative
  check (commission_tier_threshold is null or commission_tier_threshold >= 0);

create index if not exists leads_closed_won_value_idx
  on leads (status_changed_at desc)
  where status = 'closed_won' and closed_value is not null;
