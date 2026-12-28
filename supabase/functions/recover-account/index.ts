// Supabase Edge Function: recover-account
// Validates a username + recovery code, enforces atomic fail-closed rate limiting,
// consumes/rotates the recovery code atomically before resetting the password via service_role,
// restricts CORS to allowed origins, and returns language-neutral error_code values only.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const DEFAULT_ALLOWED_ORIGINS = [
  'https://lorekeeper-app.pages.dev',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

const USERNAME_REGEX = /^[a-z0-9._-]{3,24}$/;
const PBKDF2_ITERATIONS = 100_000;
const MAX_ATTEMPTS_PER_WINDOW = 5;
const WINDOW_SECONDS = 15 * 60; // 15 minutes
const LOCKOUT_SECONDS = 15 * 60; // 15 minutes
const MAX_BODY_BYTES = 4096;
const MAX_RECOVERY_CODE_LENGTH = 128;
const MAX_PASSWORD_LENGTH = 256;
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '').toLowerCase();
}

function getAllowedOrigins(): Set<string> {
  const configured = Deno.env.get('ALLOWED_ORIGINS');
  const rawList = configured
    ? configured
        .split(',')
        .map((item) => normalizeOrigin(item))
        .filter(Boolean)
    : [];

  const list = rawList.length > 0 ? rawList : DEFAULT_ALLOWED_ORIGINS;
  return new Set(list.map(normalizeOrigin));
}

function evaluateCors(req: Request): {
  allowed: boolean;
  headers: Record<string, string>;
} {
  const baseHeaders: Record<string, string> = {
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };

  const originHeader = req.headers.get('origin');
  if (!originHeader) {
    // Non-browser / server-to-server invocation without an Origin header
    return { allowed: true, headers: baseHeaders };
  }

  const normalized = normalizeOrigin(originHeader);
  const allowedOrigins = getAllowedOrigins();
  if (!allowedOrigins.has(normalized)) {
    return { allowed: false, headers: baseHeaders };
  }

  return {
    allowed: true,
    headers: {
      ...baseHeaders,
      'Access-Control-Allow-Origin': originHeader.trim(),
    },
  };
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  corsHeaders: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });
}

async function readBoundedText(
  req: Request,
  maxBytes: number
): Promise<{ ok: true; text: string } | { ok: false; reason: 'too_large' | 'read_error' }> {
  const contentLengthHeader = req.headers.get('content-length');
  if (contentLengthHeader) {
    const declared = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return { ok: false, reason: 'too_large' };
    }
  }

  if (!req.body) {
    return { ok: true, text: '' };
  }

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      total += value.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // Ignore stream cancellation error
        }
        return { ok: false, reason: 'too_large' };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, reason: 'read_error' };
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return { ok: true, text: new TextDecoder().decode(merged) };
}

function extractClientIp(req: Request): string {
  const cfIp = req.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;

  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;

  const forwardedFor = req.headers.get('x-forwarded-for');
  if (forwardedFor) {
    const first = forwardedFor.split(',')[0]?.trim();
    if (first) return first;
  }

  return 'unknown';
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

interface ConsumeAttemptRow {
  allowed: boolean;
  user_id: string | null;
  code_hash: string | null;
  code_salt: string | null;
}

Deno.serve(async (req: Request) => {
  const cors = evaluateCors(req);

  if (req.method === 'OPTIONS') {
    if (!cors.allowed) {
      return new Response(null, { status: 403, headers: cors.headers });
    }
    return new Response('ok', { status: 200, headers: cors.headers });
  }

  if (!cors.allowed) {
    console.warn('[recover-account] 403 origin_not_allowed');
    return jsonResponse({ error_code: 'permission_denied' }, 403, cors.headers);
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error_code: 'unknown_error' }, 405, cors.headers);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('[recover-account] 503 missing_env');
    return jsonResponse({ error_code: 'service_unavailable' }, 503, cors.headers);
  }

  const bodyRead = await readBoundedText(req, MAX_BODY_BYTES);
  if (!bodyRead.ok) {
    console.warn('[recover-account] 400 body_rejected', {
      reason: bodyRead.reason,
    });
    return jsonResponse(
      { error_code: 'recovery_failed' },
      bodyRead.reason === 'too_large' ? 413 : 400,
      cors.headers
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(bodyRead.text);
  } catch {
    console.warn('[recover-account] 400 invalid_json');
    return jsonResponse({ error_code: 'recovery_failed' }, 400, cors.headers);
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    console.warn('[recover-account] 400 invalid_payload_shape');
    return jsonResponse({ error_code: 'recovery_failed' }, 400, cors.headers);
  }

  const payload = parsed as Record<string, unknown>;
  if (
    typeof payload.username !== 'string' ||
    typeof payload.recoveryCode !== 'string' ||
    typeof payload.newPassword !== 'string'
  ) {
    console.warn('[recover-account] 400 invalid_field_types');
    return jsonResponse({ error_code: 'recovery_failed' }, 400, cors.headers);
  }

  const username = payload.username.trim().toLowerCase();
  const recoveryCode = payload.recoveryCode.trim();
  const normalizedCode = normalizeRecoveryCode(recoveryCode);
  const newPassword = payload.newPassword;

  if (
    !USERNAME_REGEX.test(username) ||
    !normalizedCode ||
    recoveryCode.length > MAX_RECOVERY_CODE_LENGTH ||
    newPassword.length > MAX_PASSWORD_LENGTH
  ) {
    console.warn('[recover-account] 400 invalid_input');
    return jsonResponse({ error_code: 'recovery_failed' }, 400, cors.headers);
  }

  if (newPassword.length < 8) {
    console.warn('[recover-account] 400 weak_password');
    return jsonResponse({ error_code: 'weak_password' }, 400, cors.headers);
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  // 1. Atomic rate-limit reservation BEFORE expensive PBKDF2 hashing (fail-closed)
  const clientIp = extractClientIp(req);
  const rateKeyHash = await sha256Hex(`recover:${clientIp}:${username}`);

  const { data: attemptData, error: attemptError } = await supabaseAdmin.rpc(
    'consume_recovery_attempt',
    {
      p_rate_key_hash: rateKeyHash,
      p_username: username,
      p_max_attempts: MAX_ATTEMPTS_PER_WINDOW,
      p_window_seconds: WINDOW_SECONDS,
      p_lockout_seconds: LOCKOUT_SECONDS,
    }
  );

  const attemptRow: ConsumeAttemptRow | null = Array.isArray(attemptData)
    ? ((attemptData[0] as ConsumeAttemptRow | undefined) ?? null)
    : ((attemptData as ConsumeAttemptRow | null) ?? null);

  if (attemptError || !attemptRow || typeof attemptRow.allowed !== 'boolean') {
    console.error('[recover-account] 503 rate_limiter_unavailable', {
      pgCode: attemptError?.code ?? 'invalid_response',
    });
    return jsonResponse({ error_code: 'service_unavailable' }, 503, cors.headers);
  }

  if (!attemptRow.allowed) {
    console.warn('[recover-account] 429 rate_limited');
    return jsonResponse({ error_code: 'rate_limited' }, 429, cors.headers);
  }

  // 2. Verify recovery code in constant time (with dummy work if account/record missing)
  if (!attemptRow.user_id || !attemptRow.code_hash || !attemptRow.code_salt) {
    await hashRecoveryCode(normalizedCode, '000102030405060708090a0b0c0d0e0f');
    console.warn('[recover-account] 400 recovery_failed_no_material');
    return jsonResponse({ error_code: 'recovery_failed' }, 400, cors.headers);
  }

  const storedHashBytes = hexToBytes(attemptRow.code_hash);
  const storedSaltBytes = hexToBytes(attemptRow.code_salt);

  if (storedHashBytes.length !== 32 || storedSaltBytes.length < 16) {
    console.warn('[recover-account] 400 invalid_stored_material');
    return jsonResponse({ error_code: 'recovery_failed' }, 400, cors.headers);
  }

  const computedHash = await hashRecoveryCode(
    normalizedCode,
    attemptRow.code_salt
  );

  const isValid = constantTimeEqual(
    hexToBytes(computedHash),
    storedHashBytes
  );

  if (!isValid) {
    console.warn('[recover-account] 400 recovery_code_mismatch');
    return jsonResponse({ error_code: 'recovery_failed' }, 400, cors.headers);
  }

  // 3. Atomically consume & rotate the recovery code BEFORE updating the password.
  //    This guarantees two parallel requests with the same code cannot both succeed,
  //    and ensures the old recovery code is never reusable even on partial failure.
  const nextRecoveryCode = generateRecoveryCode();
  const nextSalt = generateSaltHex();
  const nextHash = await hashRecoveryCode(nextRecoveryCode, nextSalt);

  const { data: rotated, error: rotateError } = await supabaseAdmin.rpc(
    'rotate_recovery_code_if_matches',
    {
      p_user_id: attemptRow.user_id,
      p_expected_hash: attemptRow.code_hash,
      p_expected_salt: attemptRow.code_salt,
      p_next_hash: nextHash,
      p_next_salt: nextSalt,
    }
  );

  if (rotateError) {
    console.error('[recover-account] 503 rotate_code_error', {
      pgCode: rotateError.code ?? 'unknown',
    });
    return jsonResponse({ error_code: 'service_unavailable' }, 503, cors.headers);
  }

  if (rotated !== true) {
    // Another concurrent request already consumed and rotated this recovery code
    console.warn('[recover-account] 409 concurrent_code_replay');
    return jsonResponse({ error_code: 'recovery_failed' }, 409, cors.headers);
  }

  // 4. Update password in Supabase Auth after the old recovery code is invalidated.
  //    Partial-failure policy: if Auth rejects or times out here, the old recovery code
  //    remains invalidated (never restored/reusable) and we return 503 so the failure
  //    is explicit rather than silently leaving a stale code active.
  const { error: updatePasswordError } =
    await supabaseAdmin.auth.admin.updateUserById(attemptRow.user_id, {
      password: newPassword,
    });

  if (updatePasswordError) {
    console.error('[recover-account] 503 password_update_after_rotation_failed', {
      authStatus: updatePasswordError.status ?? 500,
    });
    return jsonResponse({ error_code: 'service_unavailable' }, 503, cors.headers);
  }

  // 5. Clear origin+username rate limit on full success (best-effort)
  const { error: clearRateError } = await supabaseAdmin.rpc(
    'clear_recovery_rate_limit',
    {
      p_rate_key_hash: rateKeyHash,
    }
  );
  if (clearRateError) {
    console.warn('[recover-account] clear_rate_limit_failed', {
      pgCode: clearRateError.code ?? 'unknown',
    });
  }

  return jsonResponse(
    {
      success: true,
      recoveryCode: nextRecoveryCode,
    },
    200,
    cors.headers
  );
});
