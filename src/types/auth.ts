// Author: EuMuno (@eumuno)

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
  | 'service_unavailable'
  | 'network_error'
  | 'session_expired'
  | 'supabase_not_configured'
  | 'permission_denied'
  | 'folder_name_required'
  | 'folder_cycle_detected'
  | 'folder_save_failed'
  | 'folder_delete_failed'
  | 'tag_name_required'
  | 'tag_already_exists'
  | 'tag_save_failed'
  | 'tag_delete_failed'
  | 'document_not_found'
  | 'document_load_failed'
  | 'document_save_failed'
  | 'document_delete_failed'
  | 'character_not_found'
  | 'character_load_failed'
  | 'character_save_failed'
  | 'character_delete_failed'
  | 'image_invalid_type'
  | 'image_too_large'
  | 'image_upload_failed'
  | 'image_delete_failed'
  | 'backup_export_failed'
  | 'unknown_error';

export class AuthServiceError extends Error {
  public readonly code: AppErrorCode;

  constructor(code: AppErrorCode) {
    super(code);
    this.name = 'AuthServiceError';
    this.code = code;
  }
}
