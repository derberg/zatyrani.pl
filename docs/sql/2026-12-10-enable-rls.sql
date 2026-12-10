-- Turn on Row Level Security for every table in the public schema.
-- Supabase advisor rls_disabled_in_public, 2026-12-06: with RLS off, anyone holding the
-- anon key can read, change and delete every row through the REST API.
-- The API and the scripts use SUPABASE_SERVICE_ROLE_KEY, which skips RLS, so no policies
-- are needed. The anon key gets no access at all.
-- Run this only after the deployment that switched the API to the service role key is live.

-- Tables that still have RLS off:
SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity ORDER BY 1;

DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;

-- Expect no rows:
SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity;

-- RLS does not protect views or SECURITY DEFINER functions: they run as their owner.
-- Both queries should return no rows. For a view that shows up, run
-- ALTER VIEW public.<name> SET (security_invoker = true); for a function, run
-- REVOKE EXECUTE ON FUNCTION public.<name>(<args>) FROM anon, authenticated;
SELECT viewname FROM pg_views WHERE schemaname = 'public'
UNION ALL
SELECT matviewname FROM pg_matviews WHERE schemaname = 'public';

SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.prosecdef;
