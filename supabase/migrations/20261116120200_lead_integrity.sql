-- Lead integrity: clean impossible data first, then add constraints NOT VALID and
-- VALIDATE them so the migration is safe on a live database.

-- 1) Clean impossible data before constraining it
update leads set status = 'new' where status is null or status not in
  ('new','contacted','site_visit_scheduled','site_visit_done','qualified','negotiating','closed_won','closed_lost','rejected');

update leads set closed_value = null where closed_value is not null and status <> 'closed_won';
update leads set lost_reason  = null where lost_reason  is not null and status not in ('closed_lost','rejected');

-- A cancelled consultation can't also be "visit scheduled"
update leads
   set status = 'contacted', status_changed_at = now(), site_visit_at = null
 where status = 'site_visit_scheduled' and cancelled_at is not null;

-- 2) Keep only the newest cold lead per user (merge manually first if you need the older data)
delete from leads l
 using (
   select id,
          row_number() over (partition by user_id order by created_at desc) as rn
     from leads
    where journey_stage = 'onboarding' and project_id is null and user_id is not null
 ) d
 where l.id = d.id and d.rn > 1;

-- 3) Constraints
alter table leads drop constraint if exists leads_status_check;
alter table leads add constraint leads_status_check
  check (status in ('new','contacted','site_visit_scheduled','site_visit_done','qualified',
                    'negotiating','closed_won','closed_lost','rejected')) not valid;
alter table leads validate constraint leads_status_check;

alter table leads drop constraint if exists leads_closed_value_status_check;
alter table leads add constraint leads_closed_value_status_check
  check (closed_value is null or status = 'closed_won') not valid;
alter table leads validate constraint leads_closed_value_status_check;

alter table leads drop constraint if exists leads_cancelled_not_scheduled_check;
alter table leads add constraint leads_cancelled_not_scheduled_check
  check (cancelled_at is null or status <> 'site_visit_scheduled') not valid;
alter table leads validate constraint leads_cancelled_not_scheduled_check;

create unique index if not exists leads_one_cold_per_user
  on leads (user_id)
  where journey_stage = 'onboarding' and project_id is null and user_id is not null;

-- Contact messages
update contact_messages set status = 'new' where status is null or status not in ('new','read','replied');
alter table contact_messages drop constraint if exists contact_messages_status_check;
alter table contact_messages add constraint contact_messages_status_check
  check (status in ('new','read','replied')) not valid;
alter table contact_messages validate constraint contact_messages_status_check;
