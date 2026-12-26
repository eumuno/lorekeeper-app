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
  userId: string,
  documentId: string,
  nextTagIds: string[]
): Promise<string[]> {
  const client = requireSupabase();
  const uniqueNext = Array.from(new Set(nextTagIds));

  const { data: existingRows, error: fetchError } = await client
    .from('document_tags')
    .select('tag_id')
    .eq('user_id', userId)
    .eq('document_id', documentId);

  if (fetchError) {
    throw new AuthServiceError(mapToErrorCode(fetchError, 'tag_save'));
  }

  const currentIds = new Set((existingRows ?? []).map((row) => row.tag_id as string));
  const nextSet = new Set(uniqueNext);

  const toAdd = uniqueNext.filter((id) => !currentIds.has(id));
  const toRemove = Array.from(currentIds).filter((id) => !nextSet.has(id));

  if (toRemove.length > 0) {
    const { error: removeError } = await client
      .from('document_tags')
      .delete()
      .eq('user_id', userId)
      .eq('document_id', documentId)
      .in('tag_id', toRemove);

    if (removeError) {
      throw new AuthServiceError(mapToErrorCode(removeError, 'tag_save'));
    }
  }

  if (toAdd.length > 0) {
    const { error: addError } = await client.from('document_tags').insert(
      toAdd.map((tagId) => ({
        user_id: userId,
        document_id: documentId,
        tag_id: tagId,
      }))
    );

    if (addError) {
      throw new AuthServiceError(mapToErrorCode(addError, 'tag_save'));
    }
  }

  return uniqueNext;
}
