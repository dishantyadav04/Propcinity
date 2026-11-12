-- ============================================================================
-- REMOVE REVENUE / PER-PROJECT COMMISSION
--
-- Apply ONLY after the code from Phases 1-2 is deployed, so nothing selects
-- these columns, and after the old values are exported.
--
-- This migration intentionally does NOT drop leads.closed_value (the recorded
-- deal value stays) or the admin_settings table (only one row is deleted).
-- ============================================================================

-- Pre-check 1: export existing rules before they are lost (run manually, save the result):
--   select id, name, commission_rate, commission_tier_threshold, commission_tier_rate
--     from projects
--    where commission_rate is not null or commission_tier_threshold is not null
--       or commission_tier_rate is not null;
--
-- Pre-check 2: nothing depends on the columns. This must return zero rows:
--   select c.relname, a.attname from pg_depend d
--     join pg_attribute a on a.attrelid = d.refobjid and a.attnum = d.refobjsubid
--     join pg_class c on c.oid = d.refobjid
--    where a.attname in ('commission_rate','commission_tier_threshold','commission_tier_rate')
--      and d.deptype = 'n';
--
-- (projects_public uses an explicit column allowlist that does not include these columns.)

alter table projects drop constraint if exists projects_commission_rate_range;
alter table projects drop constraint if exists projects_commission_tier_rate_range;
alter table projects drop constraint if exists projects_commission_tier_threshold_nonnegative;

alter table projects
  drop column if exists commission_rate,
  drop column if exists commission_tier_threshold,
  drop column if exists commission_tier_rate;

-- Index that only existed for revenue queries. leads.closed_value itself is KEPT.
drop index if exists leads_closed_won_value_idx;

-- Global default rule (only the one row; the admin_settings table is kept).
delete from admin_settings where key = 'commission_default';
