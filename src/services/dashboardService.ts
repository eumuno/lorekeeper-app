// Author: EuMuno (@eumuno)

import { supabase } from '../lib/supabase';
import { AuthServiceError } from '../types/auth';
import type {
  CharacterSummary,
  DashboardSummary,
  DocumentRecord,
} from '../types/library';
import { mapToErrorCode } from '../utils/errorMapper';

function requireSupabase() {
  if (!supabase) {
    throw new AuthServiceError('supabase_not_configured');
  }
  return supabase;
}

export async function fetchDashboardSummary(
  userId: string
): Promise<DashboardSummary> {
  const client = requireSupabase();

  const [
    docsCountRes,
    charsCountRes,
    foldersCountRes,
    favDocsCountRes,
    favCharsCountRes,
    continueEditingRes,
    recentDocsRes,
    recentCharsRes,
    favDocsRes,
    favCharsRes,
  ] = await Promise.all([
    client
      .from('documents')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .is('deleted_at', null),
    client
      .from('characters')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .is('deleted_at', null),
    client
      .from('folders')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .is('deleted_at', null),
    client
      .from('documents')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('is_favorite', true)
      .is('deleted_at', null),
    client
      .from('characters')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('is_favorite', true)
      .is('deleted_at', null),
    client
      .from('documents')
      .select('*')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .not('last_opened_at', 'is', null)
      .order('last_opened_at', { ascending: false })
      .limit(4),
    client
      .from('documents')
      .select('*')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .order('updated_at', { ascending: false })
      .limit(6),
    client
      .from('characters')
      .select('id, user_id, folder_id, full_name, nicknames, universe, avatar_path, is_favorite, deleted_at, created_at, updated_at')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .order('updated_at', { ascending: false })
      .limit(6),
    client
      .from('documents')
      .select('*')
      .eq('user_id', userId)
      .eq('is_favorite', true)
      .is('deleted_at', null)
      .order('updated_at', { ascending: false })
      .limit(6),
    client
      .from('characters')
      .select('id, user_id, folder_id, full_name, nicknames, universe, avatar_path, is_favorite, deleted_at, created_at, updated_at')
      .eq('user_id', userId)
      .eq('is_favorite', true)
      .is('deleted_at', null)
      .order('updated_at', { ascending: false })
      .limit(6),
  ]);

  const firstError =
    docsCountRes.error ||
    charsCountRes.error ||
    foldersCountRes.error ||
    favDocsCountRes.error ||
    favCharsCountRes.error ||
    continueEditingRes.error ||
    recentDocsRes.error ||
    recentCharsRes.error ||
    favDocsRes.error ||
    favCharsRes.error;

  if (firstError) {
    throw new AuthServiceError(mapToErrorCode(firstError, 'general'));
  }

  return {
    counts: {
      documents: docsCountRes.count ?? 0,
      characters: charsCountRes.count ?? 0,
      folders: foldersCountRes.count ?? 0,
      favorites: (favDocsCountRes.count ?? 0) + (favCharsCountRes.count ?? 0),
    },
    continueEditing: (continueEditingRes.data ?? []) as DocumentRecord[],
    recentDocuments: (recentDocsRes.data ?? []) as DocumentRecord[],
    recentCharacters: (recentCharsRes.data ?? []) as CharacterSummary[],
    favoriteDocuments: (favDocsRes.data ?? []) as DocumentRecord[],
    favoriteCharacters: (favCharsRes.data ?? []) as CharacterSummary[],
  };
}

export async function createQuickCharacter(
  userId: string,
  input: { fullName: string; universe?: string }
): Promise<CharacterSummary> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('characters')
    .insert({
      user_id: userId,
      full_name: input.fullName.trim(),
      universe: input.universe?.trim() || null,
    })
    .select('id, user_id, folder_id, full_name, nicknames, universe, is_favorite, deleted_at, created_at, updated_at')
    .single();

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'character_save'));
  }

  return data as CharacterSummary;
}
