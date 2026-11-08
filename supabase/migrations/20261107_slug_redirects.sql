-- Slug history: every time a project/blog slug changes, remember old -> new so the
-- old URL 308-redirects instead of becoming a 404/noindex page. Additive & safe on a live DB.

create table if not exists slug_redirects (
  entity_type text not null check (entity_type in ('project', 'blog')),
  old_slug    text not null,
  new_slug    text not null,
  created_at  timestamptz not null default now(),
  primary key (entity_type, old_slug)
);

alter table slug_redirects enable row level security;

-- Public read is fine: the table only holds URL slugs that were already public.
drop policy if exists "slug_redirects public read" on slug_redirects;
create policy "slug_redirects public read" on slug_redirects
  for select using (true);

create or replace function record_slug_change() returns trigger
language plpgsql as $$
declare
  etype text := tg_argv[0];
begin
  if new.slug is distinct from old.slug then
    -- Renaming back to a slug that used to redirect: drop that stale redirect (avoids loops).
    delete from slug_redirects where entity_type = etype and old_slug = new.slug;
    -- Collapse chains: A->B then B->C makes A->C (one hop only).
    update slug_redirects set new_slug = new.slug
      where entity_type = etype and new_slug = old.slug;
    insert into slug_redirects (entity_type, old_slug, new_slug)
      values (etype, old.slug, new.slug)
      on conflict (entity_type, old_slug) do update set new_slug = excluded.new_slug;
  end if;
  return new;
end;
$$;

drop trigger if exists projects_slug_history on projects;
create trigger projects_slug_history
  after update of slug on projects
  for each row execute function record_slug_change('project');

drop trigger if exists blogs_slug_history on blogs;
create trigger blogs_slug_history
  after update of slug on blogs
  for each row execute function record_slug_change('blog');
