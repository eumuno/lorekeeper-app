import type { SupportedLanguage } from '../i18n/languages';

export interface Profile {
  id: string;
  username: string;
  language: SupportedLanguage;
  created_at: string;
  updated_at: string;
}

export type AppErrorCode =
  | 'invalid_credentials'
  | 'username_taken'
  | 'invalid_username'
  | 'weak_password'
  | 'same_password'
  | 'current_password_incorrect'
  | 'password_update_failed'
  | 'profile_permission_denied'
  | 'profile_not_found'
  | 'profile_update_failed'
  | 'recovery_failed'
  | 'recovery_setup_failed'
  | 'rate_limited'
  | 'network_error'
  | 'session_expired'
  | 'supabase_not_configured'
  | 'unknown_error';

export class AuthServiceError extends Error {
  public readonly code: AppErrorCode;

  constructor(code: AppErrorCode) {
    super(code);
    this.name = 'AuthServiceError';
    this.code = code;
  }
}
