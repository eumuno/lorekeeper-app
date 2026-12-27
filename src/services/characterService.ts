// Author: EuMuno (@eumuno)

import { supabase } from '../lib/supabase';
import { AuthServiceError } from '../types/auth';
import type { CharacterRecord, CharacterWithTags } from '../types/library';
import { mapToErrorCode } from '../utils/errorMapper';
import { NAME_MAX_LENGTH, shortenGeneratedLabel } from '../utils/textLimits';
import { deleteCharacterAvatar } from './storageService';

function requireSupabase() {
  if (!supabase) {
    throw new AuthServiceError('supabase_not_configured');
  }
  return supabase;
}

export interface CharacterFormInput {
  folder_id: string | null;
  full_name: string;
  nicknames: string | null;
  age: string | null;
  birth_date: string | null;
  pronouns: string | null;
  nationality: string | null;
  species: string | null;
  universe: string | null;
  appearance: string | null;
  personality: string | null;
  backstory: string | null;
  abilities: string | null;
  relationships: string | null;
  family: string | null;
  likes: string | null;
  dislikes: string | null;
  fears: string | null;
  goals: string | null;
  trivia: string | null;
  additional_notes: string | null;
  markdown_notes: string;
  custom_fields: Record<string, string>;
  avatar_path?: string | null;
  is_favorite?: boolean;
  tag_ids?: string[];
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeCustomFields(
  fields: Record<string, string> | null | undefined
): Record<string, string> {
  if (!fields || typeof fields !== 'object') return {};
  const result: Record<string, string> = {};
  for (const [rawKey, rawVal] of Object.entries(fields)) {
    const key = rawKey.trim();
    const val = typeof rawVal === 'string' ? rawVal.trim() : '';
    if (key && val) {
      result[key] = val;
    }
  }
  return result;
}

function normalizeCharacterRecord(row: CharacterRecord): CharacterRecord {
  return {
    ...row,
    markdown_notes: row.markdown_notes ?? '',
    custom_fields:
      row.custom_fields && typeof row.custom_fields === 'object'
        ? (row.custom_fields as Record<string, string>)
        : {},
  };
}

export async function listCharacters(userId: string): Promise<CharacterWithTags[]> {
  const client = requireSupabase();

  const [charsRes, charTagsRes] = await Promise.all([
    client
      .from('characters')
      .select('*')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .order('updated_at', { ascending: false }),
    client
      .from('character_tags')
      .select('character_id, tag_id')
      .eq('user_id', userId),
  ]);

  if (charsRes.error) {
    throw new AuthServiceError(mapToErrorCode(charsRes.error, 'character_load'));
  }
  if (charTagsRes.error) {
    throw new AuthServiceError(mapToErrorCode(charTagsRes.error, 'character_load'));
  }

  const tagsByCharacter = new Map<string, string[]>();
  for (const row of charTagsRes.data ?? []) {
    const existing = tagsByCharacter.get(row.character_id) ?? [];
    existing.push(row.tag_id);
    tagsByCharacter.set(row.character_id, existing);
  }

  return ((charsRes.data ?? []) as CharacterRecord[]).map((row) => ({
    ...normalizeCharacterRecord(row),
    tag_ids: tagsByCharacter.get(row.id) ?? [],
  }));
}

export async function getCharacterById(
  userId: string,
  characterId: string
): Promise<CharacterWithTags> {
  const client = requireSupabase();

  const [charRes, tagsRes] = await Promise.all([
    client
      .from('characters')
      .select('*')
      .eq('user_id', userId)
      .eq('id', characterId)
      .is('deleted_at', null)
      .single(),
    client
      .from('character_tags')
      .select('tag_id')
      .eq('user_id', userId)
      .eq('character_id', characterId),
  ]);

  if (charRes.error) {
    throw new AuthServiceError(mapToErrorCode(charRes.error, 'character_load'));
  }
  if (tagsRes.error) {
    throw new AuthServiceError(mapToErrorCode(tagsRes.error, 'character_load'));
  }

  return {
    ...normalizeCharacterRecord(charRes.data as CharacterRecord),
    tag_ids: (tagsRes.data ?? []).map((row) => row.tag_id),
  };
}

export async function setCharacterTags(
  userId: string,
  characterId: string,
  tagIds: string[]
): Promise<void> {
  const client = requireSupabase();
  const uniqueTagIds = Array.from(new Set(tagIds));

  const { error: deleteError } = await client
    .from('character_tags')
    .delete()
    .eq('user_id', userId)
    .eq('character_id', characterId);

  if (deleteError) {
    throw new AuthServiceError(mapToErrorCode(deleteError, 'character_save'));
  }

  if (uniqueTagIds.length === 0) return;

  const { error: insertError } = await client.from('character_tags').insert(
    uniqueTagIds.map((tagId) => ({
      user_id: userId,
      character_id: characterId,
      tag_id: tagId,
    }))
  );

  if (insertError) {
    throw new AuthServiceError(mapToErrorCode(insertError, 'character_save'));
  }
}

export async function createCharacter(
  userId: string,
  input: CharacterFormInput
): Promise<CharacterWithTags> {
  const client = requireSupabase();

  const payload = {
    user_id: userId,
    folder_id: input.folder_id ?? null,
    full_name: input.full_name.trim(),
    nicknames: normalizeOptionalText(input.nicknames),
    age: normalizeOptionalText(input.age),
    birth_date: normalizeOptionalText(input.birth_date),
    pronouns: normalizeOptionalText(input.pronouns),
    nationality: normalizeOptionalText(input.nationality),
    species: normalizeOptionalText(input.species),
    universe: normalizeOptionalText(input.universe),
    appearance: normalizeOptionalText(input.appearance),
    personality: normalizeOptionalText(input.personality),
    backstory: normalizeOptionalText(input.backstory),
    abilities: normalizeOptionalText(input.abilities),
    relationships: normalizeOptionalText(input.relationships),
    family: normalizeOptionalText(input.family),
    likes: normalizeOptionalText(input.likes),
    dislikes: normalizeOptionalText(input.dislikes),
    fears: normalizeOptionalText(input.fears),
    goals: normalizeOptionalText(input.goals),
    trivia: normalizeOptionalText(input.trivia),
    additional_notes: normalizeOptionalText(input.additional_notes),
    markdown_notes: input.markdown_notes ?? '',
    custom_fields: normalizeCustomFields(input.custom_fields),
    avatar_path: input.avatar_path ?? null,
    is_favorite: input.is_favorite ?? false,
  };

  const { data, error } = await client
    .from('characters')
    .insert(payload)
    .select('*')
    .single();

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'character_save'));
  }

  const created = normalizeCharacterRecord(data as CharacterRecord);
  const tagIds = input.tag_ids ?? [];
  if (tagIds.length > 0) {
    await setCharacterTags(userId, created.id, tagIds);
  }

  return {
    ...created,
    tag_ids: tagIds,
  };
}

export async function updateCharacter(
  userId: string,
  characterId: string,
  input: CharacterFormInput
): Promise<CharacterWithTags> {
  const client = requireSupabase();

  const payload: Record<string, unknown> = {
    folder_id: input.folder_id ?? null,
    full_name: input.full_name.trim(),
    nicknames: normalizeOptionalText(input.nicknames),
    age: normalizeOptionalText(input.age),
    birth_date: normalizeOptionalText(input.birth_date),
    pronouns: normalizeOptionalText(input.pronouns),
    nationality: normalizeOptionalText(input.nationality),
    species: normalizeOptionalText(input.species),
    universe: normalizeOptionalText(input.universe),
    appearance: normalizeOptionalText(input.appearance),
    personality: normalizeOptionalText(input.personality),
    backstory: normalizeOptionalText(input.backstory),
    abilities: normalizeOptionalText(input.abilities),
    relationships: normalizeOptionalText(input.relationships),
    family: normalizeOptionalText(input.family),
    likes: normalizeOptionalText(input.likes),
    dislikes: normalizeOptionalText(input.dislikes),
    fears: normalizeOptionalText(input.fears),
    goals: normalizeOptionalText(input.goals),
    trivia: normalizeOptionalText(input.trivia),
    additional_notes: normalizeOptionalText(input.additional_notes),
    markdown_notes: input.markdown_notes ?? '',
    custom_fields: normalizeCustomFields(input.custom_fields),
  };

  if (input.avatar_path !== undefined) {
    payload.avatar_path = input.avatar_path;
  }

  if (input.is_favorite !== undefined) {
    payload.is_favorite = input.is_favorite;
  }

  const { data, error } = await client
    .from('characters')
    .update(payload)
    .eq('user_id', userId)
    .eq('id', characterId)
    .select('*')
    .single();

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'character_save'));
  }

  const updated = normalizeCharacterRecord(data as CharacterRecord);
  let nextTagIds = input.tag_ids;
  if (nextTagIds !== undefined) {
    await setCharacterTags(userId, characterId, nextTagIds);
  } else {
    const { data: existingTags } = await client
      .from('character_tags')
      .select('tag_id')
      .eq('user_id', userId)
      .eq('character_id', characterId);
    nextTagIds = (existingTags ?? []).map((row) => row.tag_id);
  }

  return {
    ...updated,
    tag_ids: nextTagIds,
  };
}

export async function updateCharacterAvatarPath(
  userId: string,
  characterId: string,
  avatarPath: string | null
): Promise<CharacterRecord> {
  const client = requireSupabase();

  const { data, error } = await client
    .from('characters')
    .update({ avatar_path: avatarPath })
    .eq('user_id', userId)
    .eq('id', characterId)
    .select('*')
    .single();

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'character_save'));
  }

  return normalizeCharacterRecord(data as CharacterRecord);
}

export async function toggleCharacterFavorite(
  userId: string,
  characterId: string,
  isFavorite: boolean
): Promise<CharacterRecord> {
  const client = requireSupabase();

  const { data, error } = await client
    .from('characters')
    .update({ is_favorite: isFavorite })
    .eq('user_id', userId)
    .eq('id', characterId)
    .select('*')
    .single();

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'character_save'));
  }

  return normalizeCharacterRecord(data as CharacterRecord);
}

export async function duplicateCharacter(
  userId: string,
  source: CharacterWithTags,
  copySuffix: string
): Promise<CharacterWithTags> {
  const baseName = source.full_name.trim();
  const suffix = ' ' + copySuffix;
  const duplicatedName = baseName
    ? shortenGeneratedLabel(baseName, NAME_MAX_LENGTH - suffix.length) + suffix
    : '';

  return createCharacter(userId, {
    folder_id: source.folder_id,
    full_name: duplicatedName,
    nicknames: source.nicknames,
    age: source.age,
    birth_date: source.birth_date,
    pronouns: source.pronouns,
    nationality: source.nationality,
    species: source.species,
    universe: source.universe,
    appearance: source.appearance,
    personality: source.personality,
    backstory: source.backstory,
    abilities: source.abilities,
    relationships: source.relationships,
    family: source.family,
    likes: source.likes,
    dislikes: source.dislikes,
    fears: source.fears,
    goals: source.goals,
    trivia: source.trivia,
    additional_notes: source.additional_notes,
    markdown_notes: source.markdown_notes,
    custom_fields: { ...source.custom_fields },
    // Do not share the same private storage path across two records
    avatar_path: null,
    is_favorite: false,
    tag_ids: [...source.tag_ids],
  });
}

export async function deleteCharacter(
  userId: string,
  character: Pick<CharacterRecord, 'id' | 'avatar_path'>
): Promise<void> {
  const client = requireSupabase();

  const { error } = await client
    .from('characters')
    .delete()
    .eq('user_id', userId)
    .eq('id', character.id);

  if (error) {
    throw new AuthServiceError(mapToErrorCode(error, 'character_delete'));
  }

  // Clean up orphaned private image in Supabase Storage
  if (character.avatar_path) {
    await deleteCharacterAvatar(character.avatar_path, { silent: true });
  }
}
