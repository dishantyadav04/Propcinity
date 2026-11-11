-- F1 — Expose the cost-of-ownership input on the public project view
--
-- The public project page reads from projects_public, but the view never
-- exposed maintenance_per_sqft, so the cost-of-ownership panel always fell
-- back to an estimate even when an admin entered the real figure.
--
-- The view is rebuilt from an explicit allowlist intersected with the columns
-- that actually exist on projects. This matters because environments differ:
-- the live database has no projects.builder_score / projects.score_breakdown
-- (those live on builders), and a hard-coded select list aborts the whole
-- create view when one column is missing.
--
-- parking_charge is deliberately NOT included: the quoted unit price is
-- inclusive of parking, so there is no such column and no public field.
-- Internal columns (commission_rate, publish_at) stay private.
--
-- Additive and safe on a live database.

alter table projects
  add column if not exists maintenance_per_sqft numeric;

do $$
declare
  cols text;
  allowlist text[] := array[
    'id','slug','name',
    'builder_id','builder_name','builder_logo',
    'builder_years_experience','builder_completed_projects',
    'builder_cities','builder_top_projects','builder_description',
    'builder_score','score_breakdown',
    'location','city','lat','lng','tagline','description',
    'rera_id','rera_status','rera_expiry','rera_link',
    'possession_date','rera_possession_date',
    'land_parcel_acres','total_towers','floors_per_tower',
    'pros','cons','amenities','internal_amenities','external_amenities',
    'nearby_locations','master_plan_images','rera_registrations',
    'images','videos','brochure_url','floor_plan_images',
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

notify pgrst, 'reload schema';
