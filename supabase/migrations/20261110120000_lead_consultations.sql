-- U6 — Consultation lifecycle (cancel / reschedule)
--
-- Additive and safe on a live database.
--
-- Semantics:
--   * A consultation is a lead with journey_stage = 'consultation_requested'
--     and a scheduled site_visit_at.
--   * Rescheduling keeps the lead active: update site_visit_at and bump
--     reschedule_count, then log a 'consultation_rescheduled' activity.
--   * Cancelling records when/why. The lead stays in the CRM for reporting but
--     drops out of the active-consultations view (cancelled_at is not null).
--     Callers may also move it to closed_lost if the buyer is truly gone.

alter table leads
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancel_reason text,
  add column if not exists reschedule_count integer not null default 0;

alter table leads drop constraint if exists leads_cancel_reason_check;
alter table leads add constraint leads_cancel_reason_check
  check (
    cancel_reason is null
    or cancel_reason in ('buyer_cancelled', 'no_show', 'date_conflict', 'other')
  );

alter table leads drop constraint if exists leads_reschedule_count_check;
alter table leads add constraint leads_reschedule_count_check
  check (reschedule_count >= 0);

-- Activity timeline needs to record the two new consultation events.
alter table lead_activities drop constraint if exists lead_activities_type_check;
alter table lead_activities add constraint lead_activities_type_check
  check (type in (
    'note', 'call', 'whatsapp', 'email',
    'status_change', 'assignment', 'follow_up', 'site_visit', 'system',
    'consultation_cancelled', 'consultation_rescheduled'
  ));

-- Active consultations are read by the CRM view/count endpoints.
create index if not exists leads_active_consultation_idx
  on leads (site_visit_at)
  where journey_stage = 'consultation_requested' and cancelled_at is null;

create index if not exists leads_cancelled_at_idx
  on leads (cancelled_at)
  where cancelled_at is not null;
