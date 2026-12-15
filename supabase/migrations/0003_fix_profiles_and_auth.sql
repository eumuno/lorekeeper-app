-- ============================================================================
-- Lorekeeper — Migration 0003: Fix Profiles Grants, Triggers, RLS, and Backfill
-- Idempotent migration. Paste and run directly in the Supabase SQL Editor.
-- ============================================================================

-- 1. Ensure schema & table grants are explicitly configured for authenticated users
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Profiles: authenticated users may read and update their own row (protected by RLS + triggers)
REVOKE ALL ON public.profiles FROM anon, authenticated;
GRANT SELECT, UPDATE ON public.profiles TO authenticated;

-- Restricted auth tables: never directly accessible by anon or authenticated roles
REVOKE ALL ON public.user_recovery_codes FROM anon, authenticated;
REVOKE ALL ON public.auth_rate_limits FROM anon, authenticated;

-- App data tables: authenticated users manage only their own rows (protected by RLS)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.folders TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.documents TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.characters TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tags TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.document_tags TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.character_tags TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.document_versions TO authenticated;

-- 2. Harden trigger functions with explicit search_path and execute permissions
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_profile_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'profile_id_immutable';
  END IF;

  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'profile_created_at_immutable';
  END IF;

  IF NEW.username IS DISTINCT FROM OLD.username
     AND coalesce(current_setting('lorekeeper.allow_username_change', true), '') <> 'true'
     AND current_user <> 'service_role' THEN
    RAISE EXCEPTION 'username_change_requires_controlled_flow';
  END IF;

  RETURN NEW;
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_updated_at() TO authenticated;
GRANT EXECUTE ON FUNCTION public.protect_profile_columns() TO authenticated;

-- Ensure triggers on public.profiles exist and are attached in order
DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_profiles_protect_columns ON public.profiles;
CREATE TRIGGER trg_profiles_protect_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_columns();

-- 3. Ensure handle_new_user is idempotent on conflict
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_username TEXT;
  v_language TEXT;
BEGIN
  v_username := lower(trim(coalesce(NEW.raw_user_meta_data->>'username', '')));
  v_language := coalesce(NEW.raw_user_meta_data->>'language', 'en');

  IF v_language NOT IN ('en', 'pt-BR') THEN
    v_language := 'en';
  END IF;

  IF v_username !~ '^[a-z0-9._-]{3,24}$' THEN
    RAISE EXCEPTION 'invalid_username';
  END IF;

  INSERT INTO public.profiles (id, username, language)
  VALUES (NEW.id, v_username, v_language)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 4. Re-verify Row Level Security policies on public.profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- 5. Backfill any existing auth.users rows that do not yet have a profile row
INSERT INTO public.profiles (id, username, language)
SELECT
  u.id,
  lower(trim(u.raw_user_meta_data->>'username')) AS username,
  CASE
    WHEN u.raw_user_meta_data->>'language' IN ('en', 'pt-BR')
      THEN u.raw_user_meta_data->>'language'
    ELSE 'en'
  END AS language
FROM auth.users u
LEFT JOIN public.profiles p ON p.id = u.id
WHERE p.id IS NULL
  AND lower(trim(coalesce(u.raw_user_meta_data->>'username', ''))) ~ '^[a-z0-9._-]{3,24}$'
ON CONFLICT (id) DO NOTHING;

-- 6. Reload PostgREST schema cache so updated grants/policies apply immediately
NOTIFY pgrst, 'reload schema';
