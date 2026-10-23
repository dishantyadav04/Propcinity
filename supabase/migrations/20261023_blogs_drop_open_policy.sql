-- Security fix: the original "Service role full access" policy on `blogs`
-- had no `TO service_role`, so it applied to EVERY role — including the public
-- anon key — allowing anyone to INSERT/UPDATE/DELETE blog rows.
--
-- The service-role client used by admin CRUD bypasses RLS entirely, so this
-- policy was never needed. The "Public read published blogs" SELECT policy
-- remains in place for anonymous reads.

DROP POLICY IF EXISTS "Service role full access" ON blogs;
