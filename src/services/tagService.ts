// Author: EuMuno (@eumuno)

import { supabase } from '../lib/supabase';
import { AuthServiceError } from '../types/auth';
import type { Tag } from '../types/library';
import { mapToErrorCode } from '../utils/errorMapper';

function requireSupabase() {
  if (!supabase) {
    throw new AuthServiceError('supabase_not_configured');
  }
  return supabase;
}

export async function listTags(userId: string): Promise<Tag[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('tags')
    .select('*')
    .eq('user_id', userId)
    .order('name', { ascending: true });

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'general'));
  }

  return (data ?? []) as Tag[];
}

export async function createTag(
  userId: string,
  name: string,
  color: string | null = null
): Promise<Tag> {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new AuthServiceError('tag_name_required');
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('tags')
    .insert({
      user_id: userId,
      name: trimmed,
      color,
    })
    .select('*')
    .single();

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'tag_save'));
  }

  return data as Tag;
}

export async function updateTag(
  userId: string,
  tagId: string,
  updates: { name?: string; color?: string | null }
): Promise<Tag> {
  const payload: { name?: string; color?: string | null } = {};
  if (updates.name !== undefined) {
    const trimmed = updates.name.trim();
    if (!trimmed) {
      throw new AuthServiceError('tag_name_required');
    }
    payload.name = trimmed;
  }
  if (updates.color !== undefined) {
    payload.color = updates.color;
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('tags')
    .update(payload)
    .eq('id', tagId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'tag_save'));
  }

  return data as Tag;
}

export async function deleteTag(userId: string, tagId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('tags')
    .delete()
    .eq('id', tagId)
    .eq('user_id', userId);

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'tag_delete'));
  }
}

export async function setDocumentTags(
  _userId: string,
  documentId: string,
  nextTagIds: string[]
): Promise<string[]> {
  const client = requireSupabase();
  const uniqueNext = Array.from(new Set(nextTagIds));

  const { data, error } = await client.rpc('set_document_tags_atomic', {
    p_document_id: documentId,
    p_tag_ids: uniqueNext,
  });

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'tag_save'));
  }

  return Array.isArray(data) ? (data as string[]) : uniqueNext;
}
