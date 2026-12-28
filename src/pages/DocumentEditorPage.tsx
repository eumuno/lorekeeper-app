// Author: EuMuno (@eumuno)

import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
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
import { SaveActionLabel, SaveStatus, type SaveState } from '../components/common/SaveStatus';
import { AppPage } from '../components/layout/AppPage';
import { DocumentTagsModal } from '../components/library/DocumentActionModals';
import { useAuth } from '../contexts/AuthContext';
import { useLibrary } from '../contexts/LibraryContext';
import { useNavigationGuard } from '../contexts/NavigationGuardContext';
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
import type { AppErrorCode } from '../types/auth';
import {
  TAG_COLOR_SWATCHES,
  type DocumentVersion,
  type DocumentWithTags,
} from '../types/library';
import {
  exportDocumentAsMarkdown,
  preparePrintSheetForPdf,
  printDocumentAsPdf,
} from '../utils/documentExport';
import { mapToErrorCode } from '../utils/errorMapper';
import { DOCUMENT_TITLE_MAX_LENGTH, limitLabelInput } from '../utils/textLimits';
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

type EditorViewMode = 'RAW' | 'PREVIEW' | 'SPLIT';

interface EditorNavigationState {
  startInEditMode?: boolean;
}

interface DocumentSaveOptions {
  manual?: boolean;
  forceSnapshot?: boolean;
  silentErrorToast?: boolean;
}

interface DocumentSaveResult {
  ok: boolean;
  errorCode?: AppErrorCode;
}

interface DocumentPrintSnapshot {
  title: string;
  html: string;
  tagNames: string[];
  exportedAt: string;
}

const AUTOSAVE_DEBOUNCE_MS = 1000;
const LOCAL_DRAFT_DEBOUNCE_MS = 450;
const STATS_DEBOUNCE_MS = 250;
const AUTO_SNAPSHOT_INTERVAL_MS = 5 * 60 * 1000;
const PRINT_CLEANUP_FALLBACK_MS = 30_000;
const SPLIT_SCROLL_SYNC_STORAGE_KEY = 'lorekeeper_split_scroll_sync';
const SCROLL_SYNC_LOCK_MS = 90;

interface PreviewLineAnchor {
  line: number;
  top: number;
}

function getPreviewDebounceMs(docLength: number): number {
  if (docLength >= 60_000) return 200;
  if (docLength >= 20_000) return 130;
  return 65;
}

function readSplitScrollSyncPreference(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(SPLIT_SCROLL_SYNC_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

function collectPreviewAnchors(
  scrollEl: HTMLElement,
  totalLines: number
): PreviewLineAnchor[] {
  const maxScroll = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
  const lastLine = Math.max(1, totalLines - 1);
  const containerTop = scrollEl.getBoundingClientRect().top;
  const nodes = scrollEl.querySelectorAll<HTMLElement>('[data-source-line]');

  const raw: PreviewLineAnchor[] = [];
  for (const node of nodes) {
    const attr = node.getAttribute('data-source-line');
    if (attr === null) continue;
    const line = Number.parseInt(attr, 10);
    if (Number.isNaN(line)) continue;
    const top = Math.max(
      0,
      Math.min(maxScroll, node.getBoundingClientRect().top - containerTop + scrollEl.scrollTop)
    );
    raw.push({ line, top });
  }

  raw.sort((a, b) => a.line - b.line || a.top - b.top);

  const anchors: PreviewLineAnchor[] = [{ line: 0, top: 0 }];
  for (const item of raw) {
    const prev = anchors[anchors.length - 1];
    if (item.line > prev.line && item.top >= prev.top) {
      anchors.push(item);
    }
  }

  const last = anchors[anchors.length - 1];
  if (last.line < lastLine || last.top < maxScroll) {
    anchors.push({ line: lastLine, top: maxScroll });
  }

  return anchors;
}

function mapLineToPreviewTop(
  line: number,
  anchors: PreviewLineAnchor[],
  maxScroll: number
): number {
  if (anchors.length < 2 || maxScroll <= 0) return 0;
  if (line <= anchors[0].line) return 0;
  const last = anchors[anchors.length - 1];
  if (line >= last.line) return maxScroll;

  for (let i = 0; i < anchors.length - 1; i += 1) {
    const a = anchors[i];
    const b = anchors[i + 1];
    if (line >= a.line && line <= b.line) {
      const span = b.line - a.line;
      const ratio = span > 0 ? (line - a.line) / span : 0;
      return a.top + ratio * (b.top - a.top);
    }
  }
  return maxScroll;
}

function mapPreviewTopToLine(
  scrollTop: number,
  anchors: PreviewLineAnchor[],
  maxScroll: number,
  totalLines: number
): number {
  const lastLine = Math.max(0, totalLines - 1);
  if (scrollTop <= 1 || maxScroll <= 0) return 0;
  if (scrollTop >= maxScroll - 2) return lastLine;
  if (anchors.length < 2) {
    return (scrollTop / maxScroll) * lastLine;
  }

  for (let i = 0; i < anchors.length - 1; i += 1) {
    const a = anchors[i];
    const b = anchors[i + 1];
    if (scrollTop >= a.top && scrollTop <= b.top) {
      const span = b.top - a.top;
      const ratio = span > 0 ? (scrollTop - a.top) / span : 0;
      return a.line + ratio * (b.line - a.line);
    }
  }
  return lastLine;
}

export function DocumentEditorPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const { t } = useTranslation(['editor', 'export', 'documents', 'common', 'errors']);
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const { folders, tags, bumpDataVersion } = useLibrary();
  const { registerGuard } = useNavigationGuard();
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
  const [previewContent, setPreviewContent] = useState('');
  const [editorStats, setEditorStats] = useState({ words: 0, chars: 0 });
  const [isDirty, setIsDirty] = useState(false);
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
  const [scrollSyncEnabled, setScrollSyncEnabled] = useState<boolean>(
    readSplitScrollSyncPreference
  );

  // Recovery draft & modals
  const [recoverableDraft, setRecoverableDraft] =
    useState<LocalDocumentDraft | null>(null);
  const [offlineDraftSavedAt, setOfflineDraftSavedAt] = useState<string | null>(
    null
  );
  const [reconnectingOffline, setReconnectingOffline] = useState(false);
  const [tagsModalOpen, setTagsModalOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [pendingLeaveAction, setPendingLeaveAction] = useState<
    null | (() => void)
  >(null);
  const [operationLocked, setOperationLocked] = useState(false);
  const [printSnapshot, setPrintSnapshot] =
    useState<DocumentPrintSnapshot | null>(null);

  const editorRef = useRef<MarkdownCodeEditorHandle | null>(null);
  const previewScrollRef = useRef<HTMLDivElement | null>(null);
  const scrollSyncEnabledRef = useRef(scrollSyncEnabled);
  scrollSyncEnabledRef.current = scrollSyncEnabled;
  const scrollSourceRef = useRef<'editor' | 'preview' | null>(null);
  const scrollUnlockTimerRef = useRef<number | null>(null);
  const scrollSyncRafRef = useRef<number | null>(null);
  const pendingFollowTypingRef = useRef<{
    activeLine: number;
    totalLines: number;
  } | null>(null);
  const contentRef = useRef('');
  const isDirtyRef = useRef(false);
  const offlineDraftSavedAtRef = useRef<string | null>(null);
  offlineDraftSavedAtRef.current = offlineDraftSavedAt;
  const draftQuotaWarnedRef = useRef(false);
  const saveSeqRef = useRef(0);
  const inFlightSaveRef = useRef<Promise<DocumentSaveResult> | null>(null);
  const queuedSaveRef = useRef<DocumentSaveOptions | null>(null);
  const queuedResolversRef = useRef<Array<(result: DocumentSaveResult) => void>>(
    []
  );
  const autosaveTimerRef = useRef<number | null>(null);
  const localDraftTimerRef = useRef<number | null>(null);
  const previewTimerRef = useRef<number | null>(null);
  const statsTimerRef = useRef<number | null>(null);
  const lastSnapshotAtRef = useRef<number>(0);

  const latestValuesRef = useRef({ title, content: contentRef.current, folderId });
  latestValuesRef.current.title = title;
  latestValuesRef.current.folderId = folderId;

  const docRef = useRef(doc);
  docRef.current = doc;

  const saveStateRef = useRef(saveState);
  saveStateRef.current = saveState;

  const loadingRef = useRef(loading);
  loadingRef.current = loading;

  const operationLockedRef = useRef(operationLocked);
  operationLockedRef.current = operationLocked;

  const isOnlineRef = useRef(isOnline);
  isOnlineRef.current = isOnline;

  const tRef = useRef(t);
  tRef.current = t;

  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  const clearAutosaveTimer = useCallback(() => {
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
  }, []);

  const clearLocalDraftTimer = useCallback(() => {
    if (localDraftTimerRef.current !== null) {
      window.clearTimeout(localDraftTimerRef.current);
      localDraftTimerRef.current = null;
    }
  }, []);

  const clearPreviewTimer = useCallback(() => {
    if (previewTimerRef.current !== null) {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
  }, []);

  const clearStatsTimer = useCallback(() => {
    if (statsTimerRef.current !== null) {
      window.clearTimeout(statsTimerRef.current);
      statsTimerRef.current = null;
    }
  }, []);

  const clearScrollSyncTimers = useCallback(() => {
    if (scrollUnlockTimerRef.current !== null) {
      window.clearTimeout(scrollUnlockTimerRef.current);
      scrollUnlockTimerRef.current = null;
    }
    if (scrollSyncRafRef.current !== null) {
      window.cancelAnimationFrame(scrollSyncRafRef.current);
      scrollSyncRafRef.current = null;
    }
    scrollSourceRef.current = null;
  }, []);

  const lockScrollSource = useCallback((source: 'editor' | 'preview') => {
    scrollSourceRef.current = source;
    if (scrollUnlockTimerRef.current !== null) {
      window.clearTimeout(scrollUnlockTimerRef.current);
    }
    scrollUnlockTimerRef.current = window.setTimeout(() => {
      scrollUnlockTimerRef.current = null;
      scrollSourceRef.current = null;
    }, SCROLL_SYNC_LOCK_MS);
  }, []);

  const syncPreviewToEditor = useCallback(() => {
    if (!scrollSyncEnabledRef.current || effectiveModeRef.current !== 'SPLIT') {
      return;
    }
    const previewEl = previewScrollRef.current;
    const editorInfo = editorRef.current?.getScrollInfo();
    if (!previewEl || !editorInfo) return;

    const previewMaxScroll = Math.max(
      0,
      previewEl.scrollHeight - previewEl.clientHeight
    );
    if (previewMaxScroll <= 0) return;

    lockScrollSource('editor');

    if (editorInfo.scrollTop <= 1) {
      previewEl.scrollTop = 0;
      return;
    }
    if (
      editorInfo.maxScroll > 0 &&
      editorInfo.scrollTop >= editorInfo.maxScroll - 2
    ) {
      previewEl.scrollTop = previewMaxScroll;
      return;
    }

    const anchors = collectPreviewAnchors(previewEl, editorInfo.totalLines);
    const targetTop =
      anchors.length > 2
        ? mapLineToPreviewTop(editorInfo.topLine, anchors, previewMaxScroll)
        : editorInfo.maxScroll > 0
          ? (editorInfo.scrollTop / editorInfo.maxScroll) * previewMaxScroll
          : 0;

    previewEl.scrollTop = Math.max(0, Math.min(previewMaxScroll, targetTop));
  }, [lockScrollSource]);

  const handleEditorScroll = useCallback(() => {
    if (!scrollSyncEnabledRef.current || effectiveModeRef.current !== 'SPLIT') {
      return;
    }
    if (scrollSourceRef.current === 'preview') return;

    if (scrollSyncRafRef.current !== null) {
      window.cancelAnimationFrame(scrollSyncRafRef.current);
    }
    scrollSyncRafRef.current = window.requestAnimationFrame(() => {
      scrollSyncRafRef.current = null;
      if (scrollSourceRef.current === 'preview') return;
      syncPreviewToEditor();
    });
  }, [syncPreviewToEditor]);

  const handlePreviewScroll = useCallback(() => {
    if (!scrollSyncEnabledRef.current || effectiveModeRef.current !== 'SPLIT') {
      return;
    }
    if (scrollSourceRef.current === 'editor') return;

    if (scrollSyncRafRef.current !== null) {
      window.cancelAnimationFrame(scrollSyncRafRef.current);
    }
    scrollSyncRafRef.current = window.requestAnimationFrame(() => {
      scrollSyncRafRef.current = null;
      if (scrollSourceRef.current === 'editor') return;
      const previewEl = previewScrollRef.current;
      const editorInfo = editorRef.current?.getScrollInfo();
      if (!previewEl || !editorInfo) return;

      const previewMaxScroll = Math.max(
        0,
        previewEl.scrollHeight - previewEl.clientHeight
      );
      if (previewMaxScroll <= 0) return;

      lockScrollSource('preview');

      if (previewEl.scrollTop <= 1) {
        editorRef.current?.scrollToRatio(0);
        return;
      }
      if (previewEl.scrollTop >= previewMaxScroll - 2) {
        editorRef.current?.scrollToRatio(1);
        return;
      }

      const ratio = previewEl.scrollTop / previewMaxScroll;
      const anchors = collectPreviewAnchors(previewEl, editorInfo.totalLines);
      if (anchors.length > 2) {
        const targetLine = mapPreviewTopToLine(
          previewEl.scrollTop,
          anchors,
          previewMaxScroll,
          editorInfo.totalLines
        );
        editorRef.current?.scrollToLine(targetLine, ratio);
      } else {
        editorRef.current?.scrollToRatio(ratio);
      }
    });
  }, [lockScrollSource]);

  const handleToggleScrollSync = useCallback(() => {
    setScrollSyncEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SPLIT_SCROLL_SYNC_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const getLatestContent = useCallback((): string => {
    const value = editorRef.current
      ? editorRef.current.getValue()
      : contentRef.current;
    contentRef.current = value;
    latestValuesRef.current.content = value;
    return value;
  }, []);

  const syncDirtyState = useCallback((nextDirty: boolean) => {
    if (isDirtyRef.current !== nextDirty) {
      isDirtyRef.current = nextDirty;
      setIsDirty(nextDirty);
    }
  }, []);

  const recomputeDirty = useCallback(
    (
      overrideTitle?: string,
      overrideFolderId?: string | null,
      overrideContent?: string
    ): boolean => {
      const currentDoc = docRef.current;
      if (!currentDoc) {
        syncDirtyState(false);
        return false;
      }
      const nextTitle = overrideTitle ?? latestValuesRef.current.title;
      const nextFolderId =
        overrideFolderId !== undefined
          ? overrideFolderId
          : latestValuesRef.current.folderId;
      const nextContent = overrideContent ?? getLatestContent();
      const dirty =
        Boolean(offlineDraftSavedAtRef.current) ||
        nextTitle !== currentDoc.title ||
        nextContent !== currentDoc.content ||
        nextFolderId !== currentDoc.folder_id;
      syncDirtyState(dirty);
      if (!dirty && userId && !currentDoc.deleted_at) {
        clearLocalDraftTimer();
        clearLocalDraft(userId, currentDoc.id);
      }
      return dirty;
    },
    [getLatestContent, syncDirtyState, userId, clearLocalDraftTimer]
  );

  const applyExternalContent = useCallback(
    (nextContent: string) => {
      clearPreviewTimer();
      clearStatsTimer();
      contentRef.current = nextContent;
      latestValuesRef.current.content = nextContent;
      editorRef.current?.setValue(nextContent);
      setPreviewContent(nextContent);
      setEditorStats({
        words: countWords(nextContent),
        chars: nextContent.length,
      });
    },
    [clearPreviewTimer, clearStatsTimer]
  );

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

  const effectiveModeRef = useRef(effectiveMode);
  effectiveModeRef.current = effectiveMode;

  // Ensure CodeMirror remeasures scroll geometry after becoming visible from PREVIEW,
  // sync preview immediately when entering PREVIEW/SPLIT, and close search panel in PREVIEW
  useEffect(() => {
    if (effectiveMode !== 'RAW') {
      clearPreviewTimer();
      const latest = getLatestContent();
      setPreviewContent(latest);
    }
    if (effectiveMode === 'PREVIEW') {
      editorRef.current?.closeSearch();
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      editorRef.current?.requestMeasure();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [effectiveMode, clearPreviewTimer, getLatestContent]);

  // Automatically close CodeMirror search panel whenever any modal/dialog opens
  const hasOpenModal =
    tagsModalOpen ||
    historyModalOpen ||
    importModalOpen ||
    deleteDialogOpen ||
    Boolean(pendingLeaveAction);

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

  // Load document only when document id or authenticated userId changes
  useEffect(() => {
    if (!userId || !id) return;
    let active = true;
    editorRef.current?.closeSearch();
    clearAutosaveTimer();
    clearLocalDraftTimer();
    clearPreviewTimer();
    clearStatsTimer();
    saveSeqRef.current += 1;
    queuedSaveRef.current = null;
    const staleResolvers = queuedResolversRef.current;
    queuedResolversRef.current = [];
    for (const resolve of staleResolvers) {
      resolve({ ok: false });
    }
    setPrintSnapshot(null);
    setOperationLocked(false);
    setLoading(true);
    setNotFound(false);
    setRecoverableDraft(null);
    setOfflineDraftSavedAt(null);
    setReconnectingOffline(false);
    draftQuotaWarnedRef.current = false;
    syncDirtyState(false);

    void getDocumentById(userId, id)
      .then((loaded) => {
        if (!active) return;
        setDoc(loaded);
        setTitle(loaded.title);
        setFolderId(loaded.folder_id);
        latestValuesRef.current = {
          title: loaded.title,
          content: loaded.content,
          folderId: loaded.folder_id,
        };
        applyExternalContent(loaded.content);
        syncDirtyState(false);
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
          return;
        }

        // Offline recovery: if a local draft exists for this document, open it
        // cleanly in offline mode so the user can keep reading/editing and sync later.
        const localDraft = readLocalDraft(userId, id);
        if (localDraft) {
          const offlineDoc: DocumentWithTags = {
            id,
            user_id: userId,
            folder_id: localDraft.folderId,
            title: localDraft.title,
            content: localDraft.content,
            is_favorite: false,
            last_opened_at: null,
            deleted_at: null,
            created_at: localDraft.savedAt,
            updated_at: localDraft.savedAt,
            tag_ids: [],
          };
          setDoc(offlineDoc);
          setTitle(localDraft.title);
          setFolderId(localDraft.folderId);
          latestValuesRef.current = {
            title: localDraft.title,
            content: localDraft.content,
            folderId: localDraft.folderId,
          };
          applyExternalContent(localDraft.content);
          setOfflineDraftSavedAt(localDraft.savedAt);
          syncDirtyState(true);
          setSaveState('unsaved');
          return;
        }

        showToastRef.current(tRef.current(`errors:${code}`), 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    userId,
    id,
    clearAutosaveTimer,
    clearLocalDraftTimer,
    clearPreviewTimer,
    clearStatsTimer,
    applyExternalContent,
    syncDirtyState,
  ]);

  const isTrashed = Boolean(doc?.deleted_at);

  // Debounced local draft safety net with immediate flush on hide/unload/unmount
  const flushLocalDraft = useCallback(() => {
    const currentDoc = docRef.current;
    if (!userId || !currentDoc || currentDoc.deleted_at) return;
    const latestContent = getLatestContent();
    const latest = latestValuesRef.current;
    const dirty =
      Boolean(offlineDraftSavedAtRef.current) ||
      latest.title !== currentDoc.title ||
      latestContent !== currentDoc.content ||
      latest.folderId !== currentDoc.folder_id;
    if (!dirty) {
      clearLocalDraft(userId, currentDoc.id);
      return;
    }

    const saved = saveLocalDraft(userId, {
      documentId: currentDoc.id,
      title: latest.title,
      content: latestContent,
      folderId: latest.folderId,
    });
    if (saved) {
      draftQuotaWarnedRef.current = false;
    } else if (!draftQuotaWarnedRef.current) {
      draftQuotaWarnedRef.current = true;
      showToastRef.current(tRef.current('editor:draft.quotaWarning'), 'error');
    }
  }, [userId, getLatestContent]);

  const flushLocalDraftRef = useRef(flushLocalDraft);
  flushLocalDraftRef.current = flushLocalDraft;

  const scheduleLocalDraft = useCallback(() => {
    const currentDoc = docRef.current;
    if (!userId || !currentDoc || currentDoc.deleted_at || loadingRef.current) {
      return;
    }
    clearLocalDraftTimer();
    localDraftTimerRef.current = window.setTimeout(() => {
      localDraftTimerRef.current = null;
      flushLocalDraftRef.current();
    }, LOCAL_DRAFT_DEBOUNCE_MS);
  }, [userId, clearLocalDraftTimer]);

  useEffect(() => {
    function handleVisibilityChange() {
      if (document.visibilityState !== 'hidden') return;
      clearLocalDraftTimer();
      flushLocalDraftRef.current();
    }
    function handlePageHide() {
      clearLocalDraftTimer();
      flushLocalDraftRef.current();
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [clearLocalDraftTimer]);

  useEffect(() => {
    return () => {
      clearAutosaveTimer();
      clearLocalDraftTimer();
      clearPreviewTimer();
      clearStatsTimer();
      clearScrollSyncTimers();
      flushLocalDraftRef.current();
    };
  }, [
    clearAutosaveTimer,
    clearLocalDraftTimer,
    clearPreviewTimer,
    clearStatsTimer,
    clearScrollSyncTimers,
  ]);

  // Serialized save queue: only one write in flight at a time, always using latest refs
  const performSaveRef = useRef<
    (options?: DocumentSaveOptions) => Promise<DocumentSaveResult>
  >(async () => ({ ok: false }));

  const performSave = useCallback(
    async (
      options: DocumentSaveOptions = {}
    ): Promise<DocumentSaveResult> => {
      const currentDoc = docRef.current;
      if (!userId || !currentDoc || currentDoc.deleted_at) {
        return { ok: false };
      }

      if (inFlightSaveRef.current) {
        const queued = queuedSaveRef.current;
        queuedSaveRef.current = {
          manual: Boolean(queued?.manual || options.manual),
          forceSnapshot: Boolean(queued?.forceSnapshot || options.forceSnapshot),
          silentErrorToast: queued
            ? Boolean(queued.silentErrorToast && options.silentErrorToast)
            : Boolean(options.silentErrorToast),
        };
        return new Promise<DocumentSaveResult>((resolve) => {
          queuedResolversRef.current.push(resolve);
        });
      }

      clearAutosaveTimer();

      const payload = {
        title: latestValuesRef.current.title,
        content: getLatestContent(),
        folder_id: latestValuesRef.current.folderId,
      };

      const hasChanges =
        Boolean(offlineDraftSavedAtRef.current) ||
        payload.title !== currentDoc.title ||
        payload.content !== currentDoc.content ||
        payload.folder_id !== currentDoc.folder_id;

      if (!hasChanges && !options.forceSnapshot) {
        syncDirtyState(false);
        setSaveState('saved');
        return { ok: true };
      }

      const seq = ++saveSeqRef.current;
      setSaveState('saving');

      const run = (async (): Promise<DocumentSaveResult> => {
        try {
          const updated = await updateDocument(userId, currentDoc.id, payload);

          if (seq !== saveSeqRef.current) {
            return { ok: false };
          }

          docRef.current = docRef.current
            ? { ...docRef.current, ...updated }
            : null;
          setDoc((prev) => (prev ? { ...prev, ...updated } : null));

          // Only mark fully saved if user has not typed newer edits while in flight
          const latestContentNow = getLatestContent();
          const latest = latestValuesRef.current;
          const stillMatches =
            latest.title === payload.title &&
            latestContentNow === payload.content &&
            latest.folderId === payload.folder_id;

          if (stillMatches) {
            setOfflineDraftSavedAt(null);
            syncDirtyState(false);
            setSaveState('saved');
            clearLocalDraft(userId, currentDoc.id);
          } else {
            setOfflineDraftSavedAt(null);
            syncDirtyState(true);
            setSaveState('unsaved');
            if (!queuedSaveRef.current && isOnlineRef.current) {
              queuedSaveRef.current = { manual: false };
            }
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

          return { ok: true };
        } catch (error) {
          const code = mapToErrorCode(error, 'document_save');
          if (seq === saveSeqRef.current) {
            setSaveState('error');
          }
          if (options.manual && !options.silentErrorToast) {
            showToastRef.current(tRef.current(`errors:${code}`), 'error');
          }
          return { ok: false, errorCode: code };
        } finally {
          inFlightSaveRef.current = null;
          const queued = queuedSaveRef.current;
          const resolvers = queuedResolversRef.current;
          queuedSaveRef.current = null;
          queuedResolversRef.current = [];

          if (queued) {
            if (seq === saveSeqRef.current) {
              void performSaveRef.current(queued).then((nextResult) => {
                for (const resolve of resolvers) {
                  resolve(nextResult);
                }
              });
            } else {
              for (const resolve of resolvers) {
                resolve({ ok: false });
              }
            }
          }
        }
      })();

      inFlightSaveRef.current = run;
      return run;
    },
    [userId, bumpDataVersion, clearAutosaveTimer, getLatestContent, syncDirtyState]
  );

  performSaveRef.current = performSave;

  const scheduleAutosave = useCallback(() => {
    const currentDoc = docRef.current;
    if (
      !currentDoc ||
      currentDoc.deleted_at ||
      loadingRef.current ||
      operationLockedRef.current
    ) {
      return;
    }

    if (saveStateRef.current !== 'saving' && saveStateRef.current !== 'unsaved') {
      setSaveState('unsaved');
    }

    if (!isOnlineRef.current) {
      return;
    }

    clearAutosaveTimer();
    autosaveTimerRef.current = window.setTimeout(() => {
      autosaveTimerRef.current = null;
      void performSaveRef.current({ manual: false });
    }, AUTOSAVE_DEBOUNCE_MS);
  }, [clearAutosaveTimer]);

  const waitForPendingSaves = useCallback(async () => {
    clearAutosaveTimer();
    while (inFlightSaveRef.current) {
      await inFlightSaveRef.current;
    }
  }, [clearAutosaveTimer]);

  // Resume autosave automatically when connection comes back online with unsaved edits
  useEffect(() => {
    if (!isOnline || !isDirtyRef.current) return;
    scheduleAutosave();
  }, [isOnline, scheduleAutosave]);

  // Follow active typing/new lines in Split View preview after rendered HTML updates
  useEffect(() => {
    const pending = pendingFollowTypingRef.current;
    if (!pending) return;
    pendingFollowTypingRef.current = null;

    if (!scrollSyncEnabledRef.current || effectiveModeRef.current !== 'SPLIT') {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      const previewEl = previewScrollRef.current;
      const editorInfo = editorRef.current?.getScrollInfo();
      if (!previewEl || !editorInfo) return;

      const previewMaxScroll = Math.max(
        0,
        previewEl.scrollHeight - previewEl.clientHeight
      );
      if (previewMaxScroll <= 0) return;

      const nearBottom =
        pending.totalLines <= 1 ||
        pending.activeLine >= pending.totalLines - 3 ||
        (editorInfo.maxScroll > 0 &&
          editorInfo.scrollTop >= editorInfo.maxScroll - 24);

      if (nearBottom) {
        lockScrollSource('editor');
        previewEl.scrollTop = previewMaxScroll;
        return;
      }

      const anchors = collectPreviewAnchors(previewEl, pending.totalLines);
      const targetTop = mapLineToPreviewTop(
        pending.activeLine,
        anchors,
        previewMaxScroll
      );

      // Keep the actively edited block comfortably within the preview viewport
      const viewportTop = previewEl.scrollTop;
      const viewportBottom = viewportTop + previewEl.clientHeight;
      const margin = Math.min(96, previewEl.clientHeight * 0.25);

      if (targetTop < viewportTop + margin || targetTop > viewportBottom - margin) {
        lockScrollSource('editor');
        const centeredTop = Math.max(
          0,
          Math.min(previewMaxScroll, targetTop - previewEl.clientHeight * 0.35)
        );
        previewEl.scrollTop = centeredTop;
      }
    });

    return () => window.cancelAnimationFrame(frame);
  }, [previewContent, lockScrollSource]);

  // Hot path for CodeMirror keystrokes: zero synchronous React state updates after first edit
  const handleEditorDocChange = useCallback(
    ({
      length,
      activeLine,
      totalLines,
    }: {
      length: number;
      activeLine: number;
      totalLines: number;
    }) => {
      const currentDoc = docRef.current;
      if (
        !currentDoc ||
        currentDoc.deleted_at ||
        loadingRef.current ||
        operationLockedRef.current
      ) {
        return;
      }

      syncDirtyState(true);
      scheduleLocalDraft();
      scheduleAutosave();

      clearStatsTimer();
      statsTimerRef.current = window.setTimeout(() => {
        statsTimerRef.current = null;
        const text = getLatestContent();
        setEditorStats({ words: countWords(text), chars: text.length });
        const stillDirty = recomputeDirty(undefined, undefined, text);
        if (!stillDirty && saveStateRef.current === 'unsaved') {
          setSaveState('saved');
        }
      }, STATS_DEBOUNCE_MS);

      if (effectiveModeRef.current === 'SPLIT') {
        if (scrollSyncEnabledRef.current) {
          pendingFollowTypingRef.current = { activeLine, totalLines };
        }
        clearPreviewTimer();
        previewTimerRef.current = window.setTimeout(() => {
          previewTimerRef.current = null;
          const text = getLatestContent();
          startTransition(() => {
            setPreviewContent(text);
          });
        }, getPreviewDebounceMs(length));
      }
    },
    [
      syncDirtyState,
      scheduleLocalDraft,
      scheduleAutosave,
      clearStatsTimer,
      clearPreviewTimer,
      getLatestContent,
      recomputeDirty,
    ]
  );

  // Register internal navigation guard so Sidebar/Topbar links warn on unsaved edits
  useEffect(() => {
    return registerGuard({
      isDirty: () => isDirtyRef.current,
      onAttemptLeave: (proceed) => {
        setPendingLeaveAction(() => proceed);
      },
    });
  }, [registerGuard]);

  // Warn browser before closing tab with unsaved changes (and flush local draft)
  useEffect(() => {
    if (!isDirty) return;
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      clearLocalDraftTimer();
      flushLocalDraftRef.current();
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty, clearLocalDraftTimer]);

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
      const currentText = getLatestContent();
      const nextText = toggleMarkdownTaskAtLine(
        currentText,
        lineIndex,
        nextChecked
      );
      if (nextText === currentText) return;

      const nextLines = nextText.split(/\r?\n/);
      if (lineIndex >= 0 && lineIndex < nextLines.length) {
        editorRef.current?.replaceLine(lineIndex, nextLines[lineIndex]);
      } else {
        editorRef.current?.setValue(nextText);
      }

      contentRef.current = nextText;
      latestValuesRef.current.content = nextText;
      clearPreviewTimer();
      clearStatsTimer();
      setPreviewContent(nextText);
      setEditorStats({ words: countWords(nextText), chars: nextText.length });

      const stillDirty = recomputeDirty(undefined, undefined, nextText);
      if (stillDirty) {
        scheduleLocalDraft();
        scheduleAutosave();
      } else if (saveStateRef.current === 'unsaved') {
        setSaveState('saved');
      }
    },
    [
      isTrashed,
      getLatestContent,
      clearPreviewTimer,
      clearStatsTimer,
      recomputeDirty,
      scheduleLocalDraft,
      scheduleAutosave,
    ]
  );

  function handleRestoreLocalDraft() {
    if (!recoverableDraft) return;
    setTitle(recoverableDraft.title);
    setFolderId(recoverableDraft.folderId);
    latestValuesRef.current = {
      title: recoverableDraft.title,
      content: recoverableDraft.content,
      folderId: recoverableDraft.folderId,
    };
    applyExternalContent(recoverableDraft.content);
    setRecoverableDraft(null);
    const dirty = recomputeDirty(
      recoverableDraft.title,
      recoverableDraft.folderId,
      recoverableDraft.content
    );
    if (dirty) {
      setSaveState('unsaved');
      scheduleLocalDraft();
      scheduleAutosave();
    }
    showToast(t('editor:draft.restoredToast'));
  }

  function handleDiscardLocalDraft() {
    if (!userId || !doc) return;
    clearLocalDraft(userId, doc.id);
    setRecoverableDraft(null);
    showToast(t('editor:draft.discardedToast'));
  }

  async function handleReconnectOfflineDraft() {
    if (!userId || !doc || reconnectingOffline) return;
    setReconnectingOffline(true);
    try {
      const result = await performSave({
        manual: true,
        silentErrorToast: false,
      });
      if (result.ok) {
        try {
          const refreshed = await getDocumentById(userId, doc.id);
          setDoc((prev) =>
            prev
              ? {
                  ...prev,
                  tag_ids: refreshed.tag_ids,
                  is_favorite: refreshed.is_favorite,
                  created_at: refreshed.created_at,
                  updated_at: refreshed.updated_at,
                }
              : refreshed
          );
        } catch {
          // Primary save already succeeded
        }
        setOfflineDraftSavedAt(null);
        showToast(t('editor:draft.reconnectedToast'));
      }
    } finally {
      setReconnectingOffline(false);
    }
  }

  async function handleRestoreVersion(
    version: DocumentVersion
  ): Promise<boolean> {
    if (!userId || !docRef.current || isTrashed) return false;
    setOperationLocked(true);
    try {
      await waitForPendingSaves();

      const activeDoc = docRef.current;
      if (!activeDoc || activeDoc.deleted_at) return false;

      const beforeContent = getLatestContent();
      const before = latestValuesRef.current;
      try {
        await saveDocumentVersionSnapshot(
          userId,
          activeDoc.id,
          before.title,
          beforeContent
        );
      } catch {
        showToast(t('editor:versions.restoreSnapshotError'), 'error');
        return false;
      }

      latestValuesRef.current = {
        title: version.title,
        content: version.content,
        folderId: before.folderId,
      };
      setTitle(version.title);
      applyExternalContent(version.content);

      const saveResult = await performSave({
        manual: false,
        forceSnapshot: true,
        silentErrorToast: true,
      });

      if (!saveResult.ok) {
        flushLocalDraft();
        showToast(t('editor:versions.restoreCloudSaveError'), 'error');
        return false;
      }

      showToast(t('editor:versions.restoredToast'));
      return true;
    } finally {
      setOperationLocked(false);
    }
  }

  async function handleImportMarkdown(payload: {
    destination: ImportDestination;
    title: string;
    content: string;
  }): Promise<boolean> {
    if (!userId || !docRef.current) return false;
    if (payload.destination === 'new') {
      try {
        const created = await createDocument(userId, {
          title: payload.title,
          content: payload.content,
          folderId: latestValuesRef.current.folderId,
        });
        bumpDataVersion();
        showToast(t('export:import.createdToast'));
        navigate(`/documents/${created.id}`, {
          state: { startInEditMode: true },
        });
        return true;
      } catch (error) {
        showToast(
          t(`errors:${mapToErrorCode(error, 'document_save')}`),
          'error'
        );
        return false;
      }
    }

    // Replace current document (wait for pending saves and take safety snapshot first)
    setOperationLocked(true);
    try {
      await waitForPendingSaves();

      const activeDoc = docRef.current;
      if (!activeDoc || activeDoc.deleted_at) return false;

      const beforeContent = getLatestContent();
      const before = latestValuesRef.current;
      try {
        await saveDocumentVersionSnapshot(
          userId,
          activeDoc.id,
          before.title,
          beforeContent
        );
      } catch {
        showToast(t('export:import.replaceSnapshotError'), 'error');
        return false;
      }

      latestValuesRef.current = {
        title: payload.title,
        content: payload.content,
        folderId: before.folderId,
      };
      setTitle(payload.title);
      applyExternalContent(payload.content);

      const saveResult = await performSave({
        manual: false,
        forceSnapshot: true,
        silentErrorToast: true,
      });

      if (!saveResult.ok) {
        flushLocalDraft();
        showToast(t('export:import.replaceCloudSaveError'), 'error');
        return false;
      }

      setPreferredMode('SPLIT');
      showToast(t('export:import.replacedToast'));
      return true;
    } finally {
      setOperationLocked(false);
    }
  }

  function handleExportMarkdown() {
    try {
      exportDocumentAsMarkdown(
        title,
        getLatestContent(),
        t('export:markdown.defaultFilename')
      );
      showToast(t('export:markdown.exportedToast'));
    } catch {
      showToast(t('export:markdown.exportFailed'), 'error');
    }
  }

  function handleExportPdf() {
    const activeDoc = docRef.current;
    if (!activeDoc) return;
    const latestContent = getLatestContent();
    const latest = latestValuesRef.current;
    const currentTagNames = activeDoc.tag_ids
      .map((tagId) => tagMap.get(tagId)?.name)
      .filter((name): name is string => Boolean(name));

    setPrintSnapshot({
      title: latest.title.trim() || t('documents:untitled'),
      html: renderSafeMarkdown(latestContent, { expandDetails: true }),
      tagNames: currentTagNames,
      exportedAt: new Date().toISOString(),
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
      await preparePrintSheetForPdf({ selector: '.lk-print-sheet' });
      if (cancelled) return;
      window.addEventListener('afterprint', cleanup);
      fallbackTimer = window.setTimeout(cleanup, PRINT_CLEANUP_FALLBACK_MS);
      try {
        printDocumentAsPdf(
          printSnapshot.title,
          tRef.current('export:markdown.defaultFilename')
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
        { ...doc, title, content: getLatestContent(), folder_id: folderId },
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
      setPendingLeaveAction(() => () => navigate(backUrl));
    }
  }

  if (loading) {
    return (
      <AppPage fullBleed>
        <div className="flex min-h-[45vh] items-center justify-center">
          <div className="flex items-center gap-2.5 text-sm text-ink-muted">
            <Loader2
              className="h-5 w-5 animate-spin text-accent"
              aria-hidden="true"
            />
            <span>{t('common:loading')}</span>
          </div>
        </div>
      </AppPage>
    );
  }

  if (notFound || !doc) {
    return (
      <AppPage>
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
      </AppPage>
    );
  }

  const docTags = doc.tag_ids
    .map((tagId) => tagMap.get(tagId))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  const { words, chars } = editorStats;
  const displayTitle = title.trim() || t('documents:untitled');

  function handleTitleChange(nextTitle: string) {
    setTitle(nextTitle);
    latestValuesRef.current.title = nextTitle;
    const dirty = recomputeDirty(nextTitle, undefined, undefined);
    if (dirty) {
      scheduleLocalDraft();
      scheduleAutosave();
    } else if (saveStateRef.current === 'unsaved') {
      setSaveState('saved');
    }
  }

  function handleFolderChange(nextFolderId: string | null) {
    if (nextFolderId === folderId) return;
    setFolderId(nextFolderId);
    latestValuesRef.current.folderId = nextFolderId;
    const dirty = recomputeDirty(undefined, nextFolderId, undefined);
    if (dirty) {
      scheduleLocalDraft();
      scheduleAutosave();
    } else if (saveStateRef.current === 'unsaved') {
      setSaveState('saved');
    }
    const destinationName = nextFolderId
      ? folders.find((item) => item.id === nextFolderId)?.name
      : null;
    showToast(
      destinationName
        ? t('documents:toasts.movedToFolder', { destination: destinationName })
        : t('documents:toasts.movedToRoot')
    );
  }

  return (
    <AppPage fullBleed>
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
            {!isTrashed && (
              <SaveStatus
                state={saveState}
                isOnline={isOnline}
                onRetry={() => void performSave({ manual: true })}
              />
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
                  className="inline-flex items-center gap-1.5 rounded-lg bg-danger px-3.5 py-1.5 text-xs font-medium text-danger-fg hover:opacity-90 sm:text-sm"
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
                  className="inline-flex h-8 min-w-25 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-accent px-2.5 text-xs font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50 sm:h-9 sm:min-w-28 sm:px-3.5 sm:text-sm"
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  <SaveActionLabel
                    saving={saveState === 'saving'}
                    savingLabel={t('editor:actions.saving')}
                    idleLabel={t('editor:actions.save')}
                  />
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

        {/* Offline Local Draft Mode Banner */}
        {!isTrashed && offlineDraftSavedAt && (
          <div
            role="status"
            className="mx-2 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/40 bg-warning-soft px-3 py-2 text-xs text-ink sm:mx-0 sm:px-4 sm:py-2.5 sm:text-sm"
          >
            <div className="flex min-w-0 items-start gap-2.5">
              <WifiOff
                className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="font-semibold text-ink">
                  {t('editor:draft.offlineModeTitle')}
                </p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {t('editor:draft.offlineModeDescription', {
                    time: formatDateTime(offlineDraftSavedAt, activeLanguage),
                  })}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={reconnectingOffline}
              onClick={() => void handleReconnectOfflineDraft()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${reconnectingOffline ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>
                {reconnectingOffline
                  ? t('editor:draft.reconnectingButton')
                  : t('editor:draft.reconnectButton')}
              </span>
            </button>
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
            disabled={isTrashed || operationLocked}
            maxLength={DOCUMENT_TITLE_MAX_LENGTH}
            value={title}
            onChange={(event) =>
              handleTitleChange(
                limitLabelInput(event.target.value, title, DOCUMENT_TITLE_MAX_LENGTH)
              )
            }
            placeholder={t('documents:editor.titlePlaceholder')}
            aria-label={t('documents:editor.titleAriaLabel')}
            className="w-full shrink-0 rounded-lg border-none bg-transparent px-1.5 -mx-1.5 font-serif text-lg font-semibold tracking-tight text-ink placeholder:text-ink-muted/50 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-70 sm:text-2xl"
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
                  onChange={(event) => handleFolderChange(event.target.value || null)}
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
              className="inline-flex items-center rounded-xl border border-border bg-paper p-0.5"
            >
              <button
                type="button"
                aria-pressed={effectiveMode === 'RAW'}
                onClick={() => handleSelectMode('RAW')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  effectiveMode === 'RAW'
                    ? 'bg-accent text-white shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Code2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t('editor:modes.raw')}</span>
              </button>

              {isDesktop && (
                <button
                  type="button"
                  aria-pressed={effectiveMode === 'SPLIT'}
                  onClick={() => handleSelectMode('SPLIT')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    effectiveMode === 'SPLIT'
                      ? 'bg-accent text-white shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Columns2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t('editor:modes.split')}</span>
                </button>
              )}

              <button
                type="button"
                aria-pressed={effectiveMode === 'PREVIEW'}
                onClick={() => handleSelectMode('PREVIEW')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  effectiveMode === 'PREVIEW'
                    ? 'bg-accent text-white shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t('editor:modes.preview')}</span>
              </button>
            </div>
          </div>

          {/* Formatting Toolbar (shown when editing in RAW or SPLIT) */}
          {!isTrashed && effectiveMode !== 'PREVIEW' && (
            <div className="mt-1.5 shrink-0 sm:mt-2">
              <EditorToolbar
                onAction={handleToolbarAction}
                disabled={isTrashed}
                showScrollSync={effectiveMode === 'SPLIT'}
                scrollSyncEnabled={scrollSyncEnabled}
                onToggleScrollSync={handleToggleScrollSync}
              />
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
                initialValue={contentRef.current}
                onDocChange={handleEditorDocChange}
                onScroll={handleEditorScroll}
                onManualSave={handleManualSave}
                readOnly={isTrashed || operationLocked}
                className="h-full min-h-0"
              />
            </div>

            {effectiveMode !== 'RAW' && (
              <div
                ref={previewScrollRef}
                onScroll={handlePreviewScroll}
                className="h-full min-h-0 min-w-0 overflow-y-auto rounded-lg border border-border/80 bg-paper/45 p-3.5 sm:rounded-xl sm:p-6"
              >
                <MarkdownPreview
                  content={previewContent}
                  includeSourceLines={
                    effectiveMode === 'SPLIT' && scrollSyncEnabled
                  }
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

      {/* On-demand Print / PDF Export Sheet (mounted only while printing) */}
      {printSnapshot && (
        <section className="lk-print-sheet" lang={activeLanguage}>
          <header className="lk-print-header">
            <h1 className="lk-print-title">{printSnapshot.title}</h1>
            <div className="lk-print-meta">
              <span>
                {t('export:pdf.updatedAt', {
                  date: formatDateTime(
                    printSnapshot.exportedAt,
                    activeLanguage
                  ),
                })}
              </span>
              {printSnapshot.tagNames.length > 0 && (
                <span>· {printSnapshot.tagNames.join(', ')}</span>
              )}
            </div>
          </header>
          <div
            className="lk-markdown-preview"
            dangerouslySetInnerHTML={{ __html: printSnapshot.html }}
          />
          <footer className="lk-print-footer">
            <span>{t('export:pdf.exportedFrom')}</span>
            <span>{printSnapshot.title}</span>
          </footer>
        </section>
      )}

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
        currentContent={historyModalOpen ? getLatestContent() : ''}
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
        open={Boolean(pendingLeaveAction)}
        title={t('editor:leaveDialog.title')}
        description={t('editor:leaveDialog.description')}
        confirmLabel={t('editor:leaveDialog.confirm')}
        cancelLabel={t('editor:leaveDialog.cancel')}
        destructive
        onConfirm={() => {
          const action = pendingLeaveAction;
          setPendingLeaveAction(null);
          action?.();
        }}
        onClose={() => setPendingLeaveAction(null)}
      />
    </AppPage>
  );
}
