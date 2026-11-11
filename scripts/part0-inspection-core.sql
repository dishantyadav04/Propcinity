-- Part 0 follow-up — READ-ONLY, compact single result set (section | item | value)
-- Covers only the tables/facts needed for U6, U7, A4a, A6, A3.

with caps as (
  select 'projects.publish_at' as item,
         exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='projects' and column_name='publish_at') as present
  union all select 'projects.commission_rate',
         exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='projects' and column_name='commission_rate')
  union all select 'projects.maintenance_per_sqft',
         exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='projects' and column_name='maintenance_per_sqft')
  union all select 'projects.parking_charge',
         exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='projects' and column_name='parking_charge')
  union all select 'leads.cancelled_at',
         exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='leads' and column_name='cancelled_at')
  union all select 'leads.cancel_reason',
         exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='leads' and column_name='cancel_reason')
  union all select 'leads.reschedule_count',
         exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='leads' and column_name='reschedule_count')
  union all select 'leads.deleted_at',
         exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='leads' and column_name='deleted_at')
  union all select 'leads.anonymized_at',
         exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='leads' and column_name='anonymized_at')
  union all select 'table.project_daily_stats',
         exists (select 1 from information_schema.tables
                 where table_schema='public' and table_name='project_daily_stats')
  union all select 'function.delete_user_data',
         exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
                 where n.nspname='public' and p.proname='delete_user_data')
  union all select 'function.dashboard_stats',
         exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
                 where n.nspname='public' and p.proname='dashboard_stats')
)
select * from (

  select 'A_capabilities'::text as section, item::text,
         case when present then 'YES' else 'no' end as value
  from caps

  union all
  select 'B_relevant_columns', (table_name || '.' || column_name)::text,
         concat_ws(' | ', data_type,
           'null=' || is_nullable,
           'default=' || coalesce(column_default, '-'),
           'generated=' || is_generated,
           case when generation_expression <> '' then 'expr=' || generation_expression end)
  from information_schema.columns
  where table_schema = 'public'
    and (
      column_name ilike '%publish%'
      or column_name ilike '%commission%'
      or column_name ilike '%maintenance%'
      or column_name ilike '%parking%'
      or column_name ilike '%cancel%'
      or column_name ilike '%reschedule%'
      or column_name ilike '%deleted%'
      or column_name ilike '%anonym%'
      or column_name ilike '%consult%'
      or column_name ilike '%price_per_sqft%'
      or (table_name = 'leads' and column_name in
          ('status','preferred_date','preferred_time','site_visit_at','next_follow_up_at',
           'first_contacted_at','last_contacted_at','assigned_to','lost_reason','created_at'))
    )

  union all
  select 'C_constraints', (tc.table_name || ' :: ' || tc.constraint_name)::text,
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
             select rc.delete_rule from information_schema.referential_constraints rc
             where rc.constraint_name = tc.constraint_name
               and rc.constraint_schema = tc.constraint_schema), '-'),
           'check=' || coalesce((
             select cc.check_clause from information_schema.check_constraints cc
             where cc.constraint_name = tc.constraint_name
               and cc.constraint_schema = tc.constraint_schema), '-'))
  from information_schema.table_constraints tc
  where tc.table_schema = 'public'
    and tc.table_name in ('leads','lead_activities','projects','unit_configs',
                          'advisors','admin_audit_log','user_profiles',
                          'saved_projects','admin_settings','blogs')

  union all
  select 'D_functions',
         (n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')')::text,
         concat_ws(' | ', pg_get_function_result(p.oid),
           case when p.prosecdef then 'SECURITY DEFINER' else 'SECURITY INVOKER' end)
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and (p.proname ilike '%delete%' or p.proname ilike '%stat%'
      or p.proname ilike '%dashboard%' or p.proname ilike '%project%'
      or p.proname ilike '%lead%' or p.proname ilike '%analytic%'
      or p.proname ilike '%daily%' or p.proname ilike '%user%'
      or p.proname ilike '%audit%')

  union all
  select 'E_lead_status', status::text, count(*)::text
  from public.leads group by status

  union all
  select 'E_activity_type', type::text, count(*)::text
  from public.lead_activities group by type

  union all
  select 'F_policies', (tablename || ' :: ' || policyname)::text,
         concat_ws(' | ', cmd::text,
           'roles=' || array_to_string(roles, ','),
           'using=' || coalesce(qual, '-'),
           'check=' || coalesce(with_check, '-'))
  from pg_policies
  where schemaname = 'public'
    and tablename in ('leads','lead_activities','projects','unit_configs',
                      'advisors','admin_audit_log','user_profiles',
                      'saved_projects','admin_settings')

  union all
  select 'G_auth_fks', (tc.table_name || '.' || kcu.column_name)::text,
         ('ref=' || ccu.table_schema || '.' || ccu.table_name || '.' || ccu.column_name ||
          ' | on_delete=' || rc.delete_rule)::text
  from information_schema.table_constraints tc
  join information_schema.key_column_usage kcu
    on kcu.constraint_name = tc.constraint_name and kcu.constraint_schema = tc.constraint_schema
  join information_schema.constraint_column_usage ccu
    on ccu.constraint_name = tc.constraint_name and ccu.constraint_schema = tc.constraint_schema
  join information_schema.referential_constraints rc
    on rc.constraint_name = tc.constraint_name and rc.constraint_schema = tc.constraint_schema
  where tc.constraint_type = 'FOREIGN KEY'
    and ccu.table_schema = 'auth' and ccu.table_name = 'users'

) q
order by section, item;
