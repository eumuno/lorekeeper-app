// Author: EuMuno (@eumuno)

import type { User } from '@supabase/supabase-js';
import { supabase, setSessionPersistenceMode } from '../lib/supabase';
import {
  DEFAULT_LANGUAGE,
  isSupportedLanguage,
  type SupportedLanguage,
} from '../i18n/languages';
import { AuthServiceError, type Profile } from '../types/auth';
import { isAppErrorCode, logDevError, mapToErrorCode } from '../utils/errorMapper';
import { PASSWORD_MIN_LENGTH } from '../utils/password';
import { generateRecoveryCode, hashRecoveryCode } from '../utils/recoveryCode';
import {
  extractUsernameFromSyntheticEmail,
  isValidUsername,
  normalizeUsername,
  toSyntheticEmail,
} from '../utils/username';

function requireSupabase() {
  if (!supabase) {
    throw new AuthServiceError('supabase_not_configured');
  }
  return supabase;
}

/**
 * Derives a safe username from Supabase Auth user metadata (or internal synthetic email)
 * as a resilient fallback when the profile row has not loaded yet.
 */
export function getFallbackUsernameFromUser(user: User | null): string {
  if (!user) return '';
  const metaUsername =
    typeof user.user_metadata?.username === 'string'
      ? normalizeUsername(user.user_metadata.username)
      : '';
  if (isValidUsername(metaUsername)) {
    return metaUsername;
  }
  return extractUsernameFromSyntheticEmail(user.email) ?? '';
}

export function buildFallbackProfileFromUser(
  user: User,
  activeLanguage: SupportedLanguage
): Profile | null {
  const username = getFallbackUsernameFromUser(user);
  if (!username) return null;

  const metaLang = user.user_metadata?.language;
  const language: SupportedLanguage = isSupportedLanguage(metaLang)
    ? metaLang
    : activeLanguage;

  const timestamp = user.created_at ?? new Date().toISOString();
  return {
    id: user.id,
    username,
    language,
    created_at: timestamp,
    updated_at: timestamp,
  };
}

export async function checkUsernameAvailability(rawUsername: string): Promise<boolean> {
  const client = requireSupabase();
  const normalized = normalizeUsername(rawUsername);
  if (!isValidUsername(normalized)) {
    return false;
  }

  const { data, error } = await client.rpc('check_username_availability', {
    p_username: normalized,
  });

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'general'));
  }

  return Boolean(data);
}

export async function fetchProfile(userId: string): Promise<Profile | null> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('profiles')
    .select('id, username, language, created_at, updated_at')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'profile_update'));
  }

  if (!data) return null;

  return {
    id: data.id,
    username: data.username,
    language: isSupportedLanguage(data.language) ? data.language : DEFAULT_LANGUAGE,
    created_at: data.created_at,
    updated_at: data.updated_at,
  };
}

export async function updateProfileLanguage(
  userId: string,
  language: SupportedLanguage
): Promise<Profile> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('profiles')
    .update({ language })
    .eq('id', userId)
    .select('id, username, language, created_at, updated_at')
    .single();

  if (error || !data) {
    throw new AuthServiceError(
      mapToErrorCode(error ?? { code: 'PGRST116' }, 'profile_update')
    );
  }

  return {
    id: data.id,
    username: data.username,
    language: isSupportedLanguage(data.language) ? data.language : DEFAULT_LANGUAGE,
    created_at: data.created_at,
    updated_at: data.updated_at,
  };
}

export async function markMarkdownGuidePromptSeen(): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.auth.updateUser({
    data: {
      markdown_guide_prompt_seen: true,
    },
  });

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'profile_update'));
  }
}

export async function dismissAnnouncementForUser(
  announcementId: string,
  existingDismissedIds: readonly string[]
): Promise<string[]> {
  const nextIds = Array.from(new Set([...existingDismissedIds, announcementId])).slice(-50);
  const client = requireSupabase();
  const { error } = await client.auth.updateUser({
    data: {
      dismissed_announcement_ids: nextIds,
    },
  });

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'profile_update'));
  }

  return nextIds;
}

export async function updateProfileAvatarPath(
  avatarPath: string | null
): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.auth.updateUser({
    data: {
      avatar_path: avatarPath,
    },
  });

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'profile_update'));
  }
}

export async function setupInitialRecoveryCode(): Promise<string> {
  const client = requireSupabase();
  const recoveryCode = generateRecoveryCode();
  const { hash, salt } = await hashRecoveryCode(recoveryCode);

  const { data: persisted, error: recoveryError } = await client.rpc(
    'set_initial_recovery_code',
    {
      p_code_hash: hash,
      p_code_salt: salt,
    }
  );

  if (recoveryError || persisted !== true) {
    if (recoveryError) {
      logDevError('set_initial_recovery_code', recoveryError);
    } else {
      logDevError('set_initial_recovery_code', 'RPC returned false');
    }
    throw new AuthServiceError('recovery_setup_failed');
  }

  return recoveryCode;
}

export async function signUpWithUsername(params: {
  username: string;
  password: string;
  language: SupportedLanguage;
}): Promise<{
  profile: Profile;
  recoveryCode: string | null;
  recoverySetupFailed: boolean;
}> {
  const client = requireSupabase();
  const normalized = normalizeUsername(params.username);

  if (!isValidUsername(normalized)) {
    throw new AuthServiceError('invalid_username');
  }

  if (params.password.length < PASSWORD_MIN_LENGTH) {
    throw new AuthServiceError('weak_password');
  }

  const available = await checkUsernameAvailability(normalized);
  if (!available) {
    throw new AuthServiceError('username_taken');
  }

  setSessionPersistenceMode('local');

  const { data, error } = await client.auth.signUp({
    email: toSyntheticEmail(normalized),
    password: params.password,
    options: {
      data: {
        username: normalized,
        language: params.language,
      },
    },
  });

  if (error || !data.user) {
    throw new AuthServiceError(mapToErrorCode(error, 'signup'));
  }

  // Try to read the newly created profile, falling back to safe metadata if not yet visible
  let fetchedProfile: Profile | null = null;
  try {
    fetchedProfile = await fetchProfile(data.user.id);
  } catch (profileError) {
    logDevError('signUpWithUsername:fetchProfile', profileError);
  }

  const profile: Profile = fetchedProfile ?? {
    id: data.user.id,
    username: normalized,
    language: params.language,
    created_at: data.user.created_at ?? new Date().toISOString(),
    updated_at: data.user.created_at ?? new Date().toISOString(),
  };

  // Generate high-entropy recovery code and persist ONLY its PBKDF2 hash.
  // Never return a recovery code unless the RPC confirms persistence (returns true).
  try {
    const recoveryCode = await setupInitialRecoveryCode();
    return { profile, recoveryCode, recoverySetupFailed: false };
  } catch {
    return { profile, recoveryCode: null, recoverySetupFailed: true };
  }
}

export async function signInWithUsername(params: {
  username: string;
  password: string;
  rememberDevice: boolean;
}): Promise<Profile | null> {
  const client = requireSupabase();
  const normalized = normalizeUsername(params.username);

  if (!isValidUsername(normalized) || !params.password) {
    throw new AuthServiceError('invalid_credentials');
  }

  setSessionPersistenceMode(params.rememberDevice ? 'local' : 'session');

  const { data, error } = await client.auth.signInWithPassword({
    email: toSyntheticEmail(normalized),
    password: params.password,
  });

  if (error || !data.user) {
    throw new AuthServiceError(mapToErrorCode(error, 'signin'));
  }

  try {
    return await fetchProfile(data.user.id);
  } catch (profileError) {
    logDevError('signInWithUsername:fetchProfile', profileError);
    return null;
  }
}

export async function signOutAccount(): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.auth.signOut();
  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'general'));
  }
}

export async function changePassword(params: {
  username: string;
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  const client = requireSupabase();

  if (params.newPassword.length < PASSWORD_MIN_LENGTH) {
    throw new AuthServiceError('weak_password');
  }

  if (params.currentPassword === params.newPassword) {
    throw new AuthServiceError('same_password');
  }

  // Confirm there is an active session before re-authenticating
  const {
    data: { session },
    error: sessionError,
  } = await client.auth.getSession();

  if (sessionError) {
    throw new AuthServiceError(mapToErrorCode(sessionError, 'password_change'));
  }

  if (!session?.user) {
    throw new AuthServiceError('session_expired');
  }

  const syntheticEmail =
    session.user.email ||
    (params.username ? toSyntheticEmail(params.username) : '');

  if (!syntheticEmail) {
    throw new AuthServiceError('session_expired');
  }

  // Re-authenticate with the current password to verify it before updating
  const { error: verifyError } = await client.auth.signInWithPassword({
    email: syntheticEmail,
    password: params.currentPassword,
  });

  if (verifyError) {
    const mapped = mapToErrorCode(verifyError, 'password_change');
    if (mapped === 'invalid_credentials') {
      throw new AuthServiceError('current_password_incorrect');
    }
    throw new AuthServiceError(mapped);
  }

  const { error: updateError } = await client.auth.updateUser({
    password: params.newPassword,
  });

  if (updateError) {
    throw new AuthServiceError(mapToErrorCode(updateError, 'password_change'));
  }
}

export async function recoverAccount(params: {
  username: string;
  recoveryCode: string;
  newPassword: string;
}): Promise<{ recoveryCode: string }> {
  const client = requireSupabase();
  const normalized = normalizeUsername(params.username);

  if (!isValidUsername(normalized) || !params.recoveryCode.trim()) {
    throw new AuthServiceError('recovery_failed');
  }

  if (params.newPassword.length < PASSWORD_MIN_LENGTH) {
    throw new AuthServiceError('weak_password');
  }

  const { data, error } = await client.functions.invoke('recover-account', {
    body: {
      username: normalized,
      recoveryCode: params.recoveryCode.trim(),
      newPassword: params.newPassword,
    },
  });

  if (error) {
    logDevError('recoverAccount', error);
    // Attempt to extract structured error_code from Edge Function response
    const context = (error as { context?: Response }).context;
    if (context && typeof context.json === 'function') {
      try {
        const body = (await context.json()) as { error_code?: unknown };
        if (isAppErrorCode(body?.error_code)) {
          throw new AuthServiceError(body.error_code);
        }
      } catch (inner) {
        if (inner instanceof AuthServiceError) throw inner;
      }
    }
    throw new AuthServiceError(mapToErrorCode(error, 'recover'));
  }

  if (data && typeof data === 'object' && 'error_code' in data) {
    const code = (data as { error_code?: unknown }).error_code;
    throw new AuthServiceError(isAppErrorCode(code) ? code : 'recovery_failed');
  }

  const nextCode =
    data && typeof data === 'object' && 'recoveryCode' in data
      ? String((data as { recoveryCode: unknown }).recoveryCode)
      : '';

  if (!nextCode) {
    throw new AuthServiceError('recovery_failed');
  }

  return { recoveryCode: nextCode };
}
