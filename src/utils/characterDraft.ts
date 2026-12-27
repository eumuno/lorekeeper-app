// Author: EuMuno (@eumuno)

import type { CharacterFormInput } from '../services/characterService';
import type { CharacterWithTags } from '../types/library';

export interface CustomFieldRow {
  id: string;
  key: string;
  value: string;
}

export interface CharacterDraft {
  folder_id: string | null;
  full_name: string;
  nicknames: string;
  age: string;
  birth_date: string;
  pronouns: string;
  nationality: string;
  species: string;
  universe: string;
  appearance: string;
  personality: string;
  backstory: string;
  abilities: string;
  relationships: string;
  family: string;
  likes: string;
  dislikes: string;
  fears: string;
  goals: string;
  trivia: string;
  additional_notes: string;
  markdown_notes: string;
  tag_ids: string[];
  customFields: CustomFieldRow[];
}

export type ShortFieldKey =
  | 'full_name'
  | 'nicknames'
  | 'age'
  | 'birth_date'
  | 'pronouns'
  | 'nationality'
  | 'species'
  | 'universe';

export type LongFieldKey =
  | 'appearance'
  | 'personality'
  | 'backstory'
  | 'abilities'
  | 'relationships'
  | 'family'
  | 'likes'
  | 'dislikes'
  | 'fears'
  | 'goals'
  | 'trivia'
  | 'additional_notes';

export const IDENTITY_GRID_FIELDS: ShortFieldKey[] = [
  'nicknames',
  'age',
  'birth_date',
  'pronouns',
  'nationality',
  'species',
  'universe',
];

export const EDITORIAL_SECTIONS: Array<{
  id: string;
  titleKey: string;
  fields: LongFieldKey[];
}> = [
  {
    id: 'appearancePersonality',
    titleKey: 'characters:sections.appearancePersonality',
    fields: ['appearance', 'personality'],
  },
  {
    id: 'storyAbilities',
    titleKey: 'characters:sections.storyAbilities',
    fields: ['backstory', 'abilities'],
  },
  {
    id: 'connections',
    titleKey: 'characters:sections.connections',
    fields: ['relationships', 'family'],
  },
  {
    id: 'psychology',
    titleKey: 'characters:sections.psychology',
    fields: ['likes', 'dislikes', 'fears', 'goals'],
  },
  {
    id: 'extras',
    titleKey: 'characters:sections.extras',
    fields: ['trivia', 'additional_notes'],
  },
];

const STRING_KEYS: Array<Exclude<keyof CharacterDraft, 'folder_id' | 'tag_ids' | 'customFields'>> = [
  'full_name',
  'nicknames',
  'age',
  'birth_date',
  'pronouns',
  'nationality',
  'species',
  'universe',
  'appearance',
  'personality',
  'backstory',
  'abilities',
  'relationships',
  'family',
  'likes',
  'dislikes',
  'fears',
  'goals',
  'trivia',
  'additional_notes',
  'markdown_notes',
];

export function createEmptyDraft(initialFolderId: string | null = null): CharacterDraft {
  return {
    folder_id: initialFolderId,
    full_name: '',
    nicknames: '',
    age: '',
    birth_date: '',
    pronouns: '',
    nationality: '',
    species: '',
    universe: '',
    appearance: '',
    personality: '',
    backstory: '',
    abilities: '',
    relationships: '',
    family: '',
    likes: '',
    dislikes: '',
    fears: '',
    goals: '',
    trivia: '',
    additional_notes: '',
    markdown_notes: '',
    tag_ids: [],
    customFields: [],
  };
}

export function recordToDraft(char: CharacterWithTags): CharacterDraft {
  const customEntries = Object.entries(char.custom_fields ?? {}).map(
    ([key, value], index) => ({
      id: `cf-${index}-${key}`,
      key,
      value,
    })
  );

  return {
    folder_id: char.folder_id,
    full_name: char.full_name ?? '',
    nicknames: char.nicknames ?? '',
    age: char.age ?? '',
    birth_date: char.birth_date ?? '',
    pronouns: char.pronouns ?? '',
    nationality: char.nationality ?? '',
    species: char.species ?? '',
    universe: char.universe ?? '',
    appearance: char.appearance ?? '',
    personality: char.personality ?? '',
    backstory: char.backstory ?? '',
    abilities: char.abilities ?? '',
    relationships: char.relationships ?? '',
    family: char.family ?? '',
    likes: char.likes ?? '',
    dislikes: char.dislikes ?? '',
    fears: char.fears ?? '',
    goals: char.goals ?? '',
    trivia: char.trivia ?? '',
    additional_notes: char.additional_notes ?? '',
    markdown_notes: char.markdown_notes ?? '',
    tag_ids: [...char.tag_ids],
    customFields: customEntries,
  };
}

export function draftToCustomFieldsObject(
  rows: CustomFieldRow[]
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const row of rows) {
    const key = row.key.trim();
    const val = row.value.trim();
    if (key && val) {
      result[key] = val;
    }
  }
  return result;
}

export function serializeDraft(draft: CharacterDraft): string {
  return JSON.stringify({
    ...draft,
    tag_ids: [...draft.tag_ids].sort(),
    customFields: draft.customFields.map((r) => ({ key: r.key, value: r.value })),
  });
}

export function draftToInput(draft: CharacterDraft): CharacterFormInput {
  return {
    folder_id: draft.folder_id,
    full_name: draft.full_name,
    nicknames: draft.nicknames,
    age: draft.age,
    birth_date: draft.birth_date,
    pronouns: draft.pronouns,
    nationality: draft.nationality,
    species: draft.species,
    universe: draft.universe,
    appearance: draft.appearance,
    personality: draft.personality,
    backstory: draft.backstory,
    abilities: draft.abilities,
    relationships: draft.relationships,
    family: draft.family,
    likes: draft.likes,
    dislikes: draft.dislikes,
    fears: draft.fears,
    goals: draft.goals,
    trivia: draft.trivia,
    additional_notes: draft.additional_notes,
    markdown_notes: draft.markdown_notes,
    custom_fields: draftToCustomFieldsObject(draft.customFields),
    tag_ids: draft.tag_ids,
  };
}

// ---------------------------------------------------------------------------
// Local draft safety net (localStorage), also used for brand-new sheets
// ---------------------------------------------------------------------------

export interface LocalCharacterDraft {
  draft: CharacterDraft;
  savedAt: string;
}

const LOCAL_DRAFT_PREFIX = 'lorekeeper_character_draft_v1';

function getLocalDraftKey(userId: string, characterId: string | null): string {
  return `${LOCAL_DRAFT_PREFIX}:${userId}:${characterId ?? 'new'}`;
}

export function saveLocalCharacterDraft(
  userId: string,
  characterId: string | null,
  draft: CharacterDraft
): void {
  try {
    const payload: LocalCharacterDraft = {
      draft,
      savedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(
      getLocalDraftKey(userId, characterId),
      JSON.stringify(payload)
    );
  } catch {
    // Ignore quota or private-browsing storage errors
  }
}

function sanitizeStoredDraft(raw: unknown): CharacterDraft | null {
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, unknown>;
  const result = createEmptyDraft();

  for (const key of STRING_KEYS) {
    const value = source[key];
    if (value !== undefined) {
      if (typeof value !== 'string') return null;
      result[key] = value;
    }
  }

  if (source.folder_id === null || typeof source.folder_id === 'string') {
    result.folder_id = (source.folder_id as string | null) ?? null;
  }

  if (Array.isArray(source.tag_ids)) {
    result.tag_ids = source.tag_ids.filter(
      (item): item is string => typeof item === 'string'
    );
  }

  if (Array.isArray(source.customFields)) {
    result.customFields = source.customFields
      .filter(
        (row): row is CustomFieldRow =>
          Boolean(row) &&
          typeof (row as CustomFieldRow).key === 'string' &&
          typeof (row as CustomFieldRow).value === 'string'
      )
      .map((row, index) => ({
        id:
          typeof row.id === 'string' && row.id
            ? row.id
            : `cf-restored-${index}`,
        key: row.key,
        value: row.value,
      }));
  }

  return result;
}

export function readLocalCharacterDraft(
  userId: string,
  characterId: string | null
): LocalCharacterDraft | null {
  try {
    const raw = window.localStorage.getItem(
      getLocalDraftKey(userId, characterId)
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalCharacterDraft>;
    if (typeof parsed.savedAt !== 'string') return null;
    const draft = sanitizeStoredDraft(parsed.draft);
    if (!draft) return null;
    return { draft, savedAt: parsed.savedAt };
  } catch {
    return null;
  }
}

export function clearLocalCharacterDraft(
  userId: string,
  characterId: string | null
): void {
  try {
    window.localStorage.removeItem(getLocalDraftKey(userId, characterId));
  } catch {
    // Ignore storage errors
  }
}
