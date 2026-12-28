// Author: EuMuno (@eumuno)

import { AuthServiceError, type AppErrorCode } from '../types/auth';

export type ErrorContext =
  | 'signin'
  | 'signup'
  | 'recover'
  | 'password_change'
  | 'profile_update'
  | 'folder_save'
  | 'folder_delete'
  | 'tag_save'
  | 'tag_delete'
  | 'document_load'
  | 'document_save'
  | 'document_delete'
  | 'character_load'
  | 'character_save'
  | 'character_delete'
  | 'image_upload'
  | 'image_delete'
  | 'backup_export'
  | 'general';

const VALID_ERROR_CODES = new Set<AppErrorCode>([
  'invalid_credentials',
  'username_taken',
  'invalid_username',
  'weak_password',
  'same_password',
  'current_password_incorrect',
  'password_update_failed',
  'profile_permission_denied',
  'profile_not_found',
  'profile_update_failed',
  'recovery_failed',
  'recovery_setup_failed',
  'rate_limited',
  'service_unavailable',
  'network_error',
  'session_expired',
  'supabase_not_configured',
  'permission_denied',
  'folder_name_required',
  'folder_cycle_detected',
  'folder_save_failed',
  'folder_delete_failed',
  'tag_name_required',
  'tag_already_exists',
  'tag_save_failed',
  'tag_delete_failed',
  'document_not_found',
  'document_load_failed',
  'document_save_failed',
  'document_delete_failed',
  'character_not_found',
  'character_load_failed',
  'character_save_failed',
  'character_delete_failed',
  'image_invalid_type',
  'image_too_large',
  'image_upload_failed',
  'image_delete_failed',
  'backup_export_failed',
  'unknown_error',
]);

export function isAppErrorCode(value: unknown): value is AppErrorCode {
  return typeof value === 'string' && VALID_ERROR_CODES.has(value as AppErrorCode);
}

/**
 * Logs original technical errors to the browser console in development only,
 * keeping user-facing messages clean and translated.
 */
export function logDevError(scope: string, error: unknown): void {
  if (import.meta.env.DEV) {
    console.error(`[Lorekeeper:${scope}]`, error);
  }
}

/**
 * Maps any Supabase Auth, PostgREST, Edge Function, or network error
 * to a stable, language-neutral AppErrorCode.
 */
export function mapToErrorCode(
  error: unknown,
  context: ErrorContext = 'general'
): AppErrorCode {
  if (error instanceof AuthServiceError) {
    return error.code;
  }

  logDevError(context, error);

  if (typeof error === 'object' && error !== null) {
    const errObj = error as {
      code?: string;
      status?: number;
      message?: string;
      name?: string;
      details?: string;
    };

    const msg = (errObj.message ?? '').toLowerCase();
    const details = (errObj.details ?? '').toLowerCase();
    const code = (errObj.code ?? '').toLowerCase();

    if (isAppErrorCode(errObj.code)) {
      return errObj.code;
    }

    if (
      errObj.status === 429 ||
      code === 'over_request_rate_limit' ||
      code === 'over_email_send_rate_limit' ||
      msg.includes('rate limit') ||
      msg.includes('too many requests')
    ) {
      return 'rate_limited';
    }

    if (
      errObj.status === 503 ||
      code === 'service_unavailable'
    ) {
      return 'service_unavailable';
    }

    if (
      msg.includes('failed to fetch') ||
      msg.includes('networkerror') ||
      msg.includes('network request failed') ||
      msg.includes('load failed') ||
      msg.includes('fetch failed') ||
      errObj.name === 'AuthRetryableFetchError'
    ) {
      return 'network_error';
    }

    if (context === 'signin') {
      if (
        code === 'invalid_credentials' ||
        msg.includes('invalid login credentials') ||
        msg.includes('invalid credentials')
      ) {
        return 'invalid_credentials';
      }
      // Keep sign-in responses generic to avoid account enumeration
      return 'invalid_credentials';
    }

    if (context === 'signup') {
      if (
        code === 'user_already_exists' ||
        code === '23505' ||
        msg.includes('already registered') ||
        msg.includes('duplicate key')
      ) {
        return 'username_taken';
      }
      if (msg.includes('invalid_username') || msg.includes('identity_mismatch')) {
        return 'invalid_username';
      }
      if (
        code === 'weak_password' ||
        msg.includes('password should be at least') ||
        msg.includes('weak password')
      ) {
        return 'weak_password';
      }
    }

    if (context === 'password_change') {
      if (
        code === 'invalid_credentials' ||
        msg.includes('invalid login credentials') ||
        msg.includes('invalid credentials')
      ) {
        return 'current_password_incorrect';
      }
      if (
        code === 'same_password' ||
        msg.includes('different from the old password') ||
        msg.includes('same password')
      ) {
        return 'same_password';
      }
      if (
        code === 'weak_password' ||
        msg.includes('password should be at least') ||
        msg.includes('weak password')
      ) {
        return 'weak_password';
      }
      if (
        code === 'session_not_found' ||
        code === 'bad_jwt' ||
        msg.includes('jwt expired') ||
        msg.includes('auth session missing')
      ) {
        return 'session_expired';
      }
      return 'password_update_failed';
    }

    if (context === 'profile_update') {
      if (
        code === '42501' ||
        errObj.status === 403 ||
        msg.includes('permission denied') ||
        msg.includes('row-level security')
      ) {
        return 'profile_permission_denied';
      }
      if (
        code === 'pgrst116' ||
        msg.includes('0 rows') ||
        details.includes('0 rows')
      ) {
        return 'profile_not_found';
      }
      if (
        code === 'session_not_found' ||
        code === 'bad_jwt' ||
        errObj.status === 401 ||
        msg.includes('jwt expired') ||
        msg.includes('auth session missing')
      ) {
        return 'session_expired';
      }
      return 'profile_update_failed';
    }

    if (context === 'recover') {
      return 'recovery_failed';
    }

    if (context === 'tag_save') {
      if (code === '23505' || msg.includes('duplicate key')) {
        return 'tag_already_exists';
      }
      if (code === '23514' || msg.includes('tags_name_not_empty')) {
        return 'tag_name_required';
      }
    }

    if (context === 'folder_save') {
      if (code === '23514' || msg.includes('folders_name_not_empty')) {
        if (msg.includes('folder_cycle_detected') || msg.includes('folders_no_self_parent')) {
          return 'folder_cycle_detected';
        }
        return 'folder_name_required';
      }
      if (msg.includes('folder_cycle_detected') || msg.includes('folders_no_self_parent')) {
        return 'folder_cycle_detected';
      }
    }

    if (context === 'document_load') {
      if (code === 'pgrst116' || msg.includes('0 rows') || details.includes('0 rows')) {
        return 'document_not_found';
      }
    }

    if (context === 'character_load') {
      if (code === 'pgrst116' || msg.includes('0 rows') || details.includes('0 rows')) {
        return 'character_not_found';
      }
    }

    if (
      code === '42501' ||
      errObj.status === 403 ||
      msg.includes('permission denied') ||
      msg.includes('row-level security')
    ) {
      return 'permission_denied';
    }

    if (
      code === 'session_not_found' ||
      code === 'bad_jwt' ||
      errObj.status === 401 ||
      msg.includes('jwt expired') ||
      msg.includes('auth session missing')
    ) {
      return 'session_expired';
    }
  }

  if (context === 'recover') {
    return 'recovery_failed';
  }

  if (context === 'password_change') {
    return 'password_update_failed';
  }

  if (context === 'profile_update') {
    return 'profile_update_failed';
  }

  if (context === 'folder_save') {
    return 'folder_save_failed';
  }

  if (context === 'folder_delete') {
    return 'folder_delete_failed';
  }

  if (context === 'tag_save') {
    return 'tag_save_failed';
  }

  if (context === 'tag_delete') {
    return 'tag_delete_failed';
  }

  if (context === 'document_load') {
    return 'document_load_failed';
  }

  if (context === 'document_save') {
    return 'document_save_failed';
  }

  if (context === 'document_delete') {
    return 'document_delete_failed';
  }

  if (context === 'character_load') {
    return 'character_load_failed';
  }

  if (context === 'character_save') {
    return 'character_save_failed';
  }

  if (context === 'character_delete') {
    return 'character_delete_failed';
  }

  if (context === 'image_upload') {
    return 'image_upload_failed';
  }

  if (context === 'image_delete') {
    return 'image_delete_failed';
  }

  if (context === 'backup_export') {
    return 'backup_export_failed';
  }

  return 'unknown_error';
}
