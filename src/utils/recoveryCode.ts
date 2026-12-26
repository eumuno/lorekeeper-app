// Author: EuMuno (@eumuno)

// Cryptographic recovery code generation and PBKDF2-SHA256 hashing.
// Parameters match supabase/functions/recover-account/index.ts.

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PBKDF2_ITERATIONS = 100_000;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.trim();
  const buffer = new ArrayBuffer(clean.length / 2);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Generates a high-entropy 24-character recovery code formatted in 6 groups of 4.
 * Uses Web Crypto API (crypto.getRandomValues) with an unambiguous alphabet.
 */
export function generateRecoveryCode(): string {
  const totalChars = 24;
  const randomBytes = new Uint8Array(totalChars);
  window.crypto.getRandomValues(randomBytes);

  let raw = '';
  for (let i = 0; i < totalChars; i++) {
    raw += RECOVERY_ALPHABET[randomBytes[i] % RECOVERY_ALPHABET.length];
  }

  return raw.match(/.{1,4}/g)!.join('-');
}

export async function hashRecoveryCode(
  code: string
): Promise<{ hash: string; salt: string }> {
  const saltBytes = new Uint8Array(16);
  window.crypto.getRandomValues(saltBytes);
  const salt = bytesToHex(saltBytes);

  const normalized = normalizeRecoveryCode(code);
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(normalized),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derivedBits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  return {
    hash: bytesToHex(new Uint8Array(derivedBits)),
    salt,
  };
}
