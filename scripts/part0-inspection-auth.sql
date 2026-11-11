-- Part 0 follow-up #2 — READ-ONLY, compact (section | item | value)
-- Only the pieces missing from the previous paste: functions, policies,
-- auth.users foreign keys, and status/activity distributions.

select 'D_functions'::text as section,
       (n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')')::text as item,
       coalesce(pg_get_function_result(p.oid), '-')::text as value
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'

union all
select 'F_policies', (tablename || ' :: ' || policyname)::text,
       concat_ws(' | ', cmd::text, 'roles=' || array_to_string(roles, ','),
                 'using=' || coalesce(qual, '-'), 'check=' || coalesce(with_check, '-'))
from pg_policies
where schemaname = 'public'
  and tablename in ('leads','lead_activities','projects','unit_configs','advisors',
                    'admin_audit_log','user_profiles','saved_projects','user_intents',
                    'rejected_projects','admin_settings','ai_chat_messages','user_dashboard_picks')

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

union all
select 'H_lead_status', status::text, count(*)::text
from public.leads group by status

union all
select 'H_activity_type', type::text, count(*)::text
from public.lead_activities group by type

union all
select 'H_activity_outcome', coalesce(outcome, '(null)')::text, count(*)::text
from public.lead_activities group by outcome

order by section, item;
