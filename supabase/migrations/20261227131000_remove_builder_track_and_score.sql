-- Remove builder track-record columns and builder_score / score_breakdown.
-- Recreates projects_public without builder_score / score_breakdown while preserving
-- grants, then drops the removed columns from projects and builders.
-- Do not run directly against production without backup and review.

do $$
declare
  cols text;
  allowlist text[] := array[
    'id','slug','name',
    'builder_id','builder_name','builder_logo',
    'builder_years_experience','builder_completed_projects',
    'builder_cities','builder_top_projects','builder_description',
    'location','city','lat','lng','tagline','description',
    'rera_id','rera_status','rera_expiry','rera_link',
    'possession_date','rera_possession_date',
    'land_parcel_acres','total_towers','floors_per_tower',
    'pros','cons','amenities','internal_amenities','external_amenities',
    'nearby_locations','master_plan_images','rera_registrations',
    'images','brochure_url','floor_plan_images',
    'construction_status','construction_percent',
    'litigation','litigation_details','legal_notes',
    'commencement_certificate','occupancy_certificate',
    'payment_plans','bank_approvals',
    'is_published','created_at','updated_at',
    'maintenance_per_sqft'
  ];
begin
  select string_agg(t.a, ', ' order by t.ord)
    into cols
  from unnest(allowlist) with ordinality as t(a, ord)
  where exists (
    select 1
    from information_schema.columns c
    where c.table_schema = 'public'
      and c.table_name = 'projects'
      and c.column_name = t.a
  );

  if cols is null then
    raise exception 'projects_public: no allowlisted columns exist on projects';
  end if;

  execute 'drop view if exists projects_public';
  execute format(
    'create view projects_public as select %s from projects where is_published = true',
    cols
  );
end $$;

grant select on projects_public to anon, authenticated;

alter table projects
  drop column if exists builder_score,
  drop column if exists score_breakdown;

alter table builders
  drop column if exists on_time_delivery_percent,
  drop column if exists avg_delay_months,
  drop column if exists legal_cases,
  drop column if exists customer_complaints,
  drop column if exists refund_disputes,
  drop column if exists established_year,
  drop column if exists builder_score,
  drop column if exists score_breakdown;

notify pgrst, 'reload schema';
