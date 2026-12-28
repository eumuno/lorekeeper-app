// Author: EuMuno (@eumuno)

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Copy,
  Eye,
  FileDown,
  Folder as FolderIcon,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Star,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CharacterAvatar } from '../components/characters/CharacterAvatar';
import { CharacterImageUploader } from '../components/characters/CharacterImageUploader';
import { CharacterPrintSheet } from '../components/characters/CharacterPrintSheet';
import { SaveActionLabel, SaveStatus, type SaveState } from '../components/common/SaveStatus';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { MarkdownPreview } from '../components/editor/MarkdownPreview';
import { useAuth } from '../contexts/AuthContext';
import { useLibrary } from '../contexts/LibraryContext';
import { useNavigationGuard } from '../contexts/NavigationGuardContext';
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
import {
  EDITORIAL_SECTIONS,
  IDENTITY_GRID_FIELDS,
  clearLocalCharacterDraft,
  createEmptyDraft,
  draftToInput,
  readLocalCharacterDraft,
  recordToDraft,
  saveLocalCharacterDraft,
  serializeDraft,
  type CharacterDraft,
  type LocalCharacterDraft,
  type ShortFieldKey,
} from '../utils/characterDraft';
import {
  preparePrintSheetForPdf,
  printDocumentAsPdf,
} from '../utils/documentExport';
import { NAME_MAX_LENGTH, limitLabelInput } from '../utils/textLimits';
import { mapToErrorCode } from '../utils/errorMapper';
import {
  compareLocalized,
  formatDate,
  formatDateTime,
  formatRelativeTime,
} from '../utils/formatters';

interface SaveOptions {
  manual?: boolean;
  exitEdit?: boolean;
}

interface PrintSnapshot {
  draft: CharacterDraft;
  folderLabel: string | null;
  tagNames: string[];
  avatarPath: string | null;
  localPreviewUrl: string | null;
}

const AUTOSAVE_DEBOUNCE_MS = 1000;
const LOCAL_DRAFT_DEBOUNCE_MS = 400;
const PRINT_CLEANUP_FALLBACK_MS = 30_000;

export function CharacterDetailPage() {
  const { id } = useParams<{ id: string }>();
  const isNewMode = !id || id === 'new';
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation([
    'characters',
    'common',
    'errors',
    'editor',
    'export',
  ]);
  const { user } = useAuth();
  // Depend on the primitive id, never on the whole `user` object
  const userId = user?.id ?? null;
  const { folders, tags, bumpDataVersion } = useLibrary();
  const { registerGuard } = useNavigationGuard();
  const { showToast } = useToast();
  const activeLanguage = getActiveLanguage();

  const routeState = location.state as { startInEditMode?: boolean } | null;
  const routeStateRef = useRef(routeState);
  routeStateRef.current = routeState;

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
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [recoverableDraft, setRecoverableDraft] =
    useState<LocalCharacterDraft | null>(null);
  const [offlineDraftSavedAt, setOfflineDraftSavedAt] = useState<string | null>(
    null
  );
  const [reconnectingOffline, setReconnectingOffline] = useState(false);

  // Pending image for unsaved new character
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [unsavedConfirmAction, setUnsavedConfirmAction] = useState<
    null | (() => void)
  >(null);
  const [printSnapshot, setPrintSnapshot] = useState<PrintSnapshot | null>(null);

  // Refs that always hold the freshest values for async callbacks and timers
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const characterRef = useRef(character);
  characterRef.current = character;
  const editingRef = useRef(editing);
  editingRef.current = editing;
  const pendingFileRef = useRef(pendingFile);
  pendingFileRef.current = pendingFile;
  const isNewModeRef = useRef(isNewMode);
  isNewModeRef.current = isNewMode;
  const offlineDraftSavedAtRef = useRef<string | null>(null);
  offlineDraftSavedAtRef.current = offlineDraftSavedAt;
  const draftQuotaWarnedRef = useRef(false);
  const baselineRef = useRef(baselineSnapshot);
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const tRef = useRef(t);
  tRef.current = t;
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  const loadedKeyRef = useRef<string | null>(null);
  const saveSeqRef = useRef(0);
  const inFlightRef = useRef(false);
  const queuedSaveRef = useRef<SaveOptions | null>(null);
  const autosaveTimerRef = useRef<number | null>(null);
  const localDraftTimerRef = useRef<number | null>(null);

  const applyBaseline = useCallback((snapshot: string) => {
    baselineRef.current = snapshot;
    setBaselineSnapshot(snapshot);
  }, []);

  const clearAutosaveTimer = useCallback(() => {
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
  }, []);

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

  // Watch online/offline status
  useEffect(() => {
    function handleOnline() {
      setIsOnline(true);
    }
    function handleOffline() {
      setIsOnline(false);
    }
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Load the sheet only when the character id or the authenticated user id changes.
  // Switching browser tabs must never reset what the user is typing.
  useEffect(() => {
    if (!userId) return;
    const key = `${userId}:${isNewMode ? 'new' : id}`;
    if (loadedKeyRef.current === key) return;

    clearAutosaveTimer();
    saveSeqRef.current += 1;
    queuedSaveRef.current = null;

    if (isNewMode) {
      loadedKeyRef.current = key;
      const fresh = createEmptyDraft();
      const freshSnapshot = serializeDraft(fresh);
      setCharacter(null);
      setDraft(fresh);
      applyBaseline(freshSnapshot);
      setEditing(true);
      setLoading(false);
      setErrorCode(null);
      setPendingFile(null);
      setSaveState('saved');
      const local = readLocalCharacterDraft(userId, null);
      setRecoverableDraft(
        local && serializeDraft(local.draft) !== freshSnapshot ? local : null
      );
      return;
    }

    let active = true;
    setLoading(true);
    setErrorCode(null);
    setRecoverableDraft(null);
    setOfflineDraftSavedAt(null);
    setReconnectingOffline(false);
    draftQuotaWarnedRef.current = false;

    void getCharacterById(userId, id as string)
      .then((fetched) => {
        if (!active) return;
        loadedKeyRef.current = key;
        const nextDraft = recordToDraft(fetched);
        const nextSnapshot = serializeDraft(nextDraft);
        setCharacter(fetched);
        setDraft(nextDraft);
        applyBaseline(nextSnapshot);
        setEditing(Boolean(routeStateRef.current?.startInEditMode));
        setPendingFile(null);
        setSaveState('saved');

        const local = readLocalCharacterDraft(userId, fetched.id);
        if (local && serializeDraft(local.draft) !== nextSnapshot) {
          setRecoverableDraft(local);
        } else if (local) {
          clearLocalCharacterDraft(userId, fetched.id);
        }
      })
      .catch((error) => {
        if (!active) return;
        const code = mapToErrorCode(error, 'character_load');
        if (code !== 'character_not_found') {
          const local = readLocalCharacterDraft(userId, id as string);
          if (local) {
            const input = draftToInput(local.draft);
            const offlineChar: CharacterWithTags = {
              id: id as string,
              user_id: userId,
              folder_id: input.folder_id ?? null,
              full_name: input.full_name,
              nicknames: input.nicknames ?? null,
              age: input.age ?? null,
              birth_date: input.birth_date ?? null,
              pronouns: input.pronouns ?? null,
              nationality: input.nationality ?? null,
              species: input.species ?? null,
              universe: input.universe ?? null,
              appearance: input.appearance ?? null,
              personality: input.personality ?? null,
              backstory: input.backstory ?? null,
              abilities: input.abilities ?? null,
              relationships: input.relationships ?? null,
              family: input.family ?? null,
              likes: input.likes ?? null,
              dislikes: input.dislikes ?? null,
              fears: input.fears ?? null,
              goals: input.goals ?? null,
              trivia: input.trivia ?? null,
              additional_notes: input.additional_notes ?? null,
              markdown_notes: input.markdown_notes ?? '',
              custom_fields: input.custom_fields ?? {},
              avatar_path: null,
              is_favorite: false,
              deleted_at: null,
              created_at: local.savedAt,
              updated_at: local.savedAt,
              tag_ids: local.draft.tag_ids,
            };
            loadedKeyRef.current = key;
            setCharacter(offlineChar);
            setDraft(local.draft);
            applyBaseline(serializeDraft(local.draft));
            setEditing(true);
            setPendingFile(null);
            setOfflineDraftSavedAt(local.savedAt);
            setSaveState('unsaved');
            return;
          }
        }
        setErrorCode(code);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [userId, id, isNewMode, applyBaseline, clearAutosaveTimer]);

  // Consume the transient "start in edit mode" navigation state once loaded
  useEffect(() => {
    if (!routeState?.startInEditMode || loading) return;
    if (!isNewMode && !character) return;
    navigateRef.current(location.pathname, { replace: true, state: null });
  }, [routeState?.startInEditMode, loading, isNewMode, character, location.pathname]);

  const draftChanged = useMemo(
    () => serializeDraft(draft) !== baselineSnapshot,
    [draft, baselineSnapshot]
  );

  const isDirty =
    Boolean(offlineDraftSavedAt) ||
    (editing && (draftChanged || Boolean(pendingFile)));
  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;

  useEffect(() => {
    if (!isDirty) return;
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // ---------------------------------------------------------------------------
  // Saving: manual (Ctrl+S / button), debounced autosave and race protection
  // ---------------------------------------------------------------------------

  const performSave = useCallback(
    async (options: SaveOptions = {}): Promise<boolean> => {
      if (!userId) return false;

      // Serialize saves: remember the request and run it when the current one ends
      if (inFlightRef.current) {
        const queued = queuedSaveRef.current;
        queuedSaveRef.current = {
          manual: Boolean(queued?.manual || options.manual),
          exitEdit: Boolean(queued?.exitEdit || options.exitEdit),
        };
        return false;
      }

      const creating = isNewModeRef.current;
      const currentCharacter = characterRef.current;
      if (!creating && !currentCharacter) return false;

      clearAutosaveTimer();

      const latest = draftRef.current;
      const snapshot = serializeDraft(latest);
      const key = loadedKeyRef.current;

      if (
        !creating &&
        currentCharacter &&
        !offlineDraftSavedAtRef.current &&
        snapshot === baselineRef.current
      ) {
        setSaveState('saved');
        if (options.exitEdit) {
          const restored = recordToDraft(currentCharacter);
          setDraft(restored);
          applyBaseline(serializeDraft(restored));
          setEditing(false);
        }
        return true;
      }

      inFlightRef.current = true;
      const seq = ++saveSeqRef.current;
      const isStale = () => seq !== saveSeqRef.current;
      setSaveState('saving');

      let success = false;
      try {
        if (creating) {
          let created = await createCharacter(userId, draftToInput(latest));

          const file = pendingFileRef.current;
          if (file) {
            try {
              const uploadedPath = await uploadCharacterAvatar(
                userId,
                created.id,
                file
              );
              try {
                const updatedRow = await updateCharacterAvatarPath(
                  userId,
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
              showToastRef.current(tRef.current(`errors:${code}`), 'error');
            }
          }

          clearLocalCharacterDraft(userId, null);
          bumpDataVersion();
          showToastRef.current(tRef.current('characters:toasts.created'));
          success = true;

          if (loadedKeyRef.current === key) {
            loadedKeyRef.current = `${userId}:${created.id}`;
            setCharacter(created);
            setPendingFile(null);
            setRecoverableDraft(null);

            if (options.exitEdit) {
              const createdDraft = recordToDraft(created);
              setDraft(createdDraft);
              applyBaseline(serializeDraft(createdDraft));
              setEditing(false);
              setSaveState('saved');
            } else {
              // Ctrl+S on a new sheet: keep editing the freshly created character
              applyBaseline(snapshot);
              setEditing(true);
              setSaveState(
                serializeDraft(draftRef.current) === snapshot ? 'saved' : 'unsaved'
              );
            }

            navigateRef.current(`/characters/${created.id}`, {
              replace: true,
              state: options.exitEdit ? null : { startInEditMode: true },
            });
          }
        } else if (currentCharacter) {
          const updated = await updateCharacter(
            userId,
            currentCharacter.id,
            draftToInput(latest)
          );
          success = true;

          if (!isStale()) {
            setCharacter((prev) =>
              prev ? { ...updated, avatar_path: prev.avatar_path } : updated
            );
            const latestSnapshot = serializeDraft(draftRef.current);
            const stillMatches = latestSnapshot === snapshot;
            applyBaseline(snapshot);
            bumpDataVersion();

            if (stillMatches) {
              setOfflineDraftSavedAt(null);
              clearLocalCharacterDraft(userId, updated.id);
            } else {
              setOfflineDraftSavedAt(null);
            }

            if (options.exitEdit && stillMatches) {
              const restored = recordToDraft(updated);
              setDraft(restored);
              applyBaseline(serializeDraft(restored));
              setEditing(false);
              setSaveState('saved');
            } else {
              setSaveState(stillMatches ? 'saved' : 'unsaved');
              if (options.exitEdit) {
                // The user typed more while saving; save again before leaving edit mode
                queuedSaveRef.current = {
                  manual: Boolean(options.manual),
                  exitEdit: true,
                };
              }
            }

            if (options.manual && !options.exitEdit) {
              showToastRef.current(tRef.current('characters:toasts.saved'));
            } else if (options.manual && options.exitEdit && stillMatches) {
              showToastRef.current(tRef.current('characters:toasts.saved'));
            }
          }
        }
      } catch (error) {
        if (!isStale() || creating) {
          setSaveState('error');
        }
        if (options.manual || options.exitEdit || creating) {
          const code = mapToErrorCode(error, 'character_save');
          showToastRef.current(tRef.current(`errors:${code}`), 'error');
        }
      } finally {
        inFlightRef.current = false;
        const queued = queuedSaveRef.current;
        if (queued) {
          queuedSaveRef.current = null;
          void performSave(queued);
        }
      }

      return success;
    },
    [userId, bumpDataVersion, applyBaseline, clearAutosaveTimer]
  );

  const performSaveRef = useRef(performSave);
  performSaveRef.current = performSave;

  // Save status + debounced autosave (~1s after typing stops) for existing sheets.
  // New sheets only keep a local draft until they are explicitly saved.
  useEffect(() => {
    if (loading || !editing) return;

    if (!draftChanged) {
      setSaveState((prev) => (prev === 'unsaved' ? 'saved' : prev));
      return;
    }

    setSaveState((prev) => (prev === 'saving' ? prev : 'unsaved'));

    if (isNewMode || !character || !isOnline) return;

    clearAutosaveTimer();
    autosaveTimerRef.current = window.setTimeout(() => {
      autosaveTimerRef.current = null;
      void performSaveRef.current({ manual: false });
    }, AUTOSAVE_DEBOUNCE_MS);

    return clearAutosaveTimer;
    // Intentionally excludes saveState so status transitions never re-trigger the debounce
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, baselineSnapshot, editing, loading, isOnline, isNewMode, character?.id]);

  // Local draft safety net (connection drops, accidental close), also for new sheets
  const flushLocalDraft = useCallback(() => {
    if (!userId || !editingRef.current) return;
    const characterId = isNewModeRef.current
      ? null
      : (characterRef.current?.id ?? null);
    if (!isNewModeRef.current && !characterId) return;

    const isUnchanged =
      !offlineDraftSavedAtRef.current &&
      serializeDraft(draftRef.current) === baselineRef.current;
    if (isUnchanged) {
      clearLocalCharacterDraft(userId, characterId);
      return;
    }

    const saved = saveLocalCharacterDraft(userId, characterId, draftRef.current);
    if (saved) {
      draftQuotaWarnedRef.current = false;
    } else if (!draftQuotaWarnedRef.current) {
      draftQuotaWarnedRef.current = true;
      showToastRef.current(
        tRef.current('characters:draft.quotaWarning'),
        'error'
      );
    }
  }, [userId]);

  useEffect(() => {
    if (!userId || !editing || loading) return;
    if (!draftChanged && !offlineDraftSavedAt) {
      const characterId = isNewMode ? null : (character?.id ?? null);
      if (isNewMode || characterId) {
        clearLocalCharacterDraft(userId, characterId);
      }
      return;
    }
    if (localDraftTimerRef.current !== null) {
      window.clearTimeout(localDraftTimerRef.current);
    }
    localDraftTimerRef.current = window.setTimeout(() => {
      localDraftTimerRef.current = null;
      flushLocalDraft();
    }, LOCAL_DRAFT_DEBOUNCE_MS);
    return () => {
      if (localDraftTimerRef.current !== null) {
        window.clearTimeout(localDraftTimerRef.current);
        localDraftTimerRef.current = null;
      }
    };
  }, [
    draft,
    userId,
    editing,
    loading,
    draftChanged,
    offlineDraftSavedAt,
    isNewMode,
    character?.id,
    flushLocalDraft,
  ]);

  // Flush pending work when the tab is hidden/closed or the page unmounts
  const flushLocalDraftRef = useRef(flushLocalDraft);
  flushLocalDraftRef.current = flushLocalDraft;

  useEffect(() => {
    function handleHidden() {
      if (document.visibilityState !== 'hidden') return;
      flushLocalDraftRef.current();
      if (
        editingRef.current &&
        !isNewModeRef.current &&
        serializeDraft(draftRef.current) !== baselineRef.current
      ) {
        void performSaveRef.current({ manual: false });
      }
    }
    function handlePageHide() {
      flushLocalDraftRef.current();
    }
    document.addEventListener('visibilitychange', handleHidden);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleHidden);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, []);

  useEffect(() => {
    return () => {
      flushLocalDraftRef.current();
      if (
        editingRef.current &&
        !isNewModeRef.current &&
        characterRef.current &&
        serializeDraft(draftRef.current) !== baselineRef.current
      ) {
        void performSaveRef.current({ manual: false });
      }
    };
  }, []);

  // Global Ctrl+S / Cmd+S (creating and editing)
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (editingRef.current) {
          void performSaveRef.current({ manual: true });
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // ---------------------------------------------------------------------------
  // Derived data
  // ---------------------------------------------------------------------------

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

  const getFolderLabel = useCallback(
    (folderId: string | null): string | null => {
      if (!folderId) return null;
      const segments: string[] = [];
      const visited = new Set<string>();
      let currentId: string | null = folderId;
      while (currentId && !visited.has(currentId)) {
        visited.add(currentId);
        const folder = folderMap.get(currentId);
        if (!folder) break;
        segments.unshift(folder.name);
        currentId = folder.parent_id;
      }
      return segments.length > 0 ? segments.join(' / ') : null;
    },
    [folderMap]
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

  function discardLocalDraft() {
    if (!userId) return;
    clearLocalCharacterDraft(
      userId,
      isNewModeRef.current ? null : (characterRef.current?.id ?? null)
    );
  }

  const requestLeaveOrAction = useCallback(
    async (action: () => void) => {
      if (!isDirtyRef.current) {
        action();
        return;
      }
      // Existing sheets are autosaved: flush the pending changes before leaving
      if (
        !isNewModeRef.current &&
        !offlineDraftSavedAtRef.current &&
        serializeDraft(draftRef.current) !== baselineRef.current &&
        isOnline
      ) {
        const saved = await performSaveRef.current();
        if (saved) {
          action();
          return;
        }
      }
      setUnsavedConfirmAction(() => action);
    },
    [isOnline]
  );

  // Protect internal navigation (Sidebar/Topbar links) when sheet has unsaved edits
  useEffect(() => {
    return registerGuard({
      isDirty: () => isDirtyRef.current,
      onAttemptLeave: (proceed) => {
        void requestLeaveOrAction(proceed);
      },
    });
  }, [registerGuard, requestLeaveOrAction]);

  async function handleReconnectOfflineDraft() {
    if (!userId || !character || reconnectingOffline) return;
    setReconnectingOffline(true);
    try {
      const ok = await performSave({ manual: true, exitEdit: false });
      if (ok) {
        try {
          const refreshed = await getCharacterById(userId, character.id);
          setCharacter(refreshed);
        } catch {
          // Primary save already succeeded
        }
        setOfflineDraftSavedAt(null);
        showToast(t('characters:draft.reconnectedToast'));
      }
    } finally {
      setReconnectingOffline(false);
    }
  }

  function handleSave(event?: FormEvent) {
    if (event) event.preventDefault();
    void performSave({ manual: true, exitEdit: true });
  }

  function handleRestoreLocalDraft() {
    if (!recoverableDraft) return;
    setDraft(recoverableDraft.draft);
    setEditing(true);
    setRecoverableDraft(null);
    setSaveState('unsaved');
    showToast(t('characters:draft.restoredToast'));
  }

  function handleDiscardRecoverableDraft() {
    discardLocalDraft();
    setRecoverableDraft(null);
    showToast(t('characters:draft.discardedToast'));
  }

  // PDF export: uses the freshest data, including edits that are not saved yet
  function handleExportPdf() {
    const source = editing
      ? draftRef.current
      : character
        ? recordToDraft(character)
        : null;
    if (!source) return;

    setPrintSnapshot({
      draft: source,
      folderLabel: getFolderLabel(source.folder_id),
      tagNames: source.tag_ids
        .map((tagId) => tagMap.get(tagId)?.name)
        .filter((name): name is string => Boolean(name)),
      avatarPath: character?.avatar_path ?? null,
      localPreviewUrl: editing ? pendingPreviewUrl : null,
    });
  }

  useEffect(() => {
    if (!printSnapshot) return;
    let cancelled = false;
    let fallbackTimer: number | null = null;

    function cleanup() {
      window.removeEventListener('afterprint', cleanup);
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
      setPrintSnapshot(null);
    }

    void (async () => {
      await preparePrintSheetForPdf({
        selector: '.lk-print-sheet',
        expectSelector:
          printSnapshot.avatarPath || printSnapshot.localPreviewUrl
            ? '.lk-char-print-image'
            : undefined,
      });
      if (cancelled) return;
      window.addEventListener('afterprint', cleanup);
      fallbackTimer = window.setTimeout(cleanup, PRINT_CLEANUP_FALLBACK_MS);
      try {
        printDocumentAsPdf(
          printSnapshot.draft.full_name.trim() ||
            tRef.current('characters:unnamed'),
          tRef.current('characters:pdf.defaultFilename')
        );
      } catch {
        showToastRef.current(tRef.current('export:pdf.exportFailed'), 'error');
        cleanup();
      }
    })();

    return () => {
      cancelled = true;
      window.removeEventListener('afterprint', cleanup);
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
    };
  }, [printSnapshot]);

  async function handleToggleFavorite() {
    if (!userId || !character) return;
    const nextValue = !character.is_favorite;
    setCharacter({ ...character, is_favorite: nextValue });
    try {
      await toggleCharacterFavorite(userId, character.id, nextValue);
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
    if (!userId || !character) return;
    try {
      const created = await duplicateCharacter(
        userId,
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
    if (!userId || !character) return;
    setDeletingBusy(true);
    try {
      const name = character.full_name.trim() || t('characters:unnamed');
      await deleteCharacter(userId, character);
      clearLocalCharacterDraft(userId, character.id);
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

  const saving = saveState === 'saving';

  const exportPdfButton = (
    <button
      type="button"
      onClick={handleExportPdf}
      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-muted"
    >
      <FileDown className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
      <span className="hidden sm:inline">{t('export:pdf.exportButton')}</span>
      <span className="sr-only sm:hidden">{t('export:pdf.exportButton')}</span>
    </button>
  );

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

  const sectionLinks = [
    ...(editing && user ? [{ id: 'portrait', label: t('characters:sections.portrait') }] : []),
    ...(editing || filledIdentityFields.length > 0
      ? [{ id: 'identity', label: t('characters:sections.identity') }]
      : []),
    ...(editing ? [{ id: 'organization', label: t('characters:sections.organization') }] : []),
    ...(editing ? EDITORIAL_SECTIONS : filledEditorialSections).map((section) => ({
      id: section.id,
      label: t(section.titleKey as 'characters:sections.appearancePersonality'),
    })),
    ...(editing || customFieldEntries.length > 0
      ? [{ id: 'customFields', label: t('characters:sections.customFields') }]
      : []),
    ...(editing || character?.markdown_notes?.trim()
      ? [{ id: 'markdownNotes', label: t('characters:sections.markdownNotes') }]
      : []),
  ];

  if (loading) {
    return (
      <>
        <div className="flex min-h-[50vh] items-center justify-center">
          <div className="flex items-center gap-2.5 text-sm text-ink-muted">
            <Loader2 className="h-5 w-5 animate-spin text-accent" aria-hidden="true" />
            <span>{t('common:loading')}</span>
          </div>
        </div>
      </>
    );
  }

  if (errorCode) {
    return (
      <>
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
      </>
    );
  }

  return (
    <>
      <div className="lk-no-print mx-auto max-w-4xl space-y-6 pb-10">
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
                {exportPdfButton}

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
                <SaveStatus
                  state={saveState}
                  isOnline={isOnline}
                  onRetry={() => void performSave({ manual: true })}
                  hint={isNewMode ? t('characters:draft.localHint') : undefined}
                />

                {exportPdfButton}

                {isNewMode && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      requestLeaveOrAction(() => navigate('/characters'))
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-muted disabled:opacity-60"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('characters:actions.cancel')}</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={saving}
                  title={t('characters:actions.saveShortcut')}
                  onClick={() => handleSave()}
                  className="inline-flex min-w-25 items-center justify-center gap-1.5 rounded-lg bg-accent px-4 py-1.5 text-xs font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <SaveActionLabel
                    saving={saving}
                    savingLabel={t('characters:actions.saving')}
                    idleLabel={t('characters:actions.save')}
                  />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Offline Local Draft Mode Banner */}
        {offlineDraftSavedAt && (
          <div
            role="status"
            className="flex flex-col gap-3 rounded-2xl border border-warning/40 bg-warning-soft px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 items-start gap-2.5">
              <WifiOff
                className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                aria-hidden="true"
              />
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-medium text-ink">
                  {t('characters:draft.offlineModeTitle')}
                </p>
                <p className="text-xs text-ink-muted">
                  {t('characters:draft.offlineModeDescription', {
                    time: formatDateTime(offlineDraftSavedAt, activeLanguage),
                  })}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={reconnectingOffline}
              onClick={() => void handleReconnectOfflineDraft()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${reconnectingOffline ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>
                {reconnectingOffline
                  ? t('characters:draft.reconnectingButton')
                  : t('characters:draft.reconnectButton')}
              </span>
            </button>
          </div>
        )}

        {/* Recoverable local draft banner */}
        {recoverableDraft && (
          <div
            role="status"
            className="flex flex-col gap-3 rounded-2xl border border-warning/35 bg-warning-soft px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-medium text-ink">
                {t('characters:draft.bannerTitle')}
              </p>
              <p className="text-xs text-ink-muted">
                {t('characters:draft.bannerDescription', {
                  time: formatDateTime(recoverableDraft.savedAt, activeLanguage),
                })}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDiscardRecoverableDraft}
                className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-muted"
              >
                {t('characters:draft.discardButton')}
              </button>
              <button
                type="button"
                onClick={handleRestoreLocalDraft}
                className="rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover"
              >
                {t('characters:draft.restoreButton')}
              </button>
            </div>
          </div>
        )}

        {sectionLinks.length > 0 && (
          <nav
            aria-label={t('characters:detail.jumpToSection')}
            className="sticky top-14 z-20 rounded-xl border border-border bg-surface sm:top-16"
          >
            <div className="lk-scroll flex items-center gap-1.5 overflow-x-auto px-2 py-1.5">
              {sectionLinks.map(({ id, label }) => (
                <a
                  key={id}
                  href={`#character-section-${id}`}
                  className="inline-flex min-h-9 shrink-0 items-center rounded-md px-2.5 text-xs font-medium whitespace-nowrap text-ink-muted hover:bg-surface-muted hover:text-ink focus-visible:outline-offset-[-2px]"
                >
                  {label}
                </a>
              ))}
            </div>
          </nav>
        )}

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
              <section id="character-section-identity" tabIndex={-1} className="scroll-mt-32 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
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
                id={'character-section-' + section.id}
                tabIndex={-1}
                className="scroll-mt-32 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6"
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
              <section id="character-section-customFields" tabIndex={-1} className="scroll-mt-32 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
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
              <section id="character-section-markdownNotes" tabIndex={-1} className="scroll-mt-32 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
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
              <section id="character-section-portrait" tabIndex={-1} className="scroll-mt-32 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
                <CharacterImageUploader
                  userId={user.id}
                  characterId={character?.id ?? null}
                  characterName={draft.full_name}
                  avatarPath={character?.avatar_path ?? null}
                  pendingPreviewUrl={pendingPreviewUrl}
                  onAvatarPathChange={(nextPath) => {
                    if (character) {
                      setCharacter((prev) =>
                        prev ? { ...prev, avatar_path: nextPath } : prev
                      );
                      bumpDataVersion();
                    }
                  }}
                  onPendingFileSelect={(file) => setPendingFile(file)}
                  disabled={saving && isNewMode}
                />
              </section>
            )}

            {/* Identity & Basics */}
            <section id="character-section-identity" tabIndex={-1} className="scroll-mt-32 space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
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
                      maxLength={NAME_MAX_LENGTH}
                      value={draft[fieldKey]}
                      onChange={(event) => updateField(
                        fieldKey,
                        limitLabelInput(event.target.value, draft[fieldKey], NAME_MAX_LENGTH)
                      )}
                      placeholder={t(`characters:placeholders.${fieldKey}`)}
                      className="w-full rounded-lg border border-border bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </section>

            {/* Organization: Folder + Tags */}
            <section id="character-section-organization" tabIndex={-1} className="scroll-mt-32 space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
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
                    onChange={(event) => {
                      const nextFolderId = event.target.value || null;
                      if (nextFolderId === draft.folder_id) return;
                      updateField('folder_id', nextFolderId);
                      if (!isNewMode) {
                        const destinationName = nextFolderId
                          ? folderMap.get(nextFolderId)?.name
                          : null;
                        showToast(
                          destinationName
                            ? t('characters:toasts.movedToFolder', {
                                destination: destinationName,
                              })
                            : t('characters:toasts.movedToRoot')
                        );
                      }
                    }}
                    className="w-full rounded-lg border border-border bg-paper px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                  >
                    <option value="">{t('characters:fields.noFolder')}</option>
                    {folderOptions.map((folder) => (
                      <option key={folder.id} value={folder.id}>
                        {'· '.repeat(Math.min(folder.depth, 4))}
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
                id={'character-section-' + section.id}
                tabIndex={-1}
                className="scroll-mt-32 space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6"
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
                        className="lk-scroll lk-long-textarea w-full rounded-lg border border-border bg-paper px-3 py-2 text-sm leading-relaxed text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </section>
            ))}

            {/* Custom Fields */}
            <section id="character-section-customFields" tabIndex={-1} className="scroll-mt-32 space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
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
                        maxLength={NAME_MAX_LENGTH}
                        value={row.key}
                        onChange={(event) =>
                          updateCustomFieldRow(
                            row.id,
                            'key',
                            limitLabelInput(event.target.value, row.key, NAME_MAX_LENGTH)
                          )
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
            <section id="character-section-markdownNotes" tabIndex={-1} className="scroll-mt-32 space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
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
                  className="lk-scroll lk-long-textarea lk-long-textarea--notes w-full rounded-xl border border-border bg-paper px-3.5 py-3 font-mono text-sm leading-relaxed text-ink placeholder:font-sans placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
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
              {isNewMode && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    requestLeaveOrAction(() => navigate('/characters'))
                  }
                  className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface-muted disabled:opacity-60"
                >
                  {t('characters:actions.cancel')}
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                title={t('characters:actions.saveShortcut')}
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

      {/* Dedicated editorial print sheet (latest data, including unsaved edits) */}
      {printSnapshot && (
        <CharacterPrintSheet
          draft={printSnapshot.draft}
          folderLabel={printSnapshot.folderLabel}
          tagNames={printSnapshot.tagNames}
          avatarPath={printSnapshot.avatarPath}
          localPreviewUrl={printSnapshot.localPreviewUrl}
          language={activeLanguage}
        />
      )}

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
          discardLocalDraft();
          action?.();
        }}
        onClose={() => setUnsavedConfirmAction(null)}
      />
    </>
  );
}
