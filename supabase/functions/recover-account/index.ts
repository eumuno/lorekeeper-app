// Supabase Edge Function: recover-account
// Validates a username + recovery code, resets the user's password via service_role,
// rotates the recovery code, and enforces rate limiting.
// Returns language-neutral error_code values only.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const USERNAME_REGEX = /^[a-z0-9._-]{3,24}$/;
const PBKDF2_ITERATIONS = 100_000;
const MAX_ATTEMPTS_PER_WINDOW = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.trim();
  if (
    clean.length === 0 ||
    clean.length % 2 !== 0 ||
    !/^[0-9a-fA-F]+$/.test(clean)
  ) {
    return new Uint8Array(new ArrayBuffer(0));
  }
  const buffer = new ArrayBuffer(clean.length / 2);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function generateRecoveryCode(): string {
  const totalChars = 24;
  const randomBytes = new Uint8Array(totalChars);
  crypto.getRandomValues(randomBytes);

  let raw = '';
  for (let i = 0; i < totalChars; i++) {
    raw += RECOVERY_ALPHABET[randomBytes[i] % RECOVERY_ALPHABET.length];
  }

  return raw.match(/.{1,4}/g)!.join('-');
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

async function hashRecoveryCode(
  rawCode: string,
  saltHex: string
): Promise<string> {
  const normalized = normalizeRecoveryCode(rawCode);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(normalized),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(saltHex),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  return bytesToHex(new Uint8Array(derivedBits));
}

function generateSaltHex(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error_code: 'unknown_error' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('[recover-account] 500 missing_env', {
      hasUrl: Boolean(supabaseUrl),
      hasServiceRoleKey: Boolean(serviceRoleKey),
    });
    return jsonResponse({ error_code: 'unknown_error' }, 500);
  }

  let payload: {
    username?: unknown;
    recoveryCode?: unknown;
    newPassword?: unknown;
  };

  try {
    payload = await req.json();
  } catch {
    console.warn('[recover-account] 400 invalid_json_body');
    return jsonResponse({ error_code: 'recovery_failed' }, 400);
  }

  const username =
    typeof payload.username === 'string'
      ? payload.username.trim().toLowerCase()
      : '';
  const recoveryCode =
    typeof payload.recoveryCode === 'string' ? payload.recoveryCode.trim() : '';
  const normalizedCode = normalizeRecoveryCode(recoveryCode);
  const newPassword =
    typeof payload.newPassword === 'string' ? payload.newPassword : '';

  if (!USERNAME_REGEX.test(username) || !normalizedCode) {
    console.warn('[recover-account] 400 invalid_input', {
      usernameValid: USERNAME_REGEX.test(username),
      normalizedCodeLength: normalizedCode.length,
    });
    return jsonResponse({ error_code: 'recovery_failed' }, 400);
  }

  if (newPassword.length < 8) {
    console.warn('[recover-account] 400 weak_password', {
      passwordLength: newPassword.length,
    });
    return jsonResponse({ error_code: 'weak_password' }, 400);
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  // Rate limit by client IP + username combination
  const forwardedFor = req.headers.get('x-forwarded-for') ?? 'unknown';
  const clientIp = forwardedFor.split(',')[0].trim();
  const rateKeyHash = await sha256Hex(`recover:${clientIp}:${username}`);
  const now = new Date();

  const { data: rateRow, error: rateQueryError } = await supabaseAdmin
    .from('auth_rate_limits')
    .select('*')
    .eq('key_hash', rateKeyHash)
    .maybeSingle();

  if (rateQueryError) {
    console.warn('[recover-account] auth_rate_limits query error', {
      code: rateQueryError.code,
      message: rateQueryError.message,
    });
  }

  if (rateRow?.locked_until && new Date(rateRow.locked_until) > now) {
    console.warn('[recover-account] 429 rate_limited_ip_username');
    return jsonResponse({ error_code: 'rate_limited' }, 429);
  }

  async function recordFailure(): Promise<void> {
    const windowExpired =
      !rateRow?.window_started_at ||
      now.getTime() - new Date(rateRow.window_started_at).getTime() > WINDOW_MS;

    const nextAttempts = windowExpired ? 1 : (rateRow?.attempts ?? 0) + 1;
    const lockedUntil =
      nextAttempts >= MAX_ATTEMPTS_PER_WINDOW
        ? new Date(now.getTime() + LOCKOUT_MS).toISOString()
        : null;

    const { error: upsertError } = await supabaseAdmin
      .from('auth_rate_limits')
      .upsert({
        key_hash: rateKeyHash,
        action: 'recover_account',
        attempts: nextAttempts,
        window_started_at: windowExpired
          ? now.toISOString()
          : rateRow.window_started_at,
        locked_until: lockedUntil,
      });

    if (upsertError) {
      console.warn('[recover-account] auth_rate_limits upsert error', {
        code: upsertError.code,
        message: upsertError.message,
      });
    }
  }

  // Look up profile by normalized username
  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('id')
    .eq('username', username)
    .maybeSingle();

  if (profileError) {
    console.error('[recover-account] 500 profiles_query_error', {
      code: profileError.code,
      message: profileError.message,
    });
    return jsonResponse({ error_code: 'unknown_error' }, 500);
  }

  if (!profile) {
    console.warn('[recover-account] 400 profile_not_found', {
      usernameLength: username.length,
    });
    // Perform dummy hash work to reduce timing discrepancies
    await hashRecoveryCode(normalizedCode, '000102030405060708090a0b0c0d0e0f');
    await recordFailure();
    return jsonResponse({ error_code: 'recovery_failed' }, 400);
  }

  const { data: recoveryRecord, error: recoveryQueryError } = await supabaseAdmin
    .from('user_recovery_codes')
    .select('user_id, code_hash, code_salt, failed_attempts, locked_until')
    .eq('user_id', profile.id)
    .maybeSingle();

  if (recoveryQueryError) {
    console.error('[recover-account] 500 recovery_query_error', {
      code: recoveryQueryError.code,
      message: recoveryQueryError.message,
    });
    return jsonResponse({ error_code: 'unknown_error' }, 500);
  }

  if (!recoveryRecord) {
    console.warn('[recover-account] 400 recovery_record_not_found', {
      userId: profile.id,
    });
    await recordFailure();
    return jsonResponse({ error_code: 'recovery_failed' }, 400);
  }

  if (
    recoveryRecord.locked_until &&
    new Date(recoveryRecord.locked_until) > now
  ) {
    console.warn('[recover-account] 429 rate_limited_user', {
      userId: profile.id,
    });
    return jsonResponse({ error_code: 'rate_limited' }, 429);
  }

  const storedHashBytes = hexToBytes(recoveryRecord.code_hash ?? '');
  const storedSaltBytes = hexToBytes(recoveryRecord.code_salt ?? '');

  if (storedHashBytes.length !== 32 || storedSaltBytes.length < 16) {
    console.warn('[recover-account] 400 invalid_stored_recovery_material', {
      userId: profile.id,
      storedHashBytes: storedHashBytes.length,
      storedSaltBytes: storedSaltBytes.length,
    });
    await recordFailure();
    return jsonResponse({ error_code: 'recovery_failed' }, 400);
  }

  const computedHash = await hashRecoveryCode(
    normalizedCode,
    recoveryRecord.code_salt
  );

  const isValid = constantTimeEqual(
    hexToBytes(computedHash),
    storedHashBytes
  );

  if (!isValid) {
    const nextFailed = (recoveryRecord.failed_attempts ?? 0) + 1;
    const userLockedUntil =
      nextFailed >= MAX_ATTEMPTS_PER_WINDOW
        ? new Date(now.getTime() + LOCKOUT_MS).toISOString()
        : null;

    console.warn('[recover-account] 400 recovery_code_mismatch', {
      userId: profile.id,
      normalizedInputLength: normalizedCode.length,
      nextFailed,
    });

    await supabaseAdmin
      .from('user_recovery_codes')
      .update({
        failed_attempts: nextFailed,
        locked_until: userLockedUntil,
      })
      .eq('user_id', profile.id);

    await recordFailure();
    return jsonResponse({ error_code: 'recovery_failed' }, 400);
  }

  // Valid recovery code -> update password in Supabase Auth
  const { error: updatePasswordError } =
    await supabaseAdmin.auth.admin.updateUserById(profile.id, {
      password: newPassword,
    });

  if (updatePasswordError) {
    console.error('[recover-account] 500 update_password_error', {
      userId: profile.id,
      message: updatePasswordError.message,
      status: updatePasswordError.status,
    });
    return jsonResponse({ error_code: 'unknown_error' }, 500);
  }

  // Rotate recovery code immediately and clear failed attempts
  const nextRecoveryCode = generateRecoveryCode();
  const nextSalt = generateSaltHex();
  const nextHash = await hashRecoveryCode(nextRecoveryCode, nextSalt);

  const { error: rotateError } = await supabaseAdmin
    .from('user_recovery_codes')
    .update({
      code_hash: nextHash,
      code_salt: nextSalt,
      failed_attempts: 0,
      locked_until: null,
    })
    .eq('user_id', profile.id);

  if (rotateError) {
    console.error('[recover-account] 500 rotate_code_error', {
      userId: profile.id,
      code: rotateError.code,
      message: rotateError.message,
    });
    return jsonResponse({ error_code: 'unknown_error' }, 500);
  }

  // Clear IP+username rate limit on success
  await supabaseAdmin
    .from('auth_rate_limits')
    .delete()
    .eq('key_hash', rateKeyHash);

  return jsonResponse({
    success: true,
    recoveryCode: nextRecoveryCode,
  });
});
