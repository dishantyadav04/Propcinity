-- ============================================================================
-- Part 0 — READ-ONLY schema inspection (SINGLE RESULT SET)
-- ============================================================================
-- Supabase's SQL Editor only renders the LAST statement's result. So this file
-- is one statement: every fact comes back as a row of (section, item, value).
--
-- After running, use the grid's export button (or Ctrl+A / Ctrl+C) and paste
-- the whole table back. Expect ~300-500 rows across sections 00-16.
--
-- SAFETY: read-only. Only SELECTs against system catalogs plus COUNT/GROUP BY.
-- ============================================================================

with caps as (
  select 'projects.publish_at' as item,
         exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='projects'
                   and column_name='publish_at') as present
  union all select 'projects.commission_rate',
         exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='projects'
                   and column_name='commission_rate')
  union all select 'projects.maintenance_per_sqft',
         exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='projects'
                   and column_name='maintenance_per_sqft')
  union all select 'projects.parking_charge',
         exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='projects'
                   and column_name='parking_charge')
  union all select 'leads.cancelled_at',
         exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='leads'
                   and column_name='cancelled_at')
  union all select 'leads.cancel_reason',
         exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='leads'
                   and column_name='cancel_reason')
  union all select 'leads.reschedule_count',
         exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='leads'
                   and column_name='reschedule_count')
  union all select 'leads.deleted_at',
         exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='leads'
                   and column_name='deleted_at')
  union all select 'leads.anonymized_at',
         exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='leads'
                   and column_name='anonymized_at')
  union all select 'table.project_daily_stats',
         exists (select 1 from information_schema.tables
                 where table_schema='public' and table_name='project_daily_stats')
  union all select 'table.advisors',
         exists (select 1 from information_schema.tables
                 where table_schema='public' and table_name='advisors')
  union all select 'table.admin_audit_log',
         exists (select 1 from information_schema.tables
                 where table_schema='public' and table_name='admin_audit_log')
  union all select 'function.delete_user_data',
         exists (select 1 from pg_proc p
                 join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname='public' and p.proname='delete_user_data')
  union all select 'function.dashboard_stats',
         exists (select 1 from pg_proc p
                 join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname='public' and p.proname='dashboard_stats')
  union all select 'function.project_daily_stats_refresh',
         exists (select 1 from pg_proc p
                 join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname='public' and p.proname like '%project%daily%')
)
select * from (

  -- 00. Environment ----------------------------------------------------------
  select '00_env'::text as section, 'server'::text as item, version()::text as value
  union all select '00_env', 'database', current_database()::text
  union all select '00_env', 'role', current_user::text
  union all select '00_env', 'inspected_at', now()::text

  -- 01. Tables ---------------------------------------------------------------
  union all
  select '01_tables', c.relname::text,
         format('rows~%s | size=%s | %s',
                c.reltuples::bigint,
                pg_size_pretty(pg_total_relation_size(c.oid)),
                coalesce(obj_description(c.oid, 'pg_class'), '(no comment)'))
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where c.relkind = 'r' and n.nspname = 'public'

  -- 02. Columns --------------------------------------------------------------
  union all
  select '02_columns', (table_name || '.' || column_name)::text,
         concat_ws(' | ',
           data_type,
           'null=' || is_nullable,
           'default=' || coalesce(column_default, '-'),
           'generated=' || is_generated,
           case when generation_expression <> ''
                then 'expr=' || generation_expression end)
  from information_schema.columns
  where table_schema = 'public'

  -- 03. Constraints ----------------------------------------------------------
  union all
  select '03_constraints', (tc.table_name || ' :: ' || tc.constraint_name)::text,
         concat_ws(' | ',
           tc.constraint_type,
           'cols=' || coalesce((
             select string_agg(k.column_name, ',' order by k.ordinal_position)
             from information_schema.key_column_usage k
             where k.constraint_name = tc.constraint_name
               and k.constraint_schema = tc.constraint_schema), '-'),
           'ref=' || coalesce((
             select ccu.table_schema || '.' || ccu.table_name || '.' || ccu.column_name
             from information_schema.constraint_column_usage ccu
             where ccu.constraint_name = tc.constraint_name
               and ccu.constraint_schema = tc.constraint_schema
             limit 1), '-'),
           'on_delete=' || coalesce((
             select rc.delete_rule
             from information_schema.referential_constraints rc
             where rc.constraint_name = tc.constraint_name
               and rc.constraint_schema = tc.constraint_schema), '-'),
           'check=' || coalesce((
             select cc.check_clause
             from information_schema.check_constraints cc
             where cc.constraint_name = tc.constraint_name
               and cc.constraint_schema = tc.constraint_schema), '-'))
  from information_schema.table_constraints tc
  where tc.table_schema = 'public'

  -- 04. Indexes --------------------------------------------------------------
  union all
  select '04_indexes', (tablename || ' :: ' || indexname)::text, indexdef::text
  from pg_indexes
  where schemaname = 'public'

  -- 05. Functions / RPCs -----------------------------------------------------
  union all
  select '05_functions',
         (n.nspname || '.' || p.proname || '(' ||
          pg_get_function_identity_arguments(p.oid) || ')')::text,
         concat_ws(' | ',
           pg_get_function_result(p.oid),
           case when p.prosecdef then 'SECURITY DEFINER' else 'SECURITY INVOKER' end,
           'volatility=' || p.provolatile::text)
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'

  -- 06. FKs to auth.users ----------------------------------------------------
  union all
  select '06_auth_fks', (tc.table_name || '.' || kcu.column_name)::text,
         ('ref=' || ccu.table_schema || '.' || ccu.table_name || '.' || ccu.column_name ||
          ' | on_delete=' || rc.delete_rule)::text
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

  -- 07. Enums ----------------------------------------------------------------
  union all
  select '07_enums', t.typname::text,
         string_agg(e.enumlabel, ', ' order by e.enumsortorder)::text
  from pg_type t
  join pg_enum e on e.enumtypid = t.oid
  join pg_namespace n on n.oid = t.typnamespace
  where n.nspname = 'public'
  group by t.typname

  -- 08. RLS policies ---------------------------------------------------------
  union all
  select '08_policies', (tablename || ' :: ' || policyname)::text,
         concat_ws(' | ',
           permissive::text,
           cmd::text,
           'roles=' || array_to_string(roles, ','),
           'using=' || coalesce(qual, '-'),
           'check=' || coalesce(with_check, '-'))
  from pg_policies
  where schemaname = 'public'

  -- 09. RLS state ------------------------------------------------------------
  union all
  select '09_rls_state', c.relname::text,
         ('rls=' || c.relrowsecurity::text || ' | forced=' || c.relforcerowsecurity::text)::text
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where c.relkind = 'r' and n.nspname = 'public'

  -- 10. Lead status distribution --------------------------------------------
  union all
  select '10_lead_status', status::text, count(*)::text
  from public.leads
  group by status

  -- 11. Lead activity type / outcome distribution ---------------------------
  union all
  select '11_activity_types', type::text, count(*)::text
  from public.lead_activities
  group by type
  union all
  select '11b_activity_outcomes', coalesce(outcome, '(null)')::text, count(*)::text
  from public.lead_activities
  group by outcome

  -- 12. Capability matrix ----------------------------------------------------
  union all
  select '12_capabilities', item::text, case when present then 'YES' else 'no' end
  from caps

  -- 13. Columns relevant to blocked tasks -----------------------------------
  union all
  select '13_relevant_columns', (table_name || '.' || column_name)::text,
         concat_ws(' | ',
           data_type,
           'null=' || is_nullable,
           'default=' || coalesce(column_default, '-'),
           'generated=' || is_generated,
           case when generation_expression <> ''
                then 'expr=' || generation_expression end)
  from information_schema.columns
  where table_schema = 'public'
    and (column_name ilike '%follow_up%'
      or column_name ilike '%publish%'
      or column_name ilike '%parking%'
      or column_name ilike '%maintenance%'
      or column_name ilike '%commission%'
      or column_name ilike '%cancel%'
      or column_name ilike '%reschedule%'
      or column_name ilike '%deleted%'
      or column_name ilike '%anonym%'
      or column_name ilike '%consult%')

  -- 14. Triggers -------------------------------------------------------------
  union all
  select '14_triggers', (event_object_table || ' :: ' || trigger_name)::text,
         concat_ws(' | ', action_timing, event_manipulation, action_statement)::text
  from information_schema.triggers
  where trigger_schema = 'public'

  -- 15. Views ----------------------------------------------------------------
  union all
  select '15_views', viewname::text, definition::text
  from pg_views
  where schemaname = 'public'

  -- 16. Row counts -----------------------------------------------------------
  union all select '16_counts', 'projects', count(*)::text from public.projects
  union all select '16_counts', 'unit_configs', count(*)::text from public.unit_configs
  union all select '16_counts', 'leads', count(*)::text from public.leads
  union all select '16_counts', 'lead_activities', count(*)::text from public.lead_activities
  union all select '16_counts', 'advisors', count(*)::text from public.advisors
  union all select '16_counts', 'admin_audit_log', count(*)::text from public.admin_audit_log
  union all select '16_counts', 'saved_projects', count(*)::text from public.saved_projects
  union all select '16_counts', 'user_profiles', count(*)::text from public.user_profiles

) q
order by section, item;
