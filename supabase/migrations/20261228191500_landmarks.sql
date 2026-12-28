-- Master catalog of curated nearby landmarks (schools, hospitals, metros, IT parks, malls, etc.).
-- Distances from each project's lat/lng are calculated once via OSRM (with Haversine fallback)
-- and stored in projects.nearby_locations so admins never have to re-enter nearby places per project.

create table if not exists landmarks (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  category    text not null
              check (category in (
                'school', 'hospital', 'mall', 'supermarket', 'metro',
                'it_park', 'park', 'restaurant', 'bank', 'pharmacy', 'other'
              )),
  city        text not null,
  locality    text,
  lat         double precision not null check (lat >= -90 and lat <= 90),
  lng         double precision not null check (lng >= -180 and lng <= 180),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Prevent duplicate landmarks with the same name & category in the same city.
create unique index if not exists landmarks_city_name_category_uniq
  on landmarks (lower(trim(city)), lower(trim(name)), category);

-- Fast lookup of active landmarks for a city when calculating project nearby distances.
create index if not exists landmarks_active_city_category_idx
  on landmarks (lower(trim(city)), category)
  where is_active = true;

alter table landmarks enable row level security;

create policy "Public read active landmarks"
  on landmarks for select
  using (is_active = true);

-- No insert/update/delete policies: only the service role (admin API) can write.
