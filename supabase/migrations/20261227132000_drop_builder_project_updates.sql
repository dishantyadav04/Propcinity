-- Drop obsolete builder_project_updates table.
-- Before applying to production, verify row count:
--   SELECT count(*) FROM builder_project_updates;

drop table if exists builder_project_updates;

notify pgrst, 'reload schema';
