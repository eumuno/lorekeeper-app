// Author: EuMuno (@eumuno)

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 24;
export const USERNAME_REGEX = /^[a-z0-9._-]{3,24}$/;

const SYNTHETIC_EMAIL_DOMAIN = 'accounts.lorekeeper.invalid';
const SYNTHETIC_EMAIL_PREFIX = 'u-';

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidUsername(raw: string): boolean {
  const normalized = normalizeUsername(raw);
  return USERNAME_REGEX.test(normalized);
}

/**
 * Maps a normalized username to an internal non-routable synthetic email
 * strictly for Supabase Auth. Never display this value to the user.
 */
export function toSyntheticEmail(rawUsername: string): string {
  const normalized = normalizeUsername(rawUsername);
  return `${SYNTHETIC_EMAIL_PREFIX}${normalized}@${SYNTHETIC_EMAIL_DOMAIN}`;
}

/**
 * Extracts a normalized username from an internal synthetic email if needed
 * as a last-resort fallback. Never returns the raw email address.
 */
export function extractUsernameFromSyntheticEmail(email?: string | null): string | null {
  if (!email) return null;
  const suffix = `@${SYNTHETIC_EMAIL_DOMAIN}`;
  const lower = email.trim().toLowerCase();
  if (!lower.startsWith(SYNTHETIC_EMAIL_PREFIX) || !lower.endsWith(suffix)) {
    return null;
  }
  const candidate = lower.slice(
    SYNTHETIC_EMAIL_PREFIX.length,
    lower.length - suffix.length
  );
  return isValidUsername(candidate) ? candidate : null;
}
