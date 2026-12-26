// Author: EuMuno (@eumuno)

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Code2,
  Columns2,
  Copy,
  Download,
  Eye,
  FileDown,
  FileUp,
  Folder as FolderIcon,
  History,
  Loader2,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Star,
  Tag as TagIcon,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { EditorToolbar } from '../components/editor/EditorToolbar';
import {
  ImportMarkdownModal,
  type ImportDestination,
} from '../components/editor/ImportMarkdownModal';
import {
  MarkdownCodeEditor,
  type MarkdownCodeEditorHandle,
  type MarkdownFormatAction,
} from '../components/editor/MarkdownCodeEditor';
import { MarkdownPreview } from '../components/editor/MarkdownPreview';
import { VersionHistoryModal } from '../components/editor/VersionHistoryModal';
import { AppShell } from '../components/layout/AppShell';
import { DocumentTagsModal } from '../components/library/DocumentActionModals';
import { useAuth } from '../contexts/AuthContext';
import { useLibrary } from '../contexts/LibraryContext';
import { useToast } from '../contexts/ToastContext';
import { getActiveLanguage } from '../i18n';
import {
  createDocument,
  duplicateDocument,
  getDocumentById,
  permanentlyDeleteDocument,
  restoreDocument,
  softDeleteDocument,
  touchDocumentOpened,
  updateDocument,
} from '../services/documentService';
import { saveDocumentVersionSnapshot } from '../services/documentVersionService';
import { buildFolderTree, flattenFolderTree } from '../services/folderService';
import { setDocumentTags } from '../services/tagService';
import {
  TAG_COLOR_SWATCHES,
  type DocumentVersion,
  type DocumentWithTags,
} from '../types/library';
import {
  exportDocumentAsMarkdown,
  printDocumentAsPdf,
} from '../utils/documentExport';
import { mapToErrorCode } from '../utils/errorMapper';
import {
  countWords,
  formatDateTime,
  formatNumber,
  formatRelativeTime,
} from '../utils/formatters';
import {
  clearLocalDraft,
  readLocalDraft,
  saveLocalDraft,
  type LocalDocumentDraft,
} from '../utils/localDraft';
import {
  renderSafeMarkdown,
  toggleMarkdownTaskAtLine,
} from '../utils/markdownRenderer';

type SaveState = 'saved' | 'unsaved' | 'saving' | 'error';
type EditorViewMode = 'RAW' | 'PREVIEW' | 'SPLIT';

interface EditorNavigationState {
  startInEditMode?: boolean;
}

const AUTOSAVE_DEBOUNCE_MS = 1000;
const AUTO_SNAPSHOT_INTERVAL_MS = 5 * 60 * 1000;

export function DocumentEditorPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const { t } = useTranslation(['editor', 'export', 'documents', 'common', 'errors']);
  const { user } = useAuth();
  const { folders, tags, bumpDataVersion } = useLibrary();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const activeLanguage = getActiveLanguage();

  const shouldStartInEditMode = Boolean(
    (location.state as EditorNavigationState | null)?.startInEditMode
  );

  const [doc, setDoc] = useState<DocumentWithTags | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [folderId, setFolderId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  // Responsive mode state (mobile uses RAW / PREVIEW; desktop supports SPLIT)
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window === 'undefined'
      ? true
      : window.matchMedia('(min-width: 1024px)').matches
  );
  const [preferredMode, setPreferredMode] = useState<EditorViewMode>(() =>
    shouldStartInEditMode ? 'SPLIT' : 'PREVIEW'
  );

  // Recovery draft & modals
  const [recoverableDraft, setRecoverableDraft] =
    useState<LocalDocumentDraft | null>(null);
  const [tagsModalOpen, setTagsModalOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [leaveTargetUrl, setLeaveTargetUrl] = useState<string | null>(null);

  const editorRef = useRef<MarkdownCodeEditorHandle | null>(null);
  const saveSeqRef = useRef(0);
  const autosaveTimerRef = useRef<number | null>(null);
  const lastSnapshotAtRef = useRef<number>(0);

  const latestValuesRef = useRef({ title, content, folderId });
  useEffect(() => {
    latestValuesRef.current = { title, content, folderId };
  }, [title, content, folderId]);

  const docRef = useRef(doc);
  useEffect(() => {
    docRef.current = doc;
  }, [doc]);

  const tRef = useRef(t);
  const showToastRef = useRef(showToast);
  useEffect(() => {
    tRef.current = t;
    showToastRef.current = showToast;
  }, [t, showToast]);

  // Watch desktop breakpoint cleanly
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const handleChange = (event: MediaQueryListEvent) => {
      setIsDesktop(event.matches);
    };
    setIsDesktop(mq.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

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

  // Reset initial mode whenever navigating to a different document
  const initialModeConsumedForIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!id) return;
    if (initialModeConsumedForIdRef.current === id) return;
    initialModeConsumedForIdRef.current = id;

    if (shouldStartInEditMode) {
      setPreferredMode('SPLIT');
      // Clear transient navigation state so reloading opens this existing doc in PREVIEW
      navigate(location.pathname, { replace: true, state: null });
    } else {
      setPreferredMode('PREVIEW');
    }
  }, [id, shouldStartInEditMode, location.pathname, navigate]);

  const effectiveMode: EditorViewMode =
    !isDesktop && preferredMode === 'SPLIT' ? 'RAW' : preferredMode;

  // Ensure CodeMirror remeasures scroll geometry after becoming visible from PREVIEW,
  // and close the search panel whenever switching to PREVIEW
  useEffect(() => {
    if (effectiveMode === 'PREVIEW') {
      editorRef.current?.closeSearch();
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      editorRef.current?.requestMeasure();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [effectiveMode]);

  // Automatically close CodeMirror search panel whenever any modal/dialog opens
  const hasOpenModal =
    tagsModalOpen ||
    historyModalOpen ||
    importModalOpen ||
    deleteDialogOpen ||
    Boolean(leaveTargetUrl);

  useEffect(() => {
    if (hasOpenModal) {
      editorRef.current?.closeSearch();
    }
  }, [hasOpenModal]);

  function handleSelectMode(nextMode: EditorViewMode) {
    setPreferredMode(nextMode);
  }

  const flatFolders = useMemo(
    () => flattenFolderTree(buildFolderTree(folders, activeLanguage)),
    [folders, activeLanguage]
  );

  const tagMap = useMemo(
    () => new Map(tags.map((tag) => [tag.id, tag])),
    [tags]
  );

  const userId = user?.id ?? null;

  // Load document only when document id or authenticated userId changes
  useEffect(() => {
    if (!userId || !id) return;
    let active = true;
    editorRef.current?.closeSearch();
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    saveSeqRef.current += 1;
    setLoading(true);
    setNotFound(false);
    setRecoverableDraft(null);

    void getDocumentById(userId, id)
      .then((loaded) => {
        if (!active) return;
        setDoc(loaded);
        setTitle(loaded.title);
        setContent(loaded.content);
        setFolderId(loaded.folder_id);
        setSaveState('saved');
        lastSnapshotAtRef.current = Date.now();

        if (!loaded.deleted_at) {
          void touchDocumentOpened(userId, loaded.id);

          // Check for a newer or unsynced local draft
          const draft = readLocalDraft(userId, loaded.id);
          if (
            draft &&
            (draft.title !== loaded.title ||
              draft.content !== loaded.content ||
              draft.folderId !== loaded.folder_id)
          ) {
            setRecoverableDraft(draft);
          } else if (draft) {
            clearLocalDraft(userId, loaded.id);
          }
        }
      })
      .catch((error) => {
        if (!active) return;
        const code = mapToErrorCode(error, 'document_load');
        if (code === 'document_not_found') {
          setNotFound(true);
        } else {
          showToastRef.current(tRef.current(`errors:${code}`), 'error');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [userId, id]);

  const isDirty = useMemo(() => {
    if (!doc) return false;
    return (
      title !== doc.title ||
      content !== doc.content ||
      folderId !== doc.folder_id
    );
  }, [doc, title, content, folderId]);

  const isTrashed = Boolean(doc?.deleted_at);

  // Persist temporary local draft whenever there are unsaved changes
  useEffect(() => {
    if (!userId || !doc || isTrashed) return;
    if (isDirty) {
      saveLocalDraft(userId, {
        documentId: doc.id,
        title,
        content,
        folderId,
      });
    }
  }, [userId, doc, isTrashed, isDirty, title, content, folderId]);

  // Core save function with race-condition protection (monotonic saveSeqRef)
  const performSave = useCallback(
    async (options: { manual?: boolean; forceSnapshot?: boolean } = {}) => {
      const currentDoc = docRef.current;
      if (!userId || !currentDoc || currentDoc.deleted_at) return;

      const payload = {
        title: latestValuesRef.current.title,
        content: latestValuesRef.current.content,
        folder_id: latestValuesRef.current.folderId,
      };

      const hasChanges =
        payload.title !== currentDoc.title ||
        payload.content !== currentDoc.content ||
        payload.folder_id !== currentDoc.folder_id;

      if (!hasChanges && !options.forceSnapshot) {
        setSaveState('saved');
        return;
      }

      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }

      const seq = ++saveSeqRef.current;
      setSaveState('saving');

      try {
        const updated = await updateDocument(userId, currentDoc.id, payload);

        // Always update stored server baseline if this response is still the latest
        if (seq !== saveSeqRef.current) {
          return;
        }

        setDoc((prev) => (prev ? { ...prev, ...updated } : null));

        // Only mark fully saved if user has not typed newer edits while in flight
        const latest = latestValuesRef.current;
        const stillMatches =
          latest.title === payload.title &&
          latest.content === payload.content &&
          latest.folderId === payload.folder_id;

        if (stillMatches) {
          setSaveState('saved');
          clearLocalDraft(userId, currentDoc.id);
        } else {
          setSaveState('unsaved');
        }

        bumpDataVersion();

        // Create version snapshot on manual save or periodically during autosave
        const now = Date.now();
        const shouldSnapshot =
          Boolean(options.manual) ||
          Boolean(options.forceSnapshot) ||
          now - lastSnapshotAtRef.current >= AUTO_SNAPSHOT_INTERVAL_MS;

        if (shouldSnapshot) {
          lastSnapshotAtRef.current = now;
          void saveDocumentVersionSnapshot(
            userId,
            currentDoc.id,
            payload.title,
            payload.content
          ).catch(() => {
            // Snapshot failures should never interrupt primary document saving
          });
        }

        if (options.manual) {
          showToastRef.current(tRef.current('documents:toasts.saved'));
        }
      } catch (error) {
        if (seq !== saveSeqRef.current) {
          return;
        }
        setSaveState('error');
        if (options.manual) {
          showToastRef.current(
            tRef.current(`errors:${mapToErrorCode(error, 'document_save')}`),
            'error'
          );
        }
      }
    },
    [userId, bumpDataVersion]
  );

  // Debounced autosave (~1s after typing stops)
  useEffect(() => {
    if (!doc || isTrashed || loading) return;

    if (!isDirty) {
      if (saveState === 'unsaved') {
        setSaveState('saved');
      }
      return;
    }

    if (saveState !== 'saving') {
      setSaveState('unsaved');
    }

    if (!isOnline) {
      return;
    }

    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
    }

    autosaveTimerRef.current = window.setTimeout(() => {
      autosaveTimerRef.current = null;
      void performSave({ manual: false });
    }, AUTOSAVE_DEBOUNCE_MS);

    return () => {
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
    };
    // Intentionally excludes saveState so saving transitions don't re-trigger debounce
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, content, folderId, isDirty, isTrashed, loading, isOnline, performSave]);

  // Warn browser before closing tab with unsaved changes
  useEffect(() => {
    if (!isDirty) return;
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // Global keyboard shortcut Ctrl+S / Cmd+S (works even outside CodeMirror focus)
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (docRef.current && !docRef.current.deleted_at) {
          void performSave({ manual: true });
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [performSave]);

  const handleToolbarAction = useCallback((action: MarkdownFormatAction) => {
    editorRef.current?.applyFormat(action);
  }, []);

  const handleManualSave = useCallback(() => {
    void performSave({ manual: true });
  }, [performSave]);

  const handleToggleTask = useCallback(
    (lineIndex: number, nextChecked: boolean) => {
      if (isTrashed) return;
      setContent((prev) => toggleMarkdownTaskAtLine(prev, lineIndex, nextChecked));
    },
    [isTrashed]
  );

  function handleRestoreLocalDraft() {
    if (!recoverableDraft) return;
    setTitle(recoverableDraft.title);
    setContent(recoverableDraft.content);
    setFolderId(recoverableDraft.folderId);
    setRecoverableDraft(null);
    setSaveState('unsaved');
    showToast(t('editor:draft.restoredToast'));
  }

  function handleDiscardLocalDraft() {
    if (!userId || !doc) return;
    clearLocalDraft(userId, doc.id);
    setRecoverableDraft(null);
    showToast(t('editor:draft.discardedToast'));
  }

  async function handleRestoreVersion(version: DocumentVersion) {
    if (!userId || !doc || isTrashed) return;
    // Save safety snapshot of current state before restoring
    await saveDocumentVersionSnapshot(userId, doc.id, title, content).catch(
      () => undefined
    );
    setTitle(version.title);
    setContent(version.content);
    latestValuesRef.current = {
      title: version.title,
      content: version.content,
      folderId,
    };
    await performSave({ manual: false, forceSnapshot: true });
    showToast(t('editor:versions.restoredToast'));
  }

  async function handleImportMarkdown(payload: {
    destination: ImportDestination;
    title: string;
    content: string;
  }) {
    if (!userId || !doc) return;
    if (payload.destination === 'new') {
      try {
        const created = await createDocument(userId, {
          title: payload.title,
          content: payload.content,
          folderId,
        });
        bumpDataVersion();
        showToast(t('export:import.createdToast'));
        navigate(`/documents/${created.id}`, {
          state: { startInEditMode: true },
        });
      } catch (error) {
        showToast(
          t(`errors:${mapToErrorCode(error, 'document_save')}`),
          'error'
        );
      }
      return;
    }

    // Replace current document (save safety snapshot first)
    await saveDocumentVersionSnapshot(userId, doc.id, title, content).catch(
      () => undefined
    );
    setTitle(payload.title);
    setContent(payload.content);
    latestValuesRef.current = {
      title: payload.title,
      content: payload.content,
      folderId,
    };
    await performSave({ manual: false, forceSnapshot: true });
    setPreferredMode('SPLIT');
    showToast(t('export:import.replacedToast'));
  }

  function handleExportMarkdown() {
    try {
      exportDocumentAsMarkdown(
        title,
        content,
        t('export:markdown.defaultFilename')
      );
      showToast(t('export:markdown.exportedToast'));
    } catch {
      showToast(t('export:markdown.exportFailed'), 'error');
    }
  }

  function handleExportPdf() {
    try {
      printDocumentAsPdf(title, t('export:markdown.defaultFilename'));
    } catch {
      showToast(t('export:pdf.exportFailed'), 'error');
    }
  }

  async function handleToggleFavorite() {
    if (!user || !doc) return;
    const nextVal = !doc.is_favorite;
    setDoc((prev) => (prev ? { ...prev, is_favorite: nextVal } : null));
    try {
      await updateDocument(user.id, doc.id, { is_favorite: nextVal });
      bumpDataVersion();
      showToast(
        nextVal
          ? t('documents:toasts.favorited')
          : t('documents:toasts.unfavorited')
      );
    } catch (error) {
      setDoc((prev) => (prev ? { ...prev, is_favorite: !nextVal } : null));
      showToast(t(`errors:${mapToErrorCode(error, 'document_save')}`), 'error');
    }
  }

  async function handleDuplicate() {
    if (!user || !doc) return;
    try {
      const baseTitle = title.trim() || t('documents:untitled');
      const created = await duplicateDocument(
        user.id,
        { ...doc, title, content, folder_id: folderId },
        baseTitle,
        {
          firstCopy: (base) => t('documents:copyTitle', { title: base }),
          numberedCopy: (base, count) =>
            t('documents:copyTitleNumbered', { title: base, count }),
        }
      );
      bumpDataVersion();
      showToast(t('documents:toasts.duplicated'));
      navigate(`/documents/${created.id}`);
    } catch (error) {
      showToast(t(`errors:${mapToErrorCode(error, 'document_save')}`), 'error');
    }
  }

  async function handleSaveTags(documentId: string, nextTagIds: string[]) {
    if (!user) return;
    const saved = await setDocumentTags(user.id, documentId, nextTagIds);
    setDoc((prev) => (prev ? { ...prev, tag_ids: saved } : null));
    bumpDataVersion();
    showToast(t('documents:tags.documentTagsUpdatedToast'));
  }

  async function handleSoftDelete() {
    if (!user || !doc) return;
    try {
      const updated = await softDeleteDocument(user.id, doc.id);
      clearLocalDraft(user.id, doc.id);
      setDoc((prev) =>
        prev ? { ...prev, deleted_at: updated.deleted_at } : null
      );
      bumpDataVersion();
      showToast(t('documents:toasts.trashed'));
    } catch (error) {
      showToast(
        t(`errors:${mapToErrorCode(error, 'document_delete')}`),
        'error'
      );
    }
  }

  async function handleRestore() {
    if (!user || !doc) return;
    try {
      const restored = await restoreDocument(user.id, doc.id);
      setDoc((prev) =>
        prev
          ? { ...prev, deleted_at: null, folder_id: restored.folder_id }
          : null
      );
      setFolderId(restored.folder_id);
      bumpDataVersion();
      showToast(t('documents:toasts.restored'));
    } catch (error) {
      showToast(t(`errors:${mapToErrorCode(error, 'document_save')}`), 'error');
    }
  }

  async function handleConfirmPermanentDelete() {
    if (!user || !doc) return;
    setDeleteBusy(true);
    try {
      await permanentlyDeleteDocument(user.id, doc.id);
      clearLocalDraft(user.id, doc.id);
      bumpDataVersion();
      showToast(t('documents:toasts.deletedPermanently'));
      navigate('/documents?view=trash', { replace: true });
    } catch (error) {
      showToast(
        t(`errors:${mapToErrorCode(error, 'document_delete')}`),
        'error'
      );
    } finally {
      setDeleteBusy(false);
    }
  }

  const backUrl = folderId
    ? `/documents?folder=${encodeURIComponent(folderId)}`
    : '/documents';

  function handleBackClick(event: React.MouseEvent<HTMLAnchorElement>) {
    if (isDirty) {
      event.preventDefault();
      setLeaveTargetUrl(backUrl);
    }
  }

  const printHtml = useMemo(() => renderSafeMarkdown(content), [content]);

  if (loading) {
    return (
      <AppShell fullBleed defaultSidebarCollapsed>
        <div className="flex min-h-[45vh] items-center justify-center">
          <div className="flex items-center gap-2.5 text-sm text-ink-muted">
            <Loader2
              className="h-5 w-5 animate-spin text-accent"
              aria-hidden="true"
            />
            <span>{t('common:loading')}</span>
          </div>
        </div>
      </AppShell>
    );
  }

  if (notFound || !doc) {
    return (
      <AppShell>
        <div className="mx-auto max-w-lg rounded-2xl border border-border bg-surface p-8 text-center shadow-xs">
          <AlertCircle
            className="mx-auto h-9 w-9 text-ink-muted"
            aria-hidden="true"
          />
          <h1 className="mt-3 font-serif text-xl font-semibold text-ink">
            {t('documents:editor.notFoundTitle')}
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            {t('documents:editor.notFoundDescription')}
          </p>
          <Link
            to="/documents"
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{t('documents:editor.backToLibrary')}</span>
          </Link>
        </div>
      </AppShell>
    );
  }

  const docTags = doc.tag_ids
    .map((tagId) => tagMap.get(tagId))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  const words = countWords(content);
  const chars = content.length;
  const displayTitle = title.trim() || t('documents:untitled');

  return (
    <AppShell fullBleed defaultSidebarCollapsed>
      {/* Interactive Editor UI (hidden when printing PDF) */}
      <div className="lk-no-print flex h-[calc(100dvh-3.5rem)] min-h-0 w-full flex-col gap-1.5 sm:h-[calc(100dvh-4rem-1.25rem)] sm:gap-2.5">
        {/* Top bar of editor */}
        <div className="flex shrink-0 items-center justify-between gap-2 px-2 pt-1.5 sm:px-0 sm:pt-0">
          <Link
            to={backUrl}
            onClick={handleBackClick}
            className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">
              {t('documents:editor.backToLibrary')}
            </span>
          </Link>

          <div className="lk-toolbar-scroll flex min-w-0 items-center gap-1 overflow-x-auto sm:gap-1.5 sm:overflow-visible">
            {/* Save status pill */}
            {!isTrashed && (
              <div className="flex shrink-0 items-center gap-1.5">
                <span
                  role="status"
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${
                    !isOnline
                      ? 'bg-warning-soft text-warning'
                      : saveState === 'error'
                        ? 'bg-danger-soft text-danger'
                        : saveState === 'unsaved'
                          ? 'bg-warning-soft text-warning'
                          : saveState === 'saving'
                            ? 'bg-surface-muted text-ink-muted'
                            : 'bg-success-soft text-success'
                  }`}
                >
                  {!isOnline ? (
                    <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : saveState === 'saving' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : saveState === 'error' ? (
                    <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {!isOnline
                      ? t('editor:status.offline')
                      : saveState === 'saving'
                        ? t('editor:status.saving')
                        : saveState === 'unsaved'
                          ? t('editor:status.unsaved')
                          : saveState === 'error'
                            ? t('editor:status.error')
                            : t('editor:status.saved')}
                  </span>
                </span>

                {saveState === 'error' && (
                  <button
                    type="button"
                    onClick={() => void performSave({ manual: true })}
                    className="inline-flex items-center gap-1 rounded-full border border-danger/35 bg-danger-soft px-2.5 py-1 text-xs font-medium text-danger transition-colors hover:opacity-85"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    <span>{t('editor:status.retry')}</span>
                  </button>
                )}
              </div>
            )}

            {isTrashed ? (
              <>
                <button
                  type="button"
                  onClick={() => void handleRestore()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-1.5 text-xs font-medium text-white hover:bg-accent-hover sm:text-sm"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>{t('documents:actions.restore')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteDialogOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-danger px-3.5 py-1.5 text-xs font-medium text-white hover:opacity-90 sm:text-sm"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>{t('documents:actions.deletePermanently')}</span>
                </button>
              </>
            ) : (
              <>
                {/* History */}
                <button
                  type="button"
                  onClick={() => setHistoryModalOpen(true)}
                  aria-label={t('editor:actions.history')}
                  title={t('editor:actions.history')}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-2 text-xs font-medium text-ink transition-colors hover:bg-surface-muted sm:h-9 sm:px-2.5"
                >
                  <History className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                  <span className="hidden xl:inline">{t('editor:actions.history')}</span>
                </button>

                {/* Import .md */}
                <button
                  type="button"
                  onClick={() => setImportModalOpen(true)}
                  aria-label={t('export:menu.importMarkdown')}
                  title={t('export:menu.importMarkdown')}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-2 text-xs font-medium text-ink transition-colors hover:bg-surface-muted sm:h-9 sm:px-2.5"
                >
                  <FileUp className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                  <span className="hidden xl:inline">{t('editor:actions.import')}</span>
                </button>

                {/* Export .md */}
                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  aria-label={t('export:menu.exportMarkdown')}
                  title={t('export:menu.exportMarkdown')}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-2 text-xs font-medium text-ink transition-colors hover:bg-surface-muted sm:h-9 sm:px-2.5"
                >
                  <FileDown className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                  <span className="hidden 2xl:inline">
                    {t('export:menu.exportMarkdown')}
                  </span>
                </button>

                {/* Export PDF */}
                <button
                  type="button"
                  onClick={handleExportPdf}
                  aria-label={t('export:pdf.exportButton')}
                  title={t('export:pdf.exportButton')}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-2 text-xs font-medium text-ink transition-colors hover:bg-surface-muted sm:h-9 sm:px-2.5"
                >
                  <Printer className="h-4 w-4 text-accent" aria-hidden="true" />
                  <span className="hidden sm:inline">
                    {t('export:pdf.exportButton')}
                  </span>
                </button>

                {/* Favorite, Duplicate, Trash */}
                <button
                  type="button"
                  onClick={() => void handleToggleFavorite()}
                  aria-label={
                    doc.is_favorite
                      ? t('documents:actions.unfavorite')
                      : t('documents:actions.favorite')
                  }
                  title={
                    doc.is_favorite
                      ? t('documents:actions.unfavorite')
                      : t('documents:actions.favorite')
                  }
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-ink-muted hover:bg-surface-muted hover:text-warning sm:h-9 sm:w-9"
                >
                  <Star
                    className={`h-4 w-4 ${
                      doc.is_favorite ? 'fill-warning text-warning' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDuplicate()}
                  aria-label={t('documents:actions.duplicate')}
                  title={t('documents:actions.duplicate')}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-ink-muted hover:bg-surface-muted hover:text-ink sm:h-9 sm:w-9"
                >
                  <Copy className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleSoftDelete()}
                  aria-label={t('documents:actions.moveToTrash')}
                  title={t('documents:actions.moveToTrash')}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-ink-muted hover:bg-danger-soft hover:text-danger sm:h-9 sm:w-9"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>

                {/* Manual Save */}
                <button
                  type="button"
                  disabled={saveState === 'saving' || !isDirty}
                  onClick={handleManualSave}
                  title={t('editor:actions.saveShortcut')}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-accent px-2.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50 sm:h-9 sm:px-3.5 sm:text-sm"
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {saveState === 'saving'
                      ? t('editor:actions.saving')
                      : t('editor:actions.save')}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Trash banner */}
        {isTrashed && (
          <div
            role="status"
            className="mx-2 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/35 bg-warning-soft px-3 py-2 text-xs font-medium text-ink sm:mx-0 sm:px-4 sm:py-2.5 sm:text-sm"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle
                className="h-4 w-4 shrink-0 text-warning"
                aria-hidden="true"
              />
              <span>{t('documents:meta.inTrashBanner')}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportMarkdown}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface-muted"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('export:menu.exportMarkdown')}</span>
              </button>
            </div>
          </div>
        )}

        {/* Local Draft Recovery Banner */}
        {!isTrashed && recoverableDraft && (
          <div
            role="status"
            className="mx-2 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/35 bg-accent-soft/75 px-3 py-2 text-xs text-ink sm:mx-0 sm:px-4 sm:py-2.5 sm:text-sm"
          >
            <div className="min-w-0">
              <p className="font-semibold text-ink">
                {t('editor:draft.bannerTitle')}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                {t('editor:draft.bannerDescription', {
                  time: formatDateTime(recoverableDraft.savedAt, activeLanguage),
                })}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDiscardLocalDraft}
                className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
              >
                {t('editor:draft.discardButton')}
              </button>
              <button
                type="button"
                onClick={handleRestoreLocalDraft}
                className="rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover"
              >
                {t('editor:draft.restoreButton')}
              </button>
            </div>
          </div>
        )}

        {/* Document canvas */}
        <article className="flex min-h-0 flex-1 flex-col border-t border-border bg-surface px-2 py-2 shadow-xs sm:rounded-xl sm:border sm:p-3.5">
          {/* Title input */}
          <input
            type="text"
            disabled={isTrashed}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t('documents:editor.titlePlaceholder')}
            aria-label={t('documents:editor.titleAriaLabel')}
            className="w-full shrink-0 border-none bg-transparent font-serif text-lg font-semibold tracking-tight text-ink placeholder:text-ink-muted/50 focus:outline-none disabled:opacity-70 sm:text-2xl"
          />

          {/* Metadata & View Mode Switcher Row */}
          <div className="mt-1.5 flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-y border-border/80 py-1.5 sm:mt-2 sm:gap-2 sm:py-2">
            <div className="flex flex-wrap items-center gap-3">
              {/* Folder selector */}
              <div className="flex items-center gap-2">
                <FolderIcon
                  className="h-4 w-4 shrink-0 text-ink-muted"
                  aria-hidden="true"
                />
                <label htmlFor="doc-folder-select" className="sr-only">
                  {t('documents:editor.folderLabel')}
                </label>
                <select
                  id="doc-folder-select"
                  disabled={isTrashed}
                  value={folderId ?? ''}
                  onChange={(event) => setFolderId(event.target.value || null)}
                  className="rounded-lg border border-border bg-paper px-2.5 py-1 text-xs font-medium text-ink focus:border-accent focus:outline-none disabled:opacity-60"
                >
                  <option value="">{t('documents:filters.rootFolder')}</option>
                  {flatFolders.map((folder) => (
                    <option key={folder.id} value={folder.id}>
                      {'· '.repeat(folder.depth)}
                      {folder.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Tags */}
              <div className="flex flex-wrap items-center gap-1.5">
                <TagIcon
                  className="h-4 w-4 shrink-0 text-ink-muted"
                  aria-hidden="true"
                />
                {docTags.length === 0 ? (
                  <span className="text-xs text-ink-muted">
                    {t('documents:tags.noTagsSelected')}
                  </span>
                ) : (
                  docTags.map((tag) => {
                    const tagColor = tag.color ?? TAG_COLOR_SWATCHES[0];
                    return (
                      <span
                        key={tag.id}
                        style={{
                          borderColor: `${tagColor}55`,
                          backgroundColor: `${tagColor}1A`,
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium text-ink"
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: tagColor }}
                          aria-hidden="true"
                        />
                        {tag.name}
                      </span>
                    );
                  })
                )}
                {!isTrashed && (
                  <button
                    type="button"
                    onClick={() => setTagsModalOpen(true)}
                    className="rounded-full border border-dashed border-border px-2.5 py-0.5 text-xs font-medium text-accent transition-colors hover:border-accent hover:bg-accent-soft/50"
                  >
                    {t('documents:actions.editTags')}
                  </button>
                )}
              </div>
            </div>

            {/* Editor Mode Switcher: Raw / Preview / Split (Split on desktop only) */}
            <div
              role="group"
              aria-label={t('editor:modes.groupAriaLabel')}
              className="inline-flex rounded-xl border border-border bg-paper p-0.5"
            >
              <button
                type="button"
                aria-pressed={effectiveMode === 'RAW'}
                onClick={() => handleSelectMode('RAW')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  effectiveMode === 'RAW'
                    ? 'bg-accent text-white shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('editor:modes.raw')}</span>
              </button>

              {isDesktop && (
                <button
                  type="button"
                  aria-pressed={effectiveMode === 'SPLIT'}
                  onClick={() => handleSelectMode('SPLIT')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    effectiveMode === 'SPLIT'
                      ? 'bg-accent text-white shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('editor:modes.split')}</span>
                </button>
              )}

              <button
                type="button"
                aria-pressed={effectiveMode === 'PREVIEW'}
                onClick={() => handleSelectMode('PREVIEW')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  effectiveMode === 'PREVIEW'
                    ? 'bg-accent text-white shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('editor:modes.preview')}</span>
              </button>
            </div>
          </div>

          {/* Formatting Toolbar (shown when editing in RAW or SPLIT) */}
          {!isTrashed && effectiveMode !== 'PREVIEW' && (
            <div className="mt-1.5 shrink-0 sm:mt-2">
              <EditorToolbar onAction={handleToolbarAction} disabled={isTrashed} />
            </div>
          )}

          {/* Editor / Preview Workspace */}
          <div
            className={`mt-2 grid min-h-0 flex-1 gap-2 sm:gap-3 ${
              effectiveMode === 'SPLIT'
                ? 'grid-cols-1 lg:grid-cols-2'
                : 'grid-cols-1'
            }`}
          >
            {/* Keep CodeMirror mounted across mode switches so cursor & undo history persist */}
            <div
              className={
                effectiveMode === 'PREVIEW'
                  ? 'hidden'
                  : 'flex h-full min-h-0 min-w-0 flex-col'
              }
            >
              <MarkdownCodeEditor
                ref={editorRef}
                value={content}
                onChange={setContent}
                onManualSave={handleManualSave}
                readOnly={isTrashed}
                className="h-full min-h-0"
              />
            </div>

            {effectiveMode !== 'RAW' && (
              <div className="h-full min-h-0 min-w-0 overflow-y-auto rounded-lg border border-border/80 bg-paper/45 p-3.5 sm:rounded-xl sm:p-6">
                <MarkdownPreview
                  content={content}
                  onToggleTask={isTrashed ? undefined : handleToggleTask}
                />
              </div>
            )}
          </div>

          {/* Footer stats */}
          <div className="mt-1.5 flex shrink-0 flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted sm:mt-2 sm:text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span>
                {t('documents:wordCount', {
                  count: words,
                }).replace(String(words), formatNumber(words, activeLanguage))}
              </span>
              <span>·</span>
              <span>
                {t('documents:charCount', {
                  count: chars,
                }).replace(String(chars), formatNumber(chars, activeLanguage))}
              </span>
            </div>
            <span title={formatDateTime(doc.updated_at, activeLanguage)}>
              {t('documents:meta.updated', {
                time: formatRelativeTime(doc.updated_at, activeLanguage),
              })}
            </span>
          </div>
        </article>
      </div>

      {/* Dedicated Print / PDF Export Sheet (uses latest live content, including unsaved edits) */}
      <section className="lk-print-sheet" lang={activeLanguage}>
        <header className="lk-print-header">
          <h1 className="lk-print-title">{displayTitle}</h1>
          <div className="lk-print-meta">
            <span>
              {t('export:pdf.updatedAt', {
                date: formatDateTime(new Date().toISOString(), activeLanguage),
              })}
            </span>
            {docTags.length > 0 && (
              <span>· {docTags.map((tag) => tag.name).join(', ')}</span>
            )}
          </div>
        </header>
        <div
          className="lk-markdown-preview"
          dangerouslySetInnerHTML={{ __html: printHtml }}
        />
        <footer className="lk-print-footer">
          <span>{t('export:pdf.exportedFrom')}</span>
          <span>{displayTitle}</span>
        </footer>
      </section>

      {/* Modals */}
      <DocumentTagsModal
        document={tagsModalOpen ? doc : null}
        onClose={() => setTagsModalOpen(false)}
        onSaveTags={handleSaveTags}
      />

      <VersionHistoryModal
        open={historyModalOpen}
        documentId={doc.id}
        currentTitle={title}
        currentContent={content}
        readOnly={isTrashed}
        onClose={() => setHistoryModalOpen(false)}
        onRestoreVersion={handleRestoreVersion}
      />

      <ImportMarkdownModal
        open={importModalOpen}
        allowReplaceCurrent={!isTrashed}
        currentDocumentTitle={title}
        onClose={() => setImportModalOpen(false)}
        onImport={handleImportMarkdown}
      />

      <ConfirmDialog
        open={deleteDialogOpen}
        title={t('documents:modals.deletePermanentTitle', {
          title: displayTitle,
        })}
        description={t('documents:modals.deletePermanentDescription')}
        confirmLabel={t('documents:modals.deletePermanentConfirm')}
        destructive
        busy={deleteBusy}
        onConfirm={handleConfirmPermanentDelete}
        onClose={() => setDeleteDialogOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(leaveTargetUrl)}
        title={t('editor:leaveDialog.title')}
        description={t('editor:leaveDialog.description')}
        confirmLabel={t('editor:leaveDialog.confirm')}
        cancelLabel={t('editor:leaveDialog.cancel')}
        destructive
        onConfirm={() => {
          const target = leaveTargetUrl;
          setLeaveTargetUrl(null);
          if (target) {
            navigate(target);
          }
        }}
        onClose={() => setLeaveTargetUrl(null)}
      />
    </AppShell>
  );
}
