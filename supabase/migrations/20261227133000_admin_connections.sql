-- Admin connections migration:
-- 1. Link loan callback leads to loan_products (bank_product_id)
-- 2. Per-bank woman co-applicant rate concession on loan_products
-- 3. Tighten admin_settings RLS to service-role only (drop permissive public policy)
-- 4. Update projects_public view so due scheduled projects (publish_at <= now()) go live on time
-- Do not run directly against production without backup and review.

alter table leads
  add column if not exists bank_product_id uuid references loan_products(id) on delete set null;

create index if not exists leads_bank_product_id_idx
  on leads (bank_product_id)
  where bank_product_id is not null;

alter table loan_products
  add column if not exists woman_concession_pct numeric(4,2) not null default 0;

-- Fix overly permissive policy on admin_settings so only service_role can read/write directly.
alter table admin_settings enable row level security;
drop policy if exists "Service role only" on admin_settings;

-- Rebuild projects_public to treat due scheduled projects (publish_at <= now()) as live
-- while keeping videos, builder_score, and score_breakdown excluded.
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
    'create view projects_public as select %s from projects where is_published = true or (publish_at is not null and publish_at <= now())',
    cols
  );
end $$;

grant select on projects_public to anon, authenticated;

notify pgrst, 'reload schema';
