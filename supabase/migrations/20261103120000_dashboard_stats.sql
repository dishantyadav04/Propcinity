-- Dashboard aggregates in one round trip. The old route loaded every lead row
-- into the app to count intents, which grows linearly with the table. This
-- function keeps the work inside Postgres and returns a single JSON object.
--
-- Depends on 20261102_lead_crm.sql for the CRM columns.

create or replace function admin_dashboard_stats()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with active as (
    select * from leads
    where status in ('new', 'contacted', 'site_visit_scheduled',
                     'site_visit_done', 'qualified', 'negotiating')
  )
  select jsonb_build_object(
    'total', (select count(*)::int from leads),
    'hot', (select count(*)::int from leads where intent_label = 'hot'),
    'warm', (select count(*)::int from leads where intent_label = 'warm'),
    'cold', (select count(*)::int from leads where intent_label = 'cold'),
    'new7d', (select count(*)::int from leads where created_at >= now() - interval '7 days'),
    'uncontacted', (select count(*)::int from active where first_contacted_at is null),
    'hotUncontacted', (select count(*)::int from active where intent_label = 'hot' and first_contacted_at is null),
    'overdue', (select count(*)::int from active where next_follow_up_at is not null and next_follow_up_at < now()),
    'dueToday', (select count(*)::int from active
      where next_follow_up_at >= now()
        and next_follow_up_at < date_trunc('day', now()) + interval '1 day'),
    'unassigned', (select count(*)::int from active where assigned_to is null),
    'siteVisitsThisWeek', (select count(*)::int from active
      where status = 'site_visit_scheduled'
        and site_visit_at >= now()
        and site_visit_at <= now() + interval '7 days'),
    'won', (select count(*)::int from leads where status = 'closed_won'),
    'lost', (select count(*)::int from leads where status in ('closed_lost', 'rejected')),
    'pipeline', (
      select coalesce(jsonb_object_agg(status, total), '{}'::jsonb)
      from (
        select status, count(*)::int as total
        from active
        group by status
      ) counts
    )
  );
$$;

revoke all on function admin_dashboard_stats() from public;
grant execute on function admin_dashboard_stats() to service_role;
