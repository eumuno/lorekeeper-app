// Author: EuMuno (@eumuno)

import { supabase } from '../lib/supabase';
import { AuthServiceError } from '../types/auth';
import { logDevError, mapToErrorCode } from '../utils/errorMapper';

export const MEDIA_BUCKET = 'lorekeeper-media';
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB (matches bucket policy)

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const MIME_TO_EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const SIGNED_URL_TTL_SECONDS = 60 * 60; // 1 hour
const SIGNED_URL_CACHE_BUFFER_MS = 5 * 60 * 1000; // refresh 5 min before expiry

interface CachedSignedUrl {
  url: string;
  expiresAt: number;
}

const signedUrlCache = new Map<string, CachedSignedUrl>();
let activeCacheUserId: string | null = null;

function getSignedUrlCacheKey(
  storagePath: string,
  userId?: string | null
): string {
  const ownerId = userId ?? activeCacheUserId ?? 'anonymous';
  return `${ownerId}:${storagePath}`;
}

/**
 * Tracks the currently authenticated user for signed URL cache partitioning.
 * Automatically clears cached URLs whenever the user signs out or changes identity.
 */
export function setSignedUrlCacheUser(userId: string | null): void {
  if (activeCacheUserId !== userId) {
    signedUrlCache.clear();
    activeCacheUserId = userId;
  }
}

function requireSupabase() {
  if (!supabase) {
    throw new AuthServiceError('supabase_not_configured');
  }
  return supabase;
}

function generateRandomId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Validates that a file is an allowed image (JPG/PNG/WebP) within the 5 MB limit.
 */
export function validateCharacterImageFile(file: File): void {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
    throw new AuthServiceError('image_invalid_type');
  }
  if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
    throw new AuthServiceError('image_too_large');
  }
}

/**
 * Uploads a character reference image to the private `lorekeeper-media` bucket
 * under `<userId>/characters/<characterId>/...`.
 */
export async function uploadCharacterAvatar(
  userId: string,
  characterId: string,
  file: File
): Promise<string> {
  validateCharacterImageFile(file);
  const client = requireSupabase();

  const ext = MIME_TO_EXTENSION[file.type] ?? 'jpg';
  const storagePath = `${userId}/characters/${characterId}/${Date.now()}-${generateRandomId()}.${ext}`;

  const { error } = await client.storage
    .from(MEDIA_BUCKET)
    .upload(storagePath, file, {
      contentType: file.type,
      cacheControl: '3600',
      upsert: false,
    });

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'image_upload'));
  }

  return storagePath;
}

/**
 * Removes an image file from the private `lorekeeper-media` bucket and
 * invalidates any cached signed URL for it.
 */
export async function deleteCharacterAvatar(
  storagePath: string,
  options: { silent?: boolean } = {}
): Promise<void> {
  if (!storagePath) return;
  const suffix = `:${storagePath}`;
  for (const key of Array.from(signedUrlCache.keys())) {
    if (key === storagePath || key.endsWith(suffix)) {
      signedUrlCache.delete(key);
    }
  }

  const client = requireSupabase();
  const { error } = await client.storage
    .from(MEDIA_BUCKET)
    .remove([storagePath]);

  if (error) {
    if (options.silent) {
      logDevError('storage:deleteCharacterAvatar', error);
      return;
    }
    throw new AuthServiceError(mapToErrorCode(error, 'image_delete'));
  }
}

/**
 * Creates (or returns a cached) authenticated Signed URL for a private image
 * in `lorekeeper-media`. Never exposes or constructs public bucket URLs.
 */
export async function getSignedCharacterAvatarUrl(
  storagePath: string,
  userId?: string | null
): Promise<string | null> {
  if (!storagePath) return null;

  const cacheKey = getSignedUrlCacheKey(storagePath, userId);
  const now = Date.now();
  const cached = signedUrlCache.get(cacheKey);
  if (cached && cached.expiresAt > now + SIGNED_URL_CACHE_BUFFER_MS) {
    return cached.url;
  }

  const client = requireSupabase();
  const { data, error } = await client.storage
    .from(MEDIA_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);

  if (error || !data?.signedUrl) {
    logDevError('storage:createSignedUrl', error);
    return null;
  }

  signedUrlCache.set(cacheKey, {
    url: data.signedUrl,
    expiresAt: now + SIGNED_URL_TTL_SECONDS * 1000,
  });

  return data.signedUrl;
}

/**
 * Uploads a user profile avatar to the private `lorekeeper-media` bucket
 * under `<userId>/profile/...`.
 */
export async function uploadUserAvatar(
  userId: string,
  file: File
): Promise<string> {
  validateCharacterImageFile(file);
  const client = requireSupabase();

  const ext = MIME_TO_EXTENSION[file.type] ?? 'jpg';
  const storagePath = `${userId}/profile/${Date.now()}-${generateRandomId()}.${ext}`;

  const { error } = await client.storage
    .from(MEDIA_BUCKET)
    .upload(storagePath, file, {
      contentType: file.type,
      cacheControl: '3600',
      upsert: false,
    });

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'image_upload'));
  }

  return storagePath;
}

/**
 * Clears cached signed URLs (useful on sign-out or identity switch).
 */
export function clearSignedUrlCache(): void {
  signedUrlCache.clear();
}
