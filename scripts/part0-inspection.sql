-- ============================================================================
-- Part 0 — READ-ONLY schema inspection for Propcinity
-- ============================================================================
-- Purpose: discover what actually exists in the live database before writing
-- any migration for U6 (consultations), U7 (account deletion), A4a (scheduled
-- publish), A6 (per-project analytics) and A3 (revenue aggregates).
--
-- SAFETY: every statement below is a SELECT against system catalogs or a
-- GROUP BY count. Nothing here creates, alters, inserts, updates or deletes.
--
-- HOW TO RUN (choose one):
--   A) Supabase Dashboard -> SQL Editor -> paste this whole file -> Run.
--   B) psql "$env:DATABASE_URL" -f scripts/part0-inspection.sql
--
-- Then copy the result sets (each has a `section` column) back into chat.
-- ============================================================================

-- 00. Sanity: server version, database, current role -------------------------
select
  '00_env' as section,
  version() as server_version,
  current_database() as database_name,
  current_user as current_role,
  now() as inspected_at;

-- 01. Tables in public + estimated size --------------------------------------
select
  '01_tables' as section,
  c.relname as table_name,
  c.reltuples::bigint as estimated_rows,
  pg_size_pretty(pg_total_relation_size(c.oid)) as total_size,
  obj_description(c.oid, 'pg_class') as comment
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where c.relkind = 'r'
  and n.nspname = 'public'
order by c.relname;

-- 02. Every column: type, nullability, default, identity, generated ----------
select
  '02_columns' as section,
  table_name,
  ordinal_position,
  column_name,
  data_type,
  udt_name,
  is_nullable,
  column_default,
  is_identity,
  is_generated,
  generation_expression
from information_schema.columns
where table_schema = 'public'
order by table_name, ordinal_position;

-- 03. Constraints: PK / UNIQUE / CHECK / FK ----------------------------------
select
  '03_constraints' as section,
  tc.table_name,
  tc.constraint_name,
  tc.constraint_type,
  kcu.column_name,
  ccu.table_schema as ref_schema,
  ccu.table_name   as ref_table,
  ccu.column_name  as ref_column,
  rc.delete_rule,
  rc.update_rule,
  cc.check_clause
from information_schema.table_constraints tc
left join information_schema.key_column_usage kcu
  on kcu.constraint_name = tc.constraint_name
 and kcu.constraint_schema = tc.constraint_schema
left join information_schema.constraint_column_usage ccu
  on ccu.constraint_name = tc.constraint_name
 and ccu.constraint_schema = tc.constraint_schema
left join information_schema.referential_constraints rc
  on rc.constraint_name = tc.constraint_name
 and rc.constraint_schema = tc.constraint_schema
left join information_schema.check_constraints cc
  on cc.constraint_name = tc.constraint_name
 and cc.constraint_schema = tc.constraint_schema
where tc.table_schema = 'public'
order by tc.table_name, tc.constraint_type, tc.constraint_name, kcu.ordinal_position;

-- 04. Indexes ----------------------------------------------------------------
select
  '04_indexes' as section,
  tablename,
  indexname,
  indexdef
from pg_indexes
where schemaname = 'public'
order by tablename, indexname;

-- 05. Functions / RPCs in public --------------------------------------------
select
  '05_functions' as section,
  n.nspname as schema,
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as arguments,
  pg_get_function_result(p.oid) as returns,
  case when p.prosecdef then 'security definer' else 'security invoker' end as security,
  p.provolatile as volatility,
  p.proisstrict as is_strict
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
order by p.proname;

-- 06. Foreign keys that point at auth.users ---------------------------------
select
  '06_auth_fks' as section,
  tc.table_schema,
  tc.table_name,
  kcu.column_name,
  ccu.table_schema as ref_schema,
  ccu.table_name   as ref_table,
  ccu.column_name  as ref_column,
  rc.delete_rule
from information_schema.table_constraints tc
join information_schema.key_column_usage kcu
  on kcu.constraint_name = tc.constraint_name
 and kcu.constraint_schema = tc.constraint_schema
join information_schema.constraint_column_usage ccu
  on ccu.constraint_name = tc.constraint_name
 and ccu.constraint_schema = tc.constraint_schema
join information_schema.referential_constraints rc
  on rc.constraint_name = tc.constraint_name
 and rc.constraint_schema = tc.constraint_schema
where tc.constraint_type = 'FOREIGN KEY'
  and ccu.table_schema = 'auth'
  and ccu.table_name = 'users'
order by tc.table_name, kcu.column_name;

-- 07. Enum types in public ---------------------------------------------------
select
  '07_enums' as section,
  t.typname as enum_name,
  e.enumlabel as enum_value,
  e.enumsortorder as sort_order
from pg_type t
join pg_enum e on e.enumtypid = t.oid
join pg_namespace n on n.oid = t.typnamespace
where n.nspname = 'public'
order by t.typname, e.enumsortorder;

-- 08. RLS policies -----------------------------------------------------------
select
  '08_policies' as section,
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

-- 09. RLS enabled/forced per table ------------------------------------------
select
  '09_rls_state' as section,
  n.nspname as schema,
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where c.relkind = 'r'
  and n.nspname = 'public'
order by c.relname;

-- 10. Lead status distribution ----------------------------------------------
select
  '10_lead_status' as section,
  status,
  count(*) as leads
from public.leads
group by status
order by leads desc;

-- 11. Lead activity type + outcome distribution -----------------------------
select
  '11_lead_activity_types' as section,
  type,
  count(*) as activities
from public.lead_activities
group by type
order by activities desc;

select
  '11b_lead_activity_outcomes' as section,
  coalesce(outcome, '(null)') as outcome,
  count(*) as activities
from public.lead_activities
group by outcome
order by activities desc;

-- 12. Does everything the next tasks need already exist? --------------------
select
  '12_capabilities' as section,
  exists (select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'projects'
            and column_name = 'publish_at')                 as projects_publish_at,
  exists (select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'projects'
            and column_name = 'commission_rate')            as projects_commission_rate,
  exists (select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'projects'
            and column_name = 'maintenance_per_sqft')       as projects_maintenance_per_sqft,
  exists (select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'projects'
            and column_name = 'parking_charge')             as projects_parking_charge,
  exists (select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'leads'
            and column_name = 'cancelled_at')               as leads_cancelled_at,
  exists (select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'leads'
            and column_name = 'cancel_reason')              as leads_cancel_reason,
  exists (select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'leads'
            and column_name = 'reschedule_count')           as leads_reschedule_count,
  exists (select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'leads'
            and column_name = 'deleted_at')                 as leads_deleted_at,
  exists (select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'leads'
            and column_name = 'anonymized_at')              as leads_anonymized_at,
  exists (select 1 from information_schema.tables
          where table_schema = 'public'
            and table_name = 'project_daily_stats')         as table_project_daily_stats,
  exists (select 1 from information_schema.tables
          where table_schema = 'public'
            and table_name = 'advisors')                    as table_advisors,
  exists (select 1 from information_schema.tables
          where table_schema = 'public'
            and table_name = 'admin_audit_log')             as table_admin_audit_log,
  exists (select 1 from pg_proc p
          join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public'
            and p.proname = 'delete_user_data')             as fn_delete_user_data,
  exists (select 1 from pg_proc p
          join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public'
            and p.proname = 'dashboard_stats')              as fn_dashboard_stats;

-- 13. Columns relevant to the blocked tasks --------------------------------
select
  '13_relevant_columns' as section,
  table_name,
  column_name,
  data_type,
  is_nullable,
  column_default,
  is_generated,
  generation_expression
from information_schema.columns
where table_schema = 'public'
  and (
    column_name ilike '%follow_up%'
    or column_name ilike '%publish%'
    or column_name ilike '%parking%'
    or column_name ilike '%maintenance%'
    or column_name ilike '%commission%'
    or column_name ilike '%cancel%'
    or column_name ilike '%reschedule%'
    or column_name ilike '%deleted%'
    or column_name ilike '%anonym%'
    or column_name ilike '%consult%'
  )
order by table_name, column_name;

-- 14. Triggers in public -----------------------------------------------------
select
  '14_triggers' as section,
  event_object_table as table_name,
  trigger_name,
  action_timing,
  event_manipulation,
  action_statement
from information_schema.triggers
where trigger_schema = 'public'
order by event_object_table, trigger_name, event_manipulation;

-- 15. Views in public --------------------------------------------------------
select
  '15_views' as section,
  schemaname,
  viewname,
  definition
from pg_views
where schemaname = 'public'
order by viewname;

-- 16. Row counts for the tables the next tasks touch ------------------------
select '16_counts' as section, 'projects'        as table_name, count(*) as rows from public.projects
union all
select '16_counts', 'unit_configs',    count(*) from public.unit_configs
union all
select '16_counts', 'leads',           count(*) from public.leads
union all
select '16_counts', 'lead_activities', count(*) from public.lead_activities
union all
select '16_counts', 'advisors',        count(*) from public.advisors
union all
select '16_counts', 'admin_audit_log', count(*) from public.admin_audit_log
union all
select '16_counts', 'saved_projects',  count(*) from public.saved_projects
union all
select '16_counts', 'user_profiles',   count(*) from public.user_profiles;
