// Author: EuMuno (@eumuno)

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Copy,
  Eye,
  Folder as FolderIcon,
  Loader2,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CharacterAvatar } from '../components/characters/CharacterAvatar';
import { CharacterImageUploader } from '../components/characters/CharacterImageUploader';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { MarkdownPreview } from '../components/editor/MarkdownPreview';
import { AppShell } from '../components/layout/AppShell';
import { useAuth } from '../contexts/AuthContext';
import { useLibrary } from '../contexts/LibraryContext';
import { useToast } from '../contexts/ToastContext';
import { getActiveLanguage } from '../i18n';
import {
  createCharacter,
  deleteCharacter,
  duplicateCharacter,
  getCharacterById,
  toggleCharacterFavorite,
  updateCharacter,
  updateCharacterAvatarPath,
} from '../services/characterService';
import { buildFolderTree, flattenFolderTree } from '../services/folderService';
import {
  deleteCharacterAvatar,
  uploadCharacterAvatar,
} from '../services/storageService';
import {
  TAG_COLOR_SWATCHES,
  type CharacterWithTags,
} from '../types/library';
import { mapToErrorCode } from '../utils/errorMapper';
import {
  compareLocalized,
  formatDate,
  formatDateTime,
  formatRelativeTime,
} from '../utils/formatters';

interface CustomFieldRow {
  id: string;
  key: string;
  value: string;
}

interface CharacterDraft {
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

function createEmptyDraft(initialFolderId: string | null = null): CharacterDraft {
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

function recordToDraft(char: CharacterWithTags): CharacterDraft {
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

function draftToCustomFieldsObject(rows: CustomFieldRow[]): Record<string, string> {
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

function serializeDraft(draft: CharacterDraft): string {
  return JSON.stringify({
    ...draft,
    tag_ids: [...draft.tag_ids].sort(),
    customFields: draft.customFields.map((r) => ({ key: r.key, value: r.value })),
  });
}

type ShortFieldKey =
  | 'full_name'
  | 'nicknames'
  | 'age'
  | 'birth_date'
  | 'pronouns'
  | 'nationality'
  | 'species'
  | 'universe';

type LongFieldKey =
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

const IDENTITY_GRID_FIELDS: ShortFieldKey[] = [
  'nicknames',
  'age',
  'birth_date',
  'pronouns',
  'nationality',
  'species',
  'universe',
];

const EDITORIAL_SECTIONS: Array<{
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

export function CharacterDetailPage() {
  const { id } = useParams<{ id: string }>();
  const isNewMode = !id || id === 'new';
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation(['characters', 'common', 'errors']);
  const { user } = useAuth();
  const { folders, tags, bumpDataVersion } = useLibrary();
  const { showToast } = useToast();
  const activeLanguage = getActiveLanguage();

  const routeState = location.state as { startInEditMode?: boolean } | null;

  const [character, setCharacter] = useState<CharacterWithTags | null>(null);
  const [draft, setDraft] = useState<CharacterDraft>(() => createEmptyDraft());
  const [baselineSnapshot, setBaselineSnapshot] = useState<string>(() =>
    serializeDraft(createEmptyDraft())
  );

  const [editing, setEditing] = useState<boolean>(
    isNewMode || Boolean(routeState?.startInEditMode)
  );
  const [notesTab, setNotesTab] = useState<'write' | 'preview'>('write');
  const [loading, setLoading] = useState<boolean>(!isNewMode);
  const [saving, setSaving] = useState<boolean>(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  // Pending image for unsaved new character
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [unsavedConfirmAction, setUnsavedConfirmAction] = useState<
    null | (() => void)
  >(null);

  useEffect(() => {
    if (!pendingFile) {
      setPendingPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(pendingFile);
    setPendingPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [pendingFile]);

  const loadCharacter = useCallback(async () => {
    if (isNewMode) {
      const fresh = createEmptyDraft();
      setCharacter(null);
      setDraft(fresh);
      setBaselineSnapshot(serializeDraft(fresh));
      setEditing(true);
      setLoading(false);
      setErrorCode(null);
      setPendingFile(null);
      return;
    }

    if (!user || !id) return;
    setLoading(true);
    setErrorCode(null);
    try {
      const fetched = await getCharacterById(user.id, id);
      const nextDraft = recordToDraft(fetched);
      setCharacter(fetched);
      setDraft(nextDraft);
      setBaselineSnapshot(serializeDraft(nextDraft));
      setEditing(Boolean(routeState?.startInEditMode));
      setPendingFile(null);
    } catch (error) {
      setErrorCode(mapToErrorCode(error, 'character_load'));
    } finally {
      setLoading(false);
    }
  }, [id, isNewMode, user, routeState?.startInEditMode]);

  useEffect(() => {
    void loadCharacter();
  }, [loadCharacter]);

  const isDirty = useMemo(
    () =>
      editing &&
      (serializeDraft(draft) !== baselineSnapshot || Boolean(pendingFile)),
    [editing, draft, baselineSnapshot, pendingFile]
  );

  useEffect(() => {
    if (!isDirty) return;
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const folderOptions = useMemo(
    () => flattenFolderTree(buildFolderTree(folders, activeLanguage)),
    [folders, activeLanguage]
  );

  const folderMap = useMemo(
    () => new Map(folders.map((folder) => [folder.id, folder])),
    [folders]
  );

  const tagMap = useMemo(
    () => new Map(tags.map((tag) => [tag.id, tag])),
    [tags]
  );

  const sortedTags = useMemo(
    () =>
      [...tags].sort((a, b) => compareLocalized(a.name, b.name, activeLanguage)),
    [tags, activeLanguage]
  );

  function updateField<K extends keyof CharacterDraft>(
    key: K,
    value: CharacterDraft[K]
  ) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  function toggleTag(tagId: string) {
    setDraft((prev) => {
      const exists = prev.tag_ids.includes(tagId);
      return {
        ...prev,
        tag_ids: exists
          ? prev.tag_ids.filter((idItem) => idItem !== tagId)
          : [...prev.tag_ids, tagId],
      };
    });
  }

  function addCustomFieldRow() {
    setDraft((prev) => ({
      ...prev,
      customFields: [
        ...prev.customFields,
        {
          id: `cf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          key: '',
          value: '',
        },
      ],
    }));
  }

  function updateCustomFieldRow(
    rowId: string,
    field: 'key' | 'value',
    value: string
  ) {
    setDraft((prev) => ({
      ...prev,
      customFields: prev.customFields.map((row) =>
        row.id === rowId ? { ...row, [field]: value } : row
      ),
    }));
  }

  function removeCustomFieldRow(rowId: string) {
    setDraft((prev) => ({
      ...prev,
      customFields: prev.customFields.filter((row) => row.id !== rowId),
    }));
  }

  function requestLeaveOrAction(action: () => void) {
    if (isDirty) {
      setUnsavedConfirmAction(() => action);
    } else {
      action();
    }
  }

  async function handleSave(event?: FormEvent) {
    if (event) event.preventDefault();
    if (!user || saving) return;

    setSaving(true);
    try {
      const inputPayload = {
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

      if (isNewMode) {
        let created = await createCharacter(user.id, inputPayload);

        if (pendingFile) {
          try {
            const uploadedPath = await uploadCharacterAvatar(
              user.id,
              created.id,
              pendingFile
            );
            try {
              const updatedRow = await updateCharacterAvatarPath(
                user.id,
                created.id,
                uploadedPath
              );
              created = { ...created, avatar_path: updatedRow.avatar_path };
            } catch (dbErr) {
              await deleteCharacterAvatar(uploadedPath, { silent: true });
              throw dbErr;
            }
          } catch (uploadError) {
            const code = mapToErrorCode(uploadError, 'image_upload');
            showToast(t(`errors:${code}`), 'error');
          }
        }

        bumpDataVersion();
        setPendingFile(null);
        showToast(t('characters:toasts.created'));
        navigate(`/characters/${created.id}`, { replace: true });
      } else if (character) {
        const updated = await updateCharacter(
          user.id,
          character.id,
          inputPayload
        );
        const nextDraft = recordToDraft(updated);
        setCharacter(updated);
        setDraft(nextDraft);
        setBaselineSnapshot(serializeDraft(nextDraft));
        setEditing(false);
        bumpDataVersion();
        showToast(t('characters:toasts.saved'));
      }
    } catch (error) {
      const code = mapToErrorCode(error, 'character_save');
      showToast(t(`errors:${code}`), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleFavorite() {
    if (!user || !character) return;
    const nextValue = !character.is_favorite;
    setCharacter({ ...character, is_favorite: nextValue });
    try {
      await toggleCharacterFavorite(user.id, character.id, nextValue);
      bumpDataVersion();
      showToast(
        nextValue
          ? t('characters:toasts.favorited')
          : t('characters:toasts.unfavorited')
      );
    } catch (error) {
      setCharacter({ ...character, is_favorite: !nextValue });
      const code = mapToErrorCode(error, 'character_save');
      showToast(t(`errors:${code}`), 'error');
    }
  }

  async function handleDuplicate() {
    if (!user || !character) return;
    try {
      const created = await duplicateCharacter(
        user.id,
        character,
        t('characters:detail.copySuffix')
      );
      bumpDataVersion();
      showToast(t('characters:toasts.duplicated'));
      navigate(`/characters/${created.id}`);
    } catch (error) {
      const code = mapToErrorCode(error, 'character_save');
      showToast(t(`errors:${code}`), 'error');
    }
  }

  async function handleConfirmDelete() {
    if (!user || !character) return;
    setDeletingBusy(true);
    try {
      const name = character.full_name.trim() || t('characters:unnamed');
      await deleteCharacter(user.id, character);
      bumpDataVersion();
      showToast(t('characters:toasts.deleted', { name }));
      navigate('/characters', { replace: true });
    } catch (error) {
      const code = mapToErrorCode(error, 'character_delete');
      showToast(t(`errors:${code}`), 'error');
    } finally {
      setDeletingBusy(false);
    }
  }

  const displayName =
    (editing ? draft.full_name : character?.full_name ?? '').trim() ||
    t('characters:unnamed');

  const currentFolder = character?.folder_id
    ? folderMap.get(character.folder_id)
    : null;

  const currentTags = useMemo(() => {
    const ids = character?.tag_ids ?? [];
    return ids
      .map((tagId) => tagMap.get(tagId))
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [character?.tag_ids, tagMap]);

  const filledIdentityFields = useMemo(() => {
    if (!character) return [];
    return IDENTITY_GRID_FIELDS.filter((key) => Boolean(character[key]?.trim()));
  }, [character]);

  const filledEditorialSections = useMemo(() => {
    if (!character) return [];
    return EDITORIAL_SECTIONS.map((section) => ({
      ...section,
      filledFields: section.fields.filter((field) =>
        Boolean(character[field]?.trim())
      ),
    })).filter((section) => section.filledFields.length > 0);
  }, [character]);

  const customFieldEntries = useMemo(() => {
    if (!character?.custom_fields) return [];
    return Object.entries(character.custom_fields).filter(
      ([k, v]) => k.trim() && String(v).trim()
    );
  }, [character?.custom_fields]);

  const hasAnyReadableDetails =
    filledIdentityFields.length > 0 ||
    filledEditorialSections.length > 0 ||
    customFieldEntries.length > 0 ||
    Boolean(character?.markdown_notes?.trim());

  if (loading) {
    return (
      <AppShell>
        <div className="flex min-h-[50vh] items-center justify-center">
          <div className="flex items-center gap-2.5 text-sm text-ink-muted">
            <Loader2 className="h-5 w-5 animate-spin text-accent" aria-hidden="true" />
            <span>{t('common:loading')}</span>
          </div>
        </div>
      </AppShell>
    );
  }

  if (errorCode) {
    return (
      <AppShell>
        <div className="mx-auto max-w-xl space-y-4 py-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-danger-soft text-danger">
            <AlertCircle className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="text-sm text-ink">
            {t(`errors:${errorCode}` as 'errors:unknown_error')}
          </p>
          <Link
            to="/characters"
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-surface-muted"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{t('characters:actions.backToList')}</span>
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-6 pb-10">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() =>
              requestLeaveOrAction(() => navigate('/characters'))
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('characters:actions.backToList')}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {!isNewMode && character && !editing && (
              <>
                <button
                  type="button"
                  onClick={() => void handleToggleFavorite()}
                  aria-label={
                    character.is_favorite
                      ? t('characters:actions.unfavorite')
                      : t('characters:actions.favorite')
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-muted"
                >
                  <Star
                    className={`h-3.5 w-3.5 ${
                      character.is_favorite
                        ? 'fill-warning text-warning'
                        : 'text-ink-muted'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="hidden sm:inline">
                    {character.is_favorite
                      ? t('characters:actions.unfavorite')
                      : t('characters:actions.favorite')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleDuplicate()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-muted"
                >
                  <Copy className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                  <span className="hidden sm:inline">
                    {t('characters:actions.duplicate')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setDeleteDialogOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-danger/30 bg-danger-soft/60 px-3 py-1.5 text-xs font-medium text-danger transition-colors hover:bg-danger-soft"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">
                    {t('characters:actions.delete')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('characters:actions.edit')}</span>
                </button>
              </>
            )}

            {editing && (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    requestLeaveOrAction(() => {
                      if (isNewMode) {
                        navigate('/characters');
                      } else if (character) {
                        setDraft(recordToDraft(character));
                        setEditing(false);
                      }
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-muted disabled:opacity-60"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('characters:actions.cancel')}</span>
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {saving
                      ? t('characters:actions.saving')
                      : t('characters:actions.save')}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* EDITORIAL VIEW MODE */}
        {!editing && character ? (
          <div className="space-y-6">
            {/* Hero Profile Card */}
            <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-7">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                <CharacterAvatar
                  avatarPath={character.avatar_path}
                  name={displayName}
                  size="xl"
                />

                <div className="min-w-0 flex-1 space-y-3">
                  <div>
                    <h1 className="break-words font-serif text-2xl font-semibold tracking-tight text-ink sm:text-4xl">
                      {displayName}
                    </h1>
                    {character.nicknames && (
                      <p className="mt-1 text-sm italic text-ink-muted">
                        {character.nicknames}
                      </p>
                    )}
                  </div>

                  {/* Quick badges */}
                  <div className="flex flex-wrap items-center gap-2">
                    {character.universe && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-ink">
                        <Sparkles
                          className="h-3.5 w-3.5 text-accent"
                          aria-hidden="true"
                        />
                        <span>{character.universe}</span>
                      </span>
                    )}
                    {character.pronouns && (
                      <span className="rounded-full border border-border bg-paper px-3 py-1 text-xs text-ink-muted">
                        {character.pronouns}
                      </span>
                    )}
                    {character.species && (
                      <span className="rounded-full border border-border bg-paper px-3 py-1 text-xs text-ink-muted">
                        {character.species}
                      </span>
                    )}
                    {currentFolder && (
                      <Link
                        to={`/characters?folder=${encodeURIComponent(currentFolder.id)}`}
                        className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-medium text-ink-muted hover:text-ink"
                      >
                        <FolderIcon className="h-3 w-3" aria-hidden="true" />
                        <span>{currentFolder.name}</span>
                      </Link>
                    )}
                  </div>

                  {/* Tags */}
                  {currentTags.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {currentTags.map((tag) => {
                        const color = tag.color ?? TAG_COLOR_SWATCHES[0];
                        return (
                          <Link
                            key={tag.id}
                            to={`/characters?tag=${encodeURIComponent(tag.id)}`}
                            style={{
                              borderColor: `${color}55`,
                              backgroundColor: `${color}16`,
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium text-ink"
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: color }}
                              aria-hidden="true"
                            />
                            <span>{tag.name}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}

                  {/* Timestamps */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-ink-muted">
                    <span title={formatDateTime(character.updated_at, activeLanguage)}>
                      {t('characters:detail.updatedAt', {
                        time: formatRelativeTime(character.updated_at, activeLanguage),
                      })}
                    </span>
                    <span>
                      {t('characters:detail.createdAt', {
                        date: formatDate(character.created_at, activeLanguage),
                      })}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Empty sheet prompt */}
            {!hasAnyReadableDetails && (
              <section className="rounded-2xl border border-dashed border-border bg-surface/60 px-6 py-10 text-center">
                <p className="mx-auto max-w-md text-sm text-ink-muted">
                  {t('characters:detail.emptySheetHint')}
                </p>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('characters:actions.edit')}</span>
                </button>
              </section>
            )}

            {/* Identity Details Grid */}
            {filledIdentityFields.length > 0 && (
              <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
                <h2 className="border-b border-border pb-2.5 font-serif text-xl font-semibold text-ink">
                  {t('characters:sections.identity')}
                </h2>
                <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {filledIdentityFields.map((fieldKey) => (
                    <div
                      key={fieldKey}
                      className="rounded-xl border border-border/70 bg-paper/60 px-3.5 py-2.5"
                    >
                      <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                        {t(`characters:fields.${fieldKey}`)}
                      </dt>
                      <dd className="mt-1 break-words text-sm text-ink">
                        {character[fieldKey]}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            {/* Narrative Sections */}
            {filledEditorialSections.map((section) => (
              <section
                key={section.id}
                className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6"
              >
                <h2 className="border-b border-border pb-2.5 font-serif text-xl font-semibold text-ink">
                  {t(section.titleKey as 'characters:sections.appearancePersonality')}
                </h2>
                <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
                  {section.filledFields.map((fieldKey) => (
                    <div
                      key={fieldKey}
                      className={
                        section.filledFields.length === 1 ? 'md:col-span-2' : ''
                      }
                    >
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                        {t(`characters:fields.${fieldKey}`)}
                      </h3>
                      <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink">
                        {character[fieldKey]}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            ))}

            {/* Custom Fields */}
            {customFieldEntries.length > 0 && (
              <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
                <h2 className="border-b border-border pb-2.5 font-serif text-xl font-semibold text-ink">
                  {t('characters:sections.customFields')}
                </h2>
                <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {customFieldEntries.map(([label, val]) => (
                    <div
                      key={label}
                      className="rounded-xl border border-border/70 bg-paper/60 px-3.5 py-2.5"
                    >
                      <dt className="text-xs font-semibold text-ink-muted">
                        {label}
                      </dt>
                      <dd className="mt-1 whitespace-pre-wrap break-words text-sm text-ink">
                        {val}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            {/* Freeform Markdown Notes */}
            {character.markdown_notes.trim() && (
              <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
                <h2 className="border-b border-border pb-2.5 font-serif text-xl font-semibold text-ink">
                  {t('characters:sections.markdownNotes')}
                </h2>
                <div className="mt-4">
                  <MarkdownPreview
                    content={character.markdown_notes}
                    emptyText={t('characters:detail.emptyMarkdownNotes')}
                  />
                </div>
              </section>
            )}
          </div>
        ) : (
          /* EDIT / CREATE MODE */
          <form
            onSubmit={(event) => void handleSave(event)}
            className="space-y-6"
            noValidate
          >
            {isNewMode && (
              <header className="space-y-1">
                <h1 className="font-serif text-2xl font-semibold text-ink sm:text-3xl">
                  {t('characters:detail.newTitle')}
                </h1>
                <p className="text-sm text-ink-muted">
                  {t('characters:detail.newSubtitle')}
                </p>
              </header>
            )}

            {/* Reference Image Upload (Private Storage) */}
            {user && (
              <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
                <CharacterImageUploader
                  userId={user.id}
                  characterId={character?.id ?? null}
                  characterName={draft.full_name}
                  avatarPath={character?.avatar_path ?? null}
                  pendingPreviewUrl={pendingPreviewUrl}
                  onAvatarPathChange={(nextPath) => {
                    if (character) {
                      setCharacter({ ...character, avatar_path: nextPath });
                      bumpDataVersion();
                    }
                  }}
                  onPendingFileSelect={(file) => setPendingFile(file)}
                  disabled={saving}
                />
              </section>
            )}

            {/* Identity & Basics */}
            <section className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
              <div>
                <h2 className="font-serif text-xl font-semibold text-ink">
                  {t('characters:sections.identity')}
                </h2>
                <p className="text-xs text-ink-muted">
                  {t('characters:sections.identityHint')}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {(
                  [
                    'full_name',
                    'nicknames',
                    'universe',
                    'pronouns',
                    'age',
                    'birth_date',
                    'species',
                    'nationality',
                  ] as ShortFieldKey[]
                ).map((fieldKey) => (
                  <div key={fieldKey} className="space-y-1.5">
                    <label
                      htmlFor={`char-field-${fieldKey}`}
                      className="block text-xs font-medium text-ink"
                    >
                      {t(`characters:fields.${fieldKey}`)}
                    </label>
                    <input
                      id={`char-field-${fieldKey}`}
                      type="text"
                      value={draft[fieldKey]}
                      onChange={(event) =>
                        updateField(fieldKey, event.target.value)
                      }
                      placeholder={t(`characters:placeholders.${fieldKey}`)}
                      className="w-full rounded-lg border border-border bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </section>

            {/* Organization: Folder + Tags */}
            <section className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
              <div>
                <h2 className="font-serif text-xl font-semibold text-ink">
                  {t('characters:sections.organization')}
                </h2>
                <p className="text-xs text-ink-muted">
                  {t('characters:sections.organizationHint')}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="char-folder-select"
                    className="block text-xs font-medium text-ink"
                  >
                    {t('characters:fields.folder')}
                  </label>
                  <select
                    id="char-folder-select"
                    value={draft.folder_id ?? ''}
                    onChange={(event) =>
                      updateField('folder_id', event.target.value || null)
                    }
                    className="w-full rounded-lg border border-border bg-paper px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                  >
                    <option value="">{t('characters:fields.noFolder')}</option>
                    {folderOptions.map((folder) => (
                      <option key={folder.id} value={folder.id}>
                        {'— '.repeat(Math.min(folder.depth, 4))}
                        {folder.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-ink">
                    {t('characters:fields.tags')}
                  </span>
                  {sortedTags.length === 0 ? (
                    <p className="text-xs text-ink-muted">
                      {t('characters:fields.noTags')}
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {sortedTags.map((tag) => {
                        const selected = draft.tag_ids.includes(tag.id);
                        const color = tag.color ?? TAG_COLOR_SWATCHES[0];
                        return (
                          <button
                            key={tag.id}
                            type="button"
                            onClick={() => toggleTag(tag.id)}
                            aria-pressed={selected}
                            style={{
                              borderColor: selected ? color : `${color}4D`,
                              backgroundColor: selected
                                ? `${color}2E`
                                : `${color}0D`,
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                              selected
                                ? 'text-ink ring-1 ring-inset ring-accent/30'
                                : 'text-ink-muted hover:text-ink'
                            }`}
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: color }}
                              aria-hidden="true"
                            />
                            <span>{tag.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Narrative Sections */}
            {EDITORIAL_SECTIONS.map((section) => (
              <section
                key={section.id}
                className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6"
              >
                <h2 className="font-serif text-xl font-semibold text-ink">
                  {t(section.titleKey as 'characters:sections.appearancePersonality')}
                </h2>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {section.fields.map((fieldKey) => (
                    <div key={fieldKey} className="space-y-1.5">
                      <label
                        htmlFor={`char-field-${fieldKey}`}
                        className="block text-xs font-medium text-ink"
                      >
                        {t(`characters:fields.${fieldKey}`)}
                      </label>
                      <textarea
                        id={`char-field-${fieldKey}`}
                        rows={4}
                        value={draft[fieldKey]}
                        onChange={(event) =>
                          updateField(fieldKey, event.target.value)
                        }
                        placeholder={t(`characters:placeholders.${fieldKey}`)}
                        className="w-full rounded-lg border border-border bg-paper px-3 py-2 text-sm leading-relaxed text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </section>
            ))}

            {/* Custom Fields */}
            <section className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif text-xl font-semibold text-ink">
                    {t('characters:sections.customFields')}
                  </h2>
                  <p className="text-xs text-ink-muted">
                    {t('characters:sections.customFieldsHint')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addCustomFieldRow}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-paper px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-muted"
                >
                  <Plus className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  <span>{t('characters:actions.addCustomField')}</span>
                </button>
              </div>

              {draft.customFields.length > 0 && (
                <div className="space-y-2.5">
                  {draft.customFields.map((row) => (
                    <div
                      key={row.id}
                      className="flex flex-col gap-2 sm:flex-row sm:items-center"
                    >
                      <input
                        type="text"
                        value={row.key}
                        onChange={(event) =>
                          updateCustomFieldRow(row.id, 'key', event.target.value)
                        }
                        placeholder={t('characters:fields.customLabelPlaceholder')}
                        className="w-full rounded-lg border border-border bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none sm:w-56"
                      />
                      <input
                        type="text"
                        value={row.value}
                        onChange={(event) =>
                          updateCustomFieldRow(
                            row.id,
                            'value',
                            event.target.value
                          )
                        }
                        placeholder={t('characters:fields.customValuePlaceholder')}
                        className="min-w-0 flex-1 rounded-lg border border-border bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => removeCustomFieldRow(row.id)}
                        aria-label={t('characters:actions.removeCustomField')}
                        title={t('characters:actions.removeCustomField')}
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center self-end rounded-lg border border-border bg-paper text-ink-muted hover:bg-danger-soft hover:text-danger sm:self-auto"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Freeform Markdown Notes */}
            <section className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif text-xl font-semibold text-ink">
                    {t('characters:sections.markdownNotes')}
                  </h2>
                  <p className="text-xs text-ink-muted">
                    {t('characters:sections.markdownNotesHint')}
                  </p>
                </div>

                <div className="inline-flex rounded-lg border border-border bg-paper p-0.5">
                  <button
                    type="button"
                    onClick={() => setNotesTab('write')}
                    aria-pressed={notesTab === 'write'}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      notesTab === 'write'
                        ? 'bg-accent-soft text-ink'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('characters:actions.edit')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotesTab('preview')}
                    aria-pressed={notesTab === 'preview'}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      notesTab === 'preview'
                        ? 'bg-accent-soft text-ink'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('characters:actions.view')}</span>
                  </button>
                </div>
              </div>

              {notesTab === 'write' ? (
                <textarea
                  id="char-field-markdown_notes"
                  rows={10}
                  value={draft.markdown_notes}
                  onChange={(event) =>
                    updateField('markdown_notes', event.target.value)
                  }
                  placeholder={t('characters:placeholders.markdown_notes')}
                  className="w-full rounded-xl border border-border bg-paper px-3.5 py-3 font-mono text-sm leading-relaxed text-ink placeholder:font-sans placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
                />
              ) : (
                <div className="min-h-[14rem] rounded-xl border border-border bg-paper p-4">
                  <MarkdownPreview
                    content={draft.markdown_notes}
                    emptyText={t('characters:detail.emptyMarkdownNotes')}
                  />
                </div>
              )}
            </section>

            {/* Bottom Save Bar */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  requestLeaveOrAction(() => {
                    if (isNewMode) {
                      navigate('/characters');
                    } else if (character) {
                      setDraft(recordToDraft(character));
                      setEditing(false);
                    }
                  })
                }
                className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface-muted disabled:opacity-60"
              >
                {t('characters:actions.cancel')}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-accent px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {saving
                    ? t('characters:actions.saving')
                    : t('characters:actions.save')}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={deleteDialogOpen}
        title={t('characters:deleteDialog.title', { name: displayName })}
        description={t('characters:deleteDialog.description')}
        confirmLabel={t('characters:deleteDialog.confirm')}
        destructive
        busy={deletingBusy}
        onConfirm={() => void handleConfirmDelete()}
        onClose={() => setDeleteDialogOpen(false)}
      />

      {/* Unsaved Changes Confirmation */}
      <ConfirmDialog
        open={Boolean(unsavedConfirmAction)}
        title={t('characters:detail.unsavedTitle')}
        description={t('characters:detail.unsavedDescription')}
        confirmLabel={t('characters:detail.unsavedConfirm')}
        destructive
        onConfirm={() => {
          const action = unsavedConfirmAction;
          setUnsavedConfirmAction(null);
          action?.();
        }}
        onClose={() => setUnsavedConfirmAction(null)}
      />
    </AppShell>
  );
}
