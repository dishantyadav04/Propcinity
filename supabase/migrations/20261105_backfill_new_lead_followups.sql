-- Existing never-contacted consultation leads become due now so they appear in the Today view.
update leads
set next_follow_up_at = coalesce(created_at, now())
where status = 'new'
  and next_follow_up_at is null
  and journey_stage = 'consultation_requested';
