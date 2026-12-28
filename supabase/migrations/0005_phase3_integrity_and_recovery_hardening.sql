-- ============================================================================
-- Lorekeeper — Migration 0005: Phase 3 Integrity & Recovery Hardening
-- Idempotent migration. Paste and run directly in the Supabase SQL Editor.
--
-- Covers:
--   1. Atomic recovery rate limiting (with account + origin windows) & atomic
--      conditional recovery code consumption/rotation.
--   2. Signup trigger identity consistency (username <-> synthetic email).
--   3. Cross-user folder ownership enforcement via composite foreign keys.
--   4. Least-privilege service_role grants.
--   5. Folder cycle prevention trigger + atomic folder delete & tag RPCs.
--   6. Separate last_opened_at from updated_at on public.documents.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Recovery rate limiting & atomic conditional code rotation
-- ----------------------------------------------------------------------------
ALTER TABLE public.user_recovery_codes
  ADD COLUMN IF NOT EXISTS window_started_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now());

CREATE OR REPLACE FUNCTION public.consume_recovery_attempt(
  p_rate_key_hash TEXT,
  p_username TEXT,
  p_max_attempts INTEGER DEFAULT 5,
  p_window_seconds INTEGER DEFAULT 900,
  p_lockout_seconds INTEGER DEFAULT 900
)
RETURNS TABLE (
  allowed BOOLEAN,
  user_id UUID,
  code_hash TEXT,
  code_salt TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := timezone('utc', now());
  v_window INTERVAL := make_interval(secs => greatest(coalesce(p_window_seconds, 900), 60));
  v_lockout INTERVAL := make_interval(secs => greatest(coalesce(p_lockout_seconds, 900), 60));
  v_max INTEGER := greatest(coalesce(p_max_attempts, 5), 1);

  v_rate_attempts INTEGER;
  v_rate_window_start TIMESTAMPTZ;
  v_rate_locked_until TIMESTAMPTZ;

  v_profile_id UUID;
  v_user_attempts INTEGER;
  v_user_window_start TIMESTAMPTZ;
  v_user_locked_until TIMESTAMPTZ;
  v_code_hash TEXT;
  v_code_salt TEXT;
BEGIN
  IF p_rate_key_hash IS NULL OR char_length(trim(p_rate_key_hash)) < 16 THEN
    RAISE EXCEPTION 'invalid_rate_key';
  END IF;

  -- 1a. Ensure origin+username rate limit row exists and lock it atomically
  INSERT INTO public.auth_rate_limits (key_hash, action, attempts, window_started_at, locked_until)
  VALUES (p_rate_key_hash, 'recover_account', 0, v_now, NULL)
  ON CONFLICT (key_hash) DO NOTHING;

  SELECT rl.attempts, rl.window_started_at, rl.locked_until
    INTO v_rate_attempts, v_rate_window_start, v_rate_locked_until
  FROM public.auth_rate_limits rl
  WHERE rl.key_hash = p_rate_key_hash
  FOR UPDATE;

  IF v_rate_locked_until IS NOT NULL AND v_rate_locked_until > v_now THEN
    RETURN QUERY SELECT false, NULL::UUID, NULL::TEXT, NULL::TEXT;
    RETURN;
  END IF;

  IF v_rate_window_start IS NULL OR (v_rate_window_start + v_window) <= v_now THEN
    v_rate_attempts := 1;
    v_rate_window_start := v_now;
  ELSE
    v_rate_attempts := coalesce(v_rate_attempts, 0) + 1;
  END IF;

  IF v_rate_attempts >= v_max THEN
    v_rate_locked_until := v_now + v_lockout;
  ELSE
    v_rate_locked_until := NULL;
  END IF;

  UPDATE public.auth_rate_limits
  SET attempts = v_rate_attempts,
      window_started_at = v_rate_window_start,
      locked_until = v_rate_locked_until
  WHERE key_hash = p_rate_key_hash;

  -- 1b. Look up account by normalized username
  SELECT p.id
    INTO v_profile_id
  FROM public.profiles p
  WHERE lower(p.username) = lower(trim(coalesce(p_username, '')))
  LIMIT 1;

  IF v_profile_id IS NULL THEN
    RETURN QUERY SELECT true, NULL::UUID, NULL::TEXT, NULL::TEXT;
    RETURN;
  END IF;

  -- 1c. Lock per-account recovery row and enforce expiring attempt window
  SELECT rc.failed_attempts, rc.window_started_at, rc.locked_until, rc.code_hash, rc.code_salt
    INTO v_user_attempts, v_user_window_start, v_user_locked_until, v_code_hash, v_code_salt
  FROM public.user_recovery_codes rc
  WHERE rc.user_id = v_profile_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT true, v_profile_id, NULL::TEXT, NULL::TEXT;
    RETURN;
  END IF;

  IF v_user_locked_until IS NOT NULL AND v_user_locked_until > v_now THEN
    RETURN QUERY SELECT false, NULL::UUID, NULL::TEXT, NULL::TEXT;
    RETURN;
  END IF;

  IF v_user_window_start IS NULL OR (v_user_window_start + v_window) <= v_now THEN
    v_user_attempts := 1;
    v_user_window_start := v_now;
  ELSE
    v_user_attempts := coalesce(v_user_attempts, 0) + 1;
  END IF;

  IF v_user_attempts >= v_max THEN
    v_user_locked_until := v_now + v_lockout;
  ELSE
    v_user_locked_until := NULL;
  END IF;

  UPDATE public.user_recovery_codes
  SET failed_attempts = v_user_attempts,
      window_started_at = v_user_window_start,
      locked_until = v_user_locked_until
  WHERE user_recovery_codes.user_id = v_profile_id;

  RETURN QUERY SELECT true, v_profile_id, v_code_hash, v_code_salt;
END;
$$;

-- Atomically consume the current recovery code and install its rotated replacement.
-- Returns TRUE only if the expected hash+salt still matched (preventing parallel replay).
CREATE OR REPLACE FUNCTION public.rotate_recovery_code_if_matches(
  p_user_id UUID,
  p_expected_hash TEXT,
  p_expected_salt TEXT,
  p_next_hash TEXT,
  p_next_salt TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_user_id IS NULL
     OR char_length(coalesce(p_next_hash, '')) < 32
     OR char_length(coalesce(p_next_salt, '')) < 16 THEN
    RAISE EXCEPTION 'invalid_recovery_hash';
  END IF;

  UPDATE public.user_recovery_codes
  SET code_hash = p_next_hash,
      code_salt = p_next_salt,
      failed_attempts = 0,
      locked_until = NULL,
      window_started_at = timezone('utc', now())
  WHERE user_id = p_user_id
    AND code_hash = p_expected_hash
    AND code_salt = p_expected_salt;

  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.clear_recovery_rate_limit(
  p_rate_key_hash TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.auth_rate_limits
  WHERE key_hash = p_rate_key_hash;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Identity consistency in signup trigger (username <-> synthetic email)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_username TEXT;
  v_language TEXT;
  v_expected_email TEXT;
BEGIN
  v_username := lower(trim(coalesce(NEW.raw_user_meta_data->>'username', '')));
  v_language := coalesce(NEW.raw_user_meta_data->>'language', 'en');

  IF v_language NOT IN ('en', 'pt-BR') THEN
    v_language := 'en';
  END IF;

  IF v_username !~ '^[a-z0-9._-]{3,24}$' THEN
    RAISE EXCEPTION 'invalid_username';
  END IF;

  v_expected_email := 'u-' || v_username || '@accounts.lorekeeper.invalid';
  IF lower(trim(coalesce(NEW.email, ''))) <> v_expected_email THEN
    RAISE EXCEPTION 'identity_mismatch';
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

-- ----------------------------------------------------------------------------
-- 3. Enforce same-owner folder references via composite foreign keys
-- ----------------------------------------------------------------------------

-- 3a. Safe idempotent cleanup of any orphaned or cross-user folder references
UPDATE public.folders f
SET parent_id = NULL
WHERE f.parent_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM public.folders p
    WHERE p.id = f.parent_id
      AND p.user_id = f.user_id
  );

UPDATE public.documents d
SET folder_id = NULL
WHERE d.folder_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM public.folders f
    WHERE f.id = d.folder_id
      AND f.user_id = d.user_id
  );

UPDATE public.characters c
SET folder_id = NULL
WHERE c.folder_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM public.folders f
    WHERE f.id = c.folder_id
      AND f.user_id = c.user_id
  );

-- 3b. Unique target (id, user_id) on public.folders for composite FKs
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'folders_id_user_id_unique'
      AND conrelid = 'public.folders'::regclass
  ) THEN
    ALTER TABLE public.folders
      ADD CONSTRAINT folders_id_user_id_unique UNIQUE (id, user_id);
  END IF;
END;
$$;

-- 3c. Replace single-column folder FKs with owner-checked composite FKs
ALTER TABLE public.folders
  DROP CONSTRAINT IF EXISTS folders_parent_id_fkey;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'folders_parent_owner_fkey'
      AND conrelid = 'public.folders'::regclass
  ) THEN
    ALTER TABLE public.folders
      ADD CONSTRAINT folders_parent_owner_fkey
      FOREIGN KEY (parent_id, user_id)
      REFERENCES public.folders (id, user_id)
      ON DELETE SET NULL (parent_id);
  END IF;
END;
$$;

ALTER TABLE public.documents
  DROP CONSTRAINT IF EXISTS documents_folder_id_fkey;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'documents_folder_owner_fkey'
      AND conrelid = 'public.documents'::regclass
  ) THEN
    ALTER TABLE public.documents
      ADD CONSTRAINT documents_folder_owner_fkey
      FOREIGN KEY (folder_id, user_id)
      REFERENCES public.folders (id, user_id)
      ON DELETE SET NULL (folder_id);
  END IF;
END;
$$;

ALTER TABLE public.characters
  DROP CONSTRAINT IF EXISTS characters_folder_id_fkey;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'characters_folder_owner_fkey'
      AND conrelid = 'public.characters'::regclass
  ) THEN
    ALTER TABLE public.characters
      ADD CONSTRAINT characters_folder_owner_fkey
      FOREIGN KEY (folder_id, user_id)
      REFERENCES public.folders (id, user_id)
      ON DELETE SET NULL (folder_id);
  END IF;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Folder hierarchy cycle prevention trigger
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_folder_cycle()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_has_cycle BOOLEAN := false;
BEGIN
  IF NEW.parent_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.parent_id = NEW.id THEN
    RAISE EXCEPTION 'folder_cycle_detected' USING ERRCODE = '23514';
  END IF;

  WITH RECURSIVE ancestors AS (
    SELECT f.id, f.parent_id, 1 AS depth
    FROM public.folders f
    WHERE f.id = NEW.parent_id
      AND f.user_id = NEW.user_id
    UNION ALL
    SELECT p.id, p.parent_id, a.depth + 1
    FROM public.folders p
    INNER JOIN ancestors a ON p.id = a.parent_id
    WHERE p.user_id = NEW.user_id
      AND a.depth < 100
      AND a.id <> NEW.id
  )
  SELECT EXISTS (
    SELECT 1
    FROM ancestors
    WHERE id = NEW.id OR depth >= 100
  )
  INTO v_has_cycle;

  IF v_has_cycle THEN
    RAISE EXCEPTION 'folder_cycle_detected' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_folders_prevent_cycle ON public.folders;
CREATE TRIGGER trg_folders_prevent_cycle
  BEFORE INSERT OR UPDATE OF parent_id ON public.folders
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_folder_cycle();

-- ----------------------------------------------------------------------------
-- 5. Transactional RPCs for atomic folder deletion and tag replacement
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_folder_atomic(
  p_folder_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_parent_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'unauthenticated' USING ERRCODE = '42501';
  END IF;

  SELECT f.parent_id
    INTO v_parent_id
  FROM public.folders f
  WHERE f.id = p_folder_id
    AND f.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- 1. Promote direct child folders to the deleted folder's parent
  UPDATE public.folders
  SET parent_id = v_parent_id
  WHERE user_id = v_user_id
    AND parent_id = p_folder_id;

  -- 2. Unlink documents in this folder (including trashed ones)
  UPDATE public.documents
  SET folder_id = NULL
  WHERE user_id = v_user_id
    AND folder_id = p_folder_id;

  -- 3. Unlink characters in this folder
  UPDATE public.characters
  SET folder_id = NULL
  WHERE user_id = v_user_id
    AND folder_id = p_folder_id;

  -- 4. Permanently remove the folder
  DELETE FROM public.folders
  WHERE id = p_folder_id
    AND user_id = v_user_id;

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_document_tags_atomic(
  p_document_id UUID,
  p_tag_ids UUID[]
)
RETURNS UUID[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_unique_ids UUID[];
  v_owned_count INTEGER;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'unauthenticated' USING ERRCODE = '42501';
  END IF;

  PERFORM 1
  FROM public.documents d
  WHERE d.id = p_document_id
    AND d.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'document_not_found' USING ERRCODE = 'P0002';
  END IF;

  SELECT coalesce(array_agg(DISTINCT t_id), ARRAY[]::UUID[])
    INTO v_unique_ids
  FROM unnest(coalesce(p_tag_ids, ARRAY[]::UUID[])) AS t_id
  WHERE t_id IS NOT NULL;

  IF coalesce(array_length(v_unique_ids, 1), 0) > 0 THEN
    SELECT count(*)
      INTO v_owned_count
    FROM public.tags t
    WHERE t.user_id = v_user_id
      AND t.id = ANY(v_unique_ids);

    IF v_owned_count <> array_length(v_unique_ids, 1) THEN
      RAISE EXCEPTION 'permission_denied' USING ERRCODE = '42501';
    END IF;
  END IF;

  DELETE FROM public.document_tags
  WHERE user_id = v_user_id
    AND document_id = p_document_id
    AND NOT (tag_id = ANY(v_unique_ids));

  IF coalesce(array_length(v_unique_ids, 1), 0) > 0 THEN
    INSERT INTO public.document_tags (user_id, document_id, tag_id)
    SELECT v_user_id, p_document_id, tag_id
    FROM unnest(v_unique_ids) AS tag_id
    ON CONFLICT (document_id, tag_id) DO NOTHING;
  END IF;

  RETURN v_unique_ids;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_character_tags_atomic(
  p_character_id UUID,
  p_tag_ids UUID[]
)
RETURNS UUID[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_unique_ids UUID[];
  v_owned_count INTEGER;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'unauthenticated' USING ERRCODE = '42501';
  END IF;

  PERFORM 1
  FROM public.characters c
  WHERE c.id = p_character_id
    AND c.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'character_not_found' USING ERRCODE = 'P0002';
  END IF;

  SELECT coalesce(array_agg(DISTINCT t_id), ARRAY[]::UUID[])
    INTO v_unique_ids
  FROM unnest(coalesce(p_tag_ids, ARRAY[]::UUID[])) AS t_id
  WHERE t_id IS NOT NULL;

  IF coalesce(array_length(v_unique_ids, 1), 0) > 0 THEN
    SELECT count(*)
      INTO v_owned_count
    FROM public.tags t
    WHERE t.user_id = v_user_id
      AND t.id = ANY(v_unique_ids);

    IF v_owned_count <> array_length(v_unique_ids, 1) THEN
      RAISE EXCEPTION 'permission_denied' USING ERRCODE = '42501';
    END IF;
  END IF;

  DELETE FROM public.character_tags
  WHERE user_id = v_user_id
    AND character_id = p_character_id
    AND NOT (tag_id = ANY(v_unique_ids));

  IF coalesce(array_length(v_unique_ids, 1), 0) > 0 THEN
    INSERT INTO public.character_tags (user_id, character_id, tag_id)
    SELECT v_user_id, p_character_id, tag_id
    FROM unnest(v_unique_ids) AS tag_id
    ON CONFLICT (character_id, tag_id) DO NOTHING;
  END IF;

  RETURN v_unique_ids;
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. Separate "recently opened" (last_opened_at) from "recently updated"
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_documents_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.title IS NOT DISTINCT FROM OLD.title
     AND NEW.content IS NOT DISTINCT FROM OLD.content
     AND NEW.folder_id IS NOT DISTINCT FROM OLD.folder_id
     AND NEW.is_favorite IS NOT DISTINCT FROM OLD.is_favorite
     AND NEW.deleted_at IS NOT DISTINCT FROM OLD.deleted_at
     AND NEW.last_opened_at IS DISTINCT FROM OLD.last_opened_at THEN
    NEW.updated_at = OLD.updated_at;
    RETURN NEW;
  END IF;

  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_documents_updated_at ON public.documents;
CREATE TRIGGER trg_documents_updated_at
  BEFORE UPDATE ON public.documents
  FOR EACH ROW
  EXECUTE FUNCTION public.set_documents_updated_at();

-- ----------------------------------------------------------------------------
-- 7. Least-privilege grants (tighten service_role + secure RPC permissions)
-- ----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO service_role;

-- Revoke broad grants added by migration 0004
REVOKE ALL PRIVILEGES ON TABLE public.folders FROM service_role;
REVOKE ALL PRIVILEGES ON TABLE public.documents FROM service_role;
REVOKE ALL PRIVILEGES ON TABLE public.characters FROM service_role;
REVOKE ALL PRIVILEGES ON TABLE public.tags FROM service_role;
REVOKE ALL PRIVILEGES ON TABLE public.document_tags FROM service_role;
REVOKE ALL PRIVILEGES ON TABLE public.character_tags FROM service_role;
REVOKE ALL PRIVILEGES ON TABLE public.document_versions FROM service_role;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM service_role;
REVOKE ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public FROM service_role;

-- Grant only what recover-account and auth triggers actually require
REVOKE ALL PRIVILEGES ON TABLE public.profiles FROM service_role;
GRANT SELECT ON TABLE public.profiles TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_recovery_codes TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.auth_rate_limits TO service_role;

-- Recovery RPCs: strictly service_role only
REVOKE ALL ON FUNCTION public.consume_recovery_attempt(TEXT, TEXT, INTEGER, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_recovery_attempt(TEXT, TEXT, INTEGER, INTEGER, INTEGER) TO service_role;

REVOKE ALL ON FUNCTION public.rotate_recovery_code_if_matches(UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rotate_recovery_code_if_matches(UUID, TEXT, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.clear_recovery_rate_limit(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.clear_recovery_rate_limit(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.set_updated_at() TO service_role;

-- Keep restricted auth tables strictly inaccessible to anon and authenticated roles
REVOKE ALL ON public.user_recovery_codes FROM anon, authenticated;
REVOKE ALL ON public.auth_rate_limits FROM anon, authenticated;

-- Authenticated user RPCs & trigger functions
REVOKE ALL ON FUNCTION public.delete_folder_atomic(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_folder_atomic(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.set_document_tags_atomic(UUID, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_document_tags_atomic(UUID, UUID[]) TO authenticated;

REVOKE ALL ON FUNCTION public.set_character_tags_atomic(UUID, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_character_tags_atomic(UUID, UUID[]) TO authenticated;

GRANT EXECUTE ON FUNCTION public.prevent_folder_cycle() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_documents_updated_at() TO authenticated;

-- Reload PostgREST schema cache so updated grants, constraints, and RPCs take effect immediately
NOTIFY pgrst, 'reload schema';
