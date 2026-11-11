-- F1 — Expose the cost-of-ownership input on the public project view
--
-- The public project page reads from projects_public, but the view never
-- exposed maintenance_per_sqft (added in 20261110121000_project_scheduled_
-- publish.sql). As a result the cost-of-ownership panel always fell back to an
-- estimate even when an admin had entered the real figure.
--
-- parking_charge is deliberately NOT included: the quoted unit price is
-- inclusive of parking, so there is no such column and no public field.
-- Internal columns (commission_rate, publish_at) stay private.
--
-- Additive and safe on a live database. Based on the latest view definition in
-- 20260821120000_add_builder_id_to_projects_public.sql.

drop view if exists projects_public;

create view projects_public as
  select
    id, slug, name,
    builder_id, builder_name, builder_logo,
    builder_years_experience, builder_completed_projects,
    builder_cities, builder_top_projects, builder_description,
    builder_score, score_breakdown,
    location, city, lat, lng, tagline, description,
    rera_id, rera_status, rera_expiry, rera_link,
    possession_date, rera_possession_date,
    land_parcel_acres, total_towers, floors_per_tower,
    pros, cons, amenities, internal_amenities, external_amenities,
    nearby_locations, master_plan_images, rera_registrations,
    images, videos, brochure_url, floor_plan_images,
    construction_status, construction_percent,
    litigation, litigation_details, legal_notes,
    commencement_certificate, occupancy_certificate,
    payment_plans, bank_approvals,
    is_published, created_at, updated_at,
    maintenance_per_sqft
  from projects
  where is_published = true;

grant select on projects_public to anon, authenticated;
