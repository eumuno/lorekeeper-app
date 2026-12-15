-- ============================================================================
-- Lorekeeper — Migration 0004: Explicit service_role Grants on public Schema
-- Idempotent migration. Paste and run directly in the Supabase SQL Editor.
-- Note: BYPASSRLS only bypasses RLS policies, not PostgreSQL table GRANTs.
-- ============================================================================

-- 1. Schema usage for service_role
GRANT USAGE ON SCHEMA public TO service_role;

-- 2. Explicit table grants for Edge Functions (recover-account) & admin flows
GRANT ALL PRIVILEGES ON TABLE public.profiles TO service_role;
GRANT ALL PRIVILEGES ON TABLE public.user_recovery_codes TO service_role;
GRANT ALL PRIVILEGES ON TABLE public.auth_rate_limits TO service_role;

-- 3. Explicit table grants on remaining application tables for future admin/Edge Function flows
GRANT ALL PRIVILEGES ON TABLE public.folders TO service_role;
GRANT ALL PRIVILEGES ON TABLE public.documents TO service_role;
GRANT ALL PRIVILEGES ON TABLE public.characters TO service_role;
GRANT ALL PRIVILEGES ON TABLE public.tags TO service_role;
GRANT ALL PRIVILEGES ON TABLE public.document_tags TO service_role;
GRANT ALL PRIVILEGES ON TABLE public.character_tags TO service_role;
GRANT ALL PRIVILEGES ON TABLE public.document_versions TO service_role;

-- 4. Sequences & functions in public schema for service_role
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- 5. Keep restricted auth tables strictly inaccessible to anon and authenticated roles
REVOKE ALL ON public.user_recovery_codes FROM anon, authenticated;
REVOKE ALL ON public.auth_rate_limits FROM anon, authenticated;

-- 6. Reload PostgREST schema cache so updated grants take effect immediately
NOTIFY pgrst, 'reload schema';
