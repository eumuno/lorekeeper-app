// Author: EuMuno (@eumuno)

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDownAZ,
  ArrowUpAZ,
  ChevronRight,
  Copy,
  FilePlus2,
  FileText,
  FileUp,
  Folder as FolderIcon,
  FolderInput,
  FolderPlus,
  LayoutGrid,
  List,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
  Tag as TagIcon,
  Trash2,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { ImportMarkdownModal } from '../components/editor/ImportMarkdownModal';
import {
  DocumentTagsModal,
  MoveDocumentModal,
  RenameDocumentModal,
} from '../components/library/DocumentActionModals';
import { FolderModal } from '../components/library/FolderModal';
import { TagManagerModal } from '../components/library/TagManagerModal';
import { LibrarySkeleton } from '../components/library/LibrarySkeleton';
import { useAuth } from '../contexts/AuthContext';
import { useLibrary } from '../contexts/LibraryContext';
import { useToast } from '../contexts/ToastContext';
import { getActiveLanguage } from '../i18n';
import {
  createDocument,
  duplicateDocument,
  emptyTrash,
  listDocuments,
  moveDocumentToFolder,
  permanentlyDeleteDocument,
  restoreDocument,
  softDeleteDocument,
  toggleDocumentFavorite,
  updateDocument,
} from '../services/documentService';
import { getFolderBreadcrumb } from '../services/folderService';
import { setDocumentTags } from '../services/tagService';
import {
  TAG_COLOR_SWATCHES,
  type DocumentSortField,
  type DocumentViewMode,
  type DocumentWithTags,
  type SortDirection,
} from '../types/library';
import { mapToErrorCode } from '../utils/errorMapper';
import {
  compareLocalized,
  extractMarkdownExcerpt,
  formatDateTime,
  formatNumber,
  formatRelativeTime,
  matchesSearch,
} from '../utils/formatters';

const VIEW_MODE_KEY = 'lorekeeper_documents_view_mode';

export function DocumentsPage() {
  const { t } = useTranslation(['documents', 'export', 'common', 'errors']);
  const { user } = useAuth();
  const { folders, tags, dataVersion, bumpDataVersion } = useLibrary();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeLanguage = getActiveLanguage();

  const viewParam = searchParams.get('view');
  const filterParam = searchParams.get('filter');
  const isTrashView = viewParam === 'trash' || filterParam === 'trash';
  const activeFilter: 'all' | 'favorites' =
    !isTrashView && filterParam === 'favorites' ? 'favorites' : 'all';
  const activeFolderId = isTrashView ? null : searchParams.get('folder') || null;
  const activeTagId = searchParams.get('tag') || null;
  const searchQuery = searchParams.get('q') || '';
  const userId = user?.id ?? null;

  const hasLoadedRef = useRef(false);
  const fetchSeqRef = useRef(0);
  const selfBumpsRef = useRef(0);

  const [documents, setDocuments] = useState<DocumentWithTags[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [creatingDoc, setCreatingDoc] = useState(false);

  const [sortField, setSortField] = useState<DocumentSortField>('updated_at');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [viewMode, setViewMode] = useState<DocumentViewMode>(() => {
    try {
      return window.localStorage.getItem(VIEW_MODE_KEY) === 'list'
        ? 'list'
        : 'grid';
    } catch {
      return 'grid';
    }
  });

  // Modals
  const [renamingDoc, setRenamingDoc] = useState<DocumentWithTags | null>(null);
  const [movingDoc, setMovingDoc] = useState<DocumentWithTags | null>(null);
  const [taggingDoc, setTaggingDoc] = useState<DocumentWithTags | null>(null);
  const [permanentDeleteDoc, setPermanentDeleteDoc] =
    useState<DocumentWithTags | null>(null);
  const [permanentDeleteBusy, setPermanentDeleteBusy] = useState(false);
  const [emptyTrashConfirmOpen, setEmptyTrashConfirmOpen] = useState(false);
  const [emptyTrashBusy, setEmptyTrashBusy] = useState(false);
  const [subfolderModalOpen, setSubfolderModalOpen] = useState(false);
  const [tagManagerOpen, setTagManagerOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const folderMap = useMemo(
    () => new Map(folders.map((folder) => [folder.id, folder])),
    [folders]
  );
  const tagMap = useMemo(
    () => new Map(tags.map((tag) => [tag.id, tag])),
    [tags]
  );

  const bumpFromSelf = useCallback(() => {
    selfBumpsRef.current += 1;
    bumpDataVersion();
  }, [bumpDataVersion]);

  const loadDocuments = useCallback(
    async () => {
      if (!userId) return;
      const seq = ++fetchSeqRef.current;
      setLoading(true);
      setErrorCode(null);
      try {
        const list = await listDocuments(userId);
        if (seq !== fetchSeqRef.current) return;
        setDocuments(list);
        hasLoadedRef.current = true;
      } catch (error) {
        if (seq !== fetchSeqRef.current) return;
        setErrorCode(mapToErrorCode(error, 'document_load'));
      } finally {
        if (seq === fetchSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [userId]
  );

  useEffect(() => {
    if (hasLoadedRef.current && selfBumpsRef.current > 0) {
      selfBumpsRef.current -= 1;
      return;
    }
    void loadDocuments();
  }, [loadDocuments, dataVersion]);

  function updateSearchParam(key: string, value: string | null) {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    setSearchParams(next, { replace: true });
  }

  function selectFilterTab(nextFilter: 'all' | 'favorites') {
    const next = new URLSearchParams(searchParams);
    next.delete('view');
    if (nextFilter === 'all') {
      next.delete('filter');
    } else {
      next.set('filter', nextFilter);
    }
    setSearchParams(next, { replace: true });
  }

  function clearAllFilters() {
    if (isTrashView) {
      setSearchParams({ view: 'trash' }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  }

  function handleViewModeChange(next: DocumentViewMode) {
    setViewMode(next);
    try {
      window.localStorage.setItem(VIEW_MODE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }

  // Counts for tabs (scoped to active folder when inside a folder/subfolder)
  const tabCounts = useMemo(() => {
    let all = 0;
    let favorites = 0;
    let trash = 0;
    for (const doc of documents) {
      if (doc.deleted_at) {
        trash += 1;
      } else {
        if (activeFolderId && doc.folder_id !== activeFolderId) {
          continue;
        }
        all += 1;
        if (doc.is_favorite) favorites += 1;
      }
    }
    return { all, favorites, trash };
  }, [documents, activeFolderId]);

  // Subfolders of the currently selected folder
  const childFolders = useMemo(() => {
    if (isTrashView) return [];
    return folders
      .filter((f) => f.parent_id === activeFolderId)
      .sort((a, b) => compareLocalized(a.name, b.name, activeLanguage));
  }, [folders, activeFolderId, isTrashView, activeLanguage]);

  const breadcrumb = useMemo(
    () => getFolderBreadcrumb(folders, activeFolderId),
    [folders, activeFolderId]
  );

  const sortedTags = useMemo(
    () =>
      [...tags].sort((a, b) => compareLocalized(a.name, b.name, activeLanguage)),
    [tags, activeLanguage]
  );

  // Filtered and sorted documents
  const visibleDocuments = useMemo(() => {
    const filtered = documents.filter((doc) => {
      if (isTrashView) {
        if (!doc.deleted_at) return false;
      } else {
        if (doc.deleted_at) return false;
        if (activeFilter === 'favorites' && !doc.is_favorite) return false;
        if (activeFolderId && doc.folder_id !== activeFolderId) return false;
      }

      if (activeTagId && !doc.tag_ids.includes(activeTagId)) {
        return false;
      }

      if (searchQuery.trim()) {
        const titleOrFallback = doc.title || t('documents:untitled');
        const combined = `${titleOrFallback} ${doc.content}`;
        if (!matchesSearch(combined, searchQuery)) {
          return false;
        }
      }

      return true;
    });

    filtered.sort((a, b) => {
      let comparison = 0;
      if (sortField === 'title') {
        const titleA = a.title.trim() || t('documents:untitled');
        const titleB = b.title.trim() || t('documents:untitled');
        comparison = compareLocalized(titleA, titleB, activeLanguage);
      } else if (sortField === 'created_at') {
        comparison =
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      } else {
        comparison =
          new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime();
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });

    return filtered;
  }, [
    documents,
    isTrashView,
    activeFilter,
    activeFolderId,
    activeTagId,
    searchQuery,
    sortField,
    sortDirection,
    activeLanguage,
    t,
  ]);

  // CRUD handlers
  async function handleNewDocument() {
    if (!user || creatingDoc) return;
    setCreatingDoc(true);
    try {
      const created = await createDocument(user.id, {
        folderId: isTrashView ? null : activeFolderId,
        tagIds: activeTagId ? [activeTagId] : [],
      });
      bumpFromSelf();
      showToast(t('documents:toasts.created'));
      navigate(`/documents/${created.id}`, {
        state: { startInEditMode: true },
      });
    } catch (error) {
      showToast(t(`errors:${mapToErrorCode(error, 'document_save')}`), 'error');
    } finally {
      setCreatingDoc(false);
    }
  }

  async function handleToggleFavorite(doc: DocumentWithTags) {
    if (!user) return;
    const nextVal = !doc.is_favorite;
    setDocuments((prev) =>
      prev.map((item) =>
        item.id === doc.id ? { ...item, is_favorite: nextVal } : item
      )
    );
    try {
      await toggleDocumentFavorite(user.id, doc.id, nextVal);
      bumpFromSelf();
      showToast(
        nextVal
          ? t('documents:toasts.favorited')
          : t('documents:toasts.unfavorited')
      );
    } catch (error) {
      setDocuments((prev) =>
        prev.map((item) =>
          item.id === doc.id ? { ...item, is_favorite: !nextVal } : item
        )
      );
      showToast(t(`errors:${mapToErrorCode(error, 'document_save')}`), 'error');
    }
  }

  async function handleRename(documentId: string, newTitle: string) {
    if (!user) return;
    const updated = await updateDocument(user.id, documentId, {
      title: newTitle,
    });
    setDocuments((prev) =>
      prev.map((item) =>
        item.id === documentId
          ? { ...item, title: updated.title, updated_at: updated.updated_at }
          : item
      )
    );
    bumpFromSelf();
    showToast(t('documents:toasts.renamed'));
  }

  async function handleDuplicate(doc: DocumentWithTags) {
    if (!user) return;
    try {
      const baseTitle = doc.title.trim() || t('documents:untitled');
      const created = await duplicateDocument(user.id, doc, baseTitle, {
        firstCopy: (base) => t('documents:copyTitle', { title: base }),
        numberedCopy: (base, count) =>
          t('documents:copyTitleNumbered', { title: base, count }),
      });
      setDocuments((prev) => [created, ...prev]);
      bumpFromSelf();
      showToast(t('documents:toasts.duplicated'));
    } catch (error) {
      showToast(t(`errors:${mapToErrorCode(error, 'document_save')}`), 'error');
    }
  }

  async function handleMove(documentId: string, folderId: string | null) {
    if (!user) return;
    const updated = await moveDocumentToFolder(user.id, documentId, folderId);
    setDocuments((prev) =>
      prev.map((item) =>
        item.id === documentId
          ? {
              ...item,
              folder_id: updated.folder_id,
              updated_at: updated.updated_at,
            }
          : item
      )
    );
    bumpFromSelf();
    const destinationName = folderId ? folderMap.get(folderId)?.name : null;
    showToast(
      destinationName
        ? t('documents:toasts.movedToFolder', { destination: destinationName })
        : t('documents:toasts.movedToRoot')
    );
  }

  async function handleSaveTags(documentId: string, nextTagIds: string[]) {
    if (!user) return;
    const saved = await setDocumentTags(user.id, documentId, nextTagIds);
    setDocuments((prev) =>
      prev.map((item) =>
        item.id === documentId ? { ...item, tag_ids: saved } : item
      )
    );
    bumpFromSelf();
    showToast(t('documents:tags.documentTagsUpdatedToast'));
  }

  async function handleSoftDelete(doc: DocumentWithTags) {
    if (!user) return;
    try {
      const updated = await softDeleteDocument(user.id, doc.id);
      setDocuments((prev) =>
        prev.map((item) =>
          item.id === doc.id
            ? { ...item, deleted_at: updated.deleted_at }
            : item
        )
      );
      bumpFromSelf();
      showToast(t('documents:toasts.trashed'));
    } catch (error) {
      showToast(t(`errors:${mapToErrorCode(error, 'document_delete')}`), 'error');
    }
  }

  async function handleRestore(doc: DocumentWithTags) {
    if (!user) return;
    try {
      const restored = await restoreDocument(user.id, doc.id);
      setDocuments((prev) =>
        prev.map((item) =>
          item.id === doc.id
            ? { ...item, deleted_at: null, folder_id: restored.folder_id }
            : item
        )
      );
      bumpFromSelf();
      showToast(t('documents:toasts.restored'));
    } catch (error) {
      showToast(t(`errors:${mapToErrorCode(error, 'document_save')}`), 'error');
    }
  }

  async function handleConfirmPermanentDelete() {
    if (!user || !permanentDeleteDoc) return;
    setPermanentDeleteBusy(true);
    try {
      await permanentlyDeleteDocument(user.id, permanentDeleteDoc.id);
      setDocuments((prev) =>
        prev.filter((item) => item.id !== permanentDeleteDoc.id)
      );
      setPermanentDeleteDoc(null);
      bumpFromSelf();
      showToast(t('documents:toasts.deletedPermanently'));
    } catch (error) {
      showToast(t(`errors:${mapToErrorCode(error, 'document_delete')}`), 'error');
    } finally {
      setPermanentDeleteBusy(false);
    }
  }

  async function handleConfirmEmptyTrash() {
    if (!user) return;
    setEmptyTrashBusy(true);
    try {
      await emptyTrash(user.id);
      setDocuments((prev) => prev.filter((item) => !item.deleted_at));
      setEmptyTrashConfirmOpen(false);
      bumpFromSelf();
      showToast(t('documents:toasts.trashEmptied'));
    } catch (error) {
      showToast(t(`errors:${mapToErrorCode(error, 'document_delete')}`), 'error');
    } finally {
      setEmptyTrashBusy(false);
    }
  }

  const activeFolder = activeFolderId ? folderMap.get(activeFolderId) : null;
  const activeTag = activeTagId ? tagMap.get(activeTagId) : null;
  const hasActiveFilters = Boolean(
    activeFolderId || activeTagId || searchQuery.trim()
  );
  const initialLoading = loading && !hasLoadedRef.current;
  const showEmptyCreateButton =
    !initialLoading &&
    visibleDocuments.length === 0 &&
    !isTrashView &&
    !searchQuery.trim() &&
    !activeTagId;

  // Determine empty state text
  let emptyTitle = t('documents:empty.allTitle');
  let emptyDescription = t('documents:empty.allDescription');
  if (searchQuery.trim() || activeTagId) {
    emptyTitle = t('documents:empty.searchTitle');
    emptyDescription = t('documents:empty.searchDescription');
  } else if (isTrashView) {
    emptyTitle = t('documents:empty.trashTitle');
    emptyDescription = t('documents:empty.trashDescription');
  } else if (activeFilter === 'favorites') {
    emptyTitle = t('documents:empty.favoritesTitle');
    emptyDescription = t('documents:empty.favoritesDescription');
  } else if (activeFolderId) {
    emptyTitle = t('documents:empty.folderTitle');
    emptyDescription = t('documents:empty.folderDescription');
  }

  return (
    <>
      <div className="space-y-6">
        {/* Page Header */}
        <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 space-y-1">
            <h1
              title={activeFolder?.name}
              className="line-clamp-2 font-serif text-2xl font-semibold tracking-tight text-ink [overflow-wrap:anywhere] sm:text-3xl"
            >
              {isTrashView
                ? t('documents:filters.trash')
                : activeFolder
                  ? activeFolder.name
                  : activeFilter === 'favorites'
                    ? t('documents:filters.favorites')
                    : t('documents:title')}
            </h1>
            <p className={initialLoading ? 'invisible text-sm' : 'text-sm text-ink-muted'}>
              {t('documents:count', { count: visibleDocuments.length })}
              {activeTag ? ` · #${activeTag.name}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isTrashView ? (
              <button
                disabled={tabCounts.trash === 0 || emptyTrashBusy}
                type="button"
                onClick={() => setEmptyTrashConfirmOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-danger px-3.5 py-2 text-xs font-medium text-danger-fg transition-opacity hover:opacity-90 disabled:opacity-50 sm:px-4 sm:text-sm"
              >
                <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t('documents:actions.emptyTrash')}</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setImportModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface-muted sm:px-3.5 sm:text-sm"
                >
                  <FileUp
                    className="h-4 w-4 shrink-0 text-accent"
                    aria-hidden="true"
                  />
                  <span>{t('export:menu.importMarkdown')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSubfolderModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface-muted sm:px-3.5 sm:text-sm"
                >
                  <FolderPlus
                    className="h-4 w-4 shrink-0 text-accent"
                    aria-hidden="true"
                  />
                  <span>
                    {activeFolderId
                      ? t('documents:actions.newSubfolder')
                      : t('documents:actions.newFolder')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTagManagerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface-muted sm:px-3.5 sm:text-sm"
                >
                  <TagIcon
                    className="h-4 w-4 shrink-0 text-accent"
                    aria-hidden="true"
                  />
                  <span>{t('documents:actions.manageTags')}</span>
                </button>
                {!showEmptyCreateButton && (
                  <button
                    type="button"
                    disabled={creatingDoc}
                    onClick={() => void handleNewDocument()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60 sm:px-4 sm:text-sm"
                  >
                    <FilePlus2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t('documents:actions.newDocument')}</span>
                  </button>
                )}
              </>
            )}
          </div>
        </section>

        {/* Folder Breadcrumb */}
        {activeFolderId && !isTrashView && (
          <nav
            aria-label={t('documents:folders.sectionTitle')}
            className="flex flex-wrap items-center gap-1 text-xs font-medium text-ink-muted"
          >
            <button
              type="button"
              onClick={() => updateSearchParam('folder', null)}
              className="rounded px-1.5 py-0.5 hover:bg-surface-muted hover:text-ink"
            >
              {t('documents:filters.allFolders')}
            </button>
            {breadcrumb.map((crumb, idx) => {
              const isLast = idx === breadcrumb.length - 1;
              return (
                <span key={crumb.id} className="inline-flex items-center gap-1">
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  {isLast ? (
                    <span className="px-1 text-ink">{crumb.name}</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => updateSearchParam('folder', crumb.id)}
                      className="rounded px-1.5 py-0.5 hover:bg-surface-muted hover:text-ink"
                    >
                      {crumb.name}
                    </button>
                  )}
                </span>
              );
            })}
          </nav>
        )}

        {/* Filter Tabs + Toolbar */}
        <section className="space-y-3 rounded-2xl border border-border bg-surface p-3.5 shadow-xs sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {isTrashView ? (
              <div className="inline-flex items-center gap-2 text-xs font-medium text-ink-muted sm:text-sm">
                <Trash2 className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                <span>
                  {t('documents:count', { count: tabCounts.trash })}
                </span>
              </div>
            ) : (
              /* Tabs: All / Favorites (scoped to active folder when browsing a folder) */
              <div
                role="tablist"
                aria-label={t('documents:title')}
                className="inline-flex max-w-full flex-wrap gap-1 rounded-xl bg-paper p-1"
              >
                {(
                  [
                    {
                      id: 'all' as const,
                      label: t('documents:filters.all'),
                      count: tabCounts.all,
                    },
                    {
                      id: 'favorites' as const,
                      label: t('documents:filters.favorites'),
                      count: tabCounts.favorites,
                    },
                  ]
                ).map((tab) => {
                  const isSelected = activeFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => selectFilterTab(tab.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 sm:text-sm ${
                        isSelected
                          ? 'bg-surface text-ink shadow-xs'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className="rounded-full bg-surface-muted px-1.5 py-0.5 text-[11px] text-ink-muted">
                        {formatNumber(tab.count, activeLanguage)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* View mode toggle */}
            <div className="inline-flex shrink-0 items-center rounded-lg border border-border bg-paper p-0.5">
              <button
                type="button"
                onClick={() => handleViewModeChange('grid')}
                aria-label={t('documents:view.grid')}
                title={t('documents:view.grid')}
                aria-pressed={viewMode === 'grid'}
                className={`inline-flex items-center justify-center rounded-md p-1.5 transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-surface text-accent shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <LayoutGrid className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => handleViewModeChange('list')}
                aria-label={t('documents:view.list')}
                title={t('documents:view.list')}
                aria-pressed={viewMode === 'list'}
                className={`inline-flex items-center justify-center rounded-md p-1.5 transition-colors ${
                  viewMode === 'list'
                    ? 'bg-surface text-accent shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <List className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Search + Tag filter + Sort controls */}
          <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) =>
                  updateSearchParam('q', event.target.value || null)
                }
                placeholder={t('documents:filters.searchPlaceholder')}
                aria-label={t('documents:filters.searchAriaLabel')}
                className="h-9 w-full rounded-lg border border-border bg-paper pr-8 pl-9 text-sm text-ink placeholder:text-ink-muted/75 focus:border-accent focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => updateSearchParam('q', null)}
                  aria-label={t('documents:filters.clearSearch')}
                  className="absolute top-1/2 right-2 inline-flex -translate-y-1/2 items-center justify-center rounded p-0.5 text-ink-muted hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <select
                aria-label={t('documents:filters.filterByTag')}
                value={activeTagId ?? ''}
                onChange={(event) =>
                  updateSearchParam('tag', event.target.value || null)
                }
                className="h-9 min-w-0 w-full rounded-lg border border-border bg-paper px-2.5 text-xs font-medium text-ink focus:border-accent focus:outline-none sm:w-auto sm:text-sm"
              >
                <option value="">{t('documents:filters.allTags')}</option>
                {sortedTags.map((tag) => (
                  <option key={tag.id} value={tag.id}>
                    {tag.name}
                  </option>
                ))}
              </select>

              <div className="flex min-w-0 items-center gap-1.5">
                <select
                  aria-label={t('documents:sort.label')}
                  value={sortField}
                  onChange={(event) =>
                    setSortField(event.target.value as DocumentSortField)
                  }
                  className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-paper px-2.5 text-xs font-medium text-ink focus:border-accent focus:outline-none sm:flex-none sm:text-sm"
                >
                  <option value="updated_at">
                    {t('documents:sort.updatedAt')}
                  </option>
                  <option value="created_at">
                    {t('documents:sort.createdAt')}
                  </option>
                  <option value="title">{t('documents:sort.title')}</option>
                </select>

                <button
                  type="button"
                  onClick={() =>
                    setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'))
                  }
                  aria-label={
                    sortDirection === 'asc'
                      ? t('documents:sort.ascending')
                      : t('documents:sort.descending')
                  }
                  title={
                    sortDirection === 'asc'
                      ? t('documents:sort.ascending')
                      : t('documents:sort.descending')
                  }
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-paper text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
                >
                  {sortDirection === 'asc' ? (
                    <ArrowUpAZ className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <ArrowDownAZ className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="col-span-2 inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-ink-muted hover:bg-surface-muted hover:text-ink sm:col-span-1"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('documents:filters.clearFilters')}</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Subfolders strip (when browsing All or a Folder) */}
        {!isTrashView &&
          activeFilter === 'all' &&
          !searchQuery.trim() &&
          !activeTagId &&
          childFolders.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                {activeFolderId
                  ? t('documents:folders.subfoldersHeading')
                  : t('documents:folders.sectionTitle')}
              </h2>
              <div className="flex flex-wrap gap-2">
                {childFolders.map((folder) => (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => updateSearchParam('folder', folder.id)}
                    className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm font-medium text-ink shadow-xs transition-colors hover:border-accent/50 hover:bg-accent-soft/40"
                  >
                    <FolderIcon
                      className="h-4 w-4 text-accent"
                      aria-hidden="true"
                    />
                    <span>{folder.name}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

        {/* Error banner */}
        {errorCode && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-ink"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle
                className="h-4 w-4 shrink-0 text-danger"
                aria-hidden="true"
              />
              <span>{t(`errors:${errorCode}` as 'errors:unknown_error')}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadDocuments()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('common:actions.continue')}</span>
            </button>
          </div>
        )}

        {/* Collection results */}
        {initialLoading ? (
          <LibrarySkeleton viewMode={viewMode} />
        ) : visibleDocuments.length === 0 ? (
          <div aria-busy={loading} className="lk-library-results relative rounded-2xl border border-dashed border-border bg-surface/60 px-6 py-14 text-center">
            <FileText
              className="mx-auto h-9 w-9 text-ink-muted/60"
              aria-hidden="true"
            />
            <h2 className="mt-3 font-serif text-lg font-semibold text-ink">
              {emptyTitle}
            </h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-ink-muted">
              {emptyDescription}
            </p>
            {showEmptyCreateButton && (
              <button
                type="button"
                disabled={creatingDoc}
                onClick={() => void handleNewDocument()}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-60"
              >
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                <span>{t('documents:actions.newDocument')}</span>
              </button>
            )}
          </div>
        ) : viewMode === 'grid' ? (
          <div aria-busy={loading} className="lk-library-results relative grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleDocuments.map((doc) => {
              const displayTitle = doc.title.trim() || t('documents:untitled');
              const excerpt = extractMarkdownExcerpt(doc.content, 130);
              const folder = doc.folder_id ? folderMap.get(doc.folder_id) : null;
              const docTags = doc.tag_ids
                .map((id) => tagMap.get(id))
                .filter((item): item is NonNullable<typeof item> => Boolean(item));
              const isTrashed = Boolean(doc.deleted_at);

              return (
                <article
                  key={doc.id}
                  className="lk-card group flex flex-col justify-between rounded-2xl border border-border bg-surface p-4 shadow-xs hover:border-accent/50 hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        to={`/documents/${doc.id}`}
                        title={displayTitle}
                        className="min-w-0 flex-1 font-serif text-lg font-semibold leading-snug text-ink transition-colors hover:text-accent"
                      >
                        <span className="line-clamp-2 h-[2lh] [overflow-wrap:anywhere]">{displayTitle}</span>
                      </Link>

                      {!isTrashed && (
                        <button
                          type="button"
                          onClick={() => void handleToggleFavorite(doc)}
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
                          className="inline-flex shrink-0 items-center justify-center rounded-lg p-1 text-ink-muted transition-colors hover:bg-surface-muted hover:text-warning"
                        >
                          <Star
                            className={`h-4 w-4 ${
                              doc.is_favorite
                                ? 'fill-warning text-warning'
                                : ''
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                      )}
                    </div>

                    <Link
                      to={`/documents/${doc.id}`}
                      className="mt-2 block text-xs leading-relaxed text-ink-muted"
                    >
                      <p className="line-clamp-3">
                        {excerpt || t('documents:empty.noContent')}
                      </p>
                    </Link>

                    {/* Folder & Tags */}
                    {(folder || docTags.length > 0) && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {folder && (
                          <button
                            type="button"
                            onClick={() => updateSearchParam('folder', folder.id)}
                            className="inline-flex max-w-[140px] items-center gap-1 rounded-md bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-ink-muted hover:text-ink"
                          >
                            <FolderIcon
                              className="h-3 w-3 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="truncate">{folder.name}</span>
                          </button>
                        )}
                        {docTags.map((tag) => {
                          const tagColor = tag.color ?? TAG_COLOR_SWATCHES[0];
                          return (
                            <button
                              key={tag.id}
                              type="button"
                              onClick={() => updateSearchParam('tag', tag.id)}
                              style={{
                                borderColor: `${tagColor}55`,
                                backgroundColor: `${tagColor}1A`,
                              }}
                              className="inline-flex max-w-[135px] items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium text-ink transition-opacity hover:opacity-85"
                            >
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: tagColor }}
                                aria-hidden="true"
                              />
                              <span className="truncate">{tag.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Footer: timestamp + action buttons */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
                    <span
                      className="truncate text-[11px] text-ink-muted"
                      title={formatDateTime(
                        isTrashed && doc.deleted_at
                          ? doc.deleted_at
                          : doc.updated_at,
                        activeLanguage
                      )}
                    >
                      {isTrashed && doc.deleted_at
                        ? t('documents:meta.deleted', {
                            time: formatRelativeTime(
                              doc.deleted_at,
                              activeLanguage
                            ),
                          })
                        : t('documents:meta.updated', {
                            time: formatRelativeTime(
                              doc.updated_at,
                              activeLanguage
                            ),
                          })}
                    </span>

                    <div className="flex shrink-0 items-center gap-0.5">
                      {isTrashed ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleRestore(doc)}
                            aria-label={t('documents:actions.restore')}
                            title={t('documents:actions.restore')}
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-success-soft hover:text-success"
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPermanentDeleteDoc(doc)}
                            aria-label={t('documents:actions.deletePermanently')}
                            title={t('documents:actions.deletePermanently')}
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setRenamingDoc(doc)}
                            aria-label={t('documents:actions.rename')}
                            title={t('documents:actions.rename')}
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDuplicate(doc)}
                            aria-label={t('documents:actions.duplicate')}
                            title={t('documents:actions.duplicate')}
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
                          >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setMovingDoc(doc)}
                            aria-label={t('documents:actions.moveToFolder')}
                            title={t('documents:actions.moveToFolder')}
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
                          >
                            <FolderInput
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => setTaggingDoc(doc)}
                            aria-label={t('documents:actions.editTags')}
                            title={t('documents:actions.editTags')}
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
                          >
                            <TagIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSoftDelete(doc)}
                            aria-label={t('documents:actions.moveToTrash')}
                            title={t('documents:actions.moveToTrash')}
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          /* List view */
          <div aria-busy={loading} className="lk-library-results relative overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
            <ul className="divide-y divide-border">
              {visibleDocuments.map((doc) => {
                const displayTitle = doc.title.trim() || t('documents:untitled');
                const folder = doc.folder_id ? folderMap.get(doc.folder_id) : null;
                const docTags = doc.tag_ids
                  .map((id) => tagMap.get(id))
                  .filter((item): item is NonNullable<typeof item> => Boolean(item));
                const isTrashed = Boolean(doc.deleted_at);

                return (
                  <li
                    key={doc.id}
                    className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-paper/70 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      {!isTrashed ? (
                        <button
                          type="button"
                          onClick={() => void handleToggleFavorite(doc)}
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
                          className="mt-0.5 inline-flex items-center justify-center rounded p-1 text-ink-muted hover:text-warning"
                        >
                          <Star
                            className={`h-4 w-4 ${
                              doc.is_favorite
                                ? 'fill-warning text-warning'
                                : ''
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                      ) : (
                        <FileText
                          className="mt-1 h-4 w-4 shrink-0 text-ink-muted"
                          aria-hidden="true"
                        />
                      )}

                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/documents/${doc.id}`}
                          title={displayTitle}
                          className="block truncate font-serif text-base font-semibold text-ink hover:text-accent"
                        >
                          {displayTitle}
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                          <span
                            title={formatDateTime(
                              isTrashed && doc.deleted_at
                                ? doc.deleted_at
                                : doc.updated_at,
                              activeLanguage
                            )}
                          >
                            {isTrashed && doc.deleted_at
                              ? t('documents:meta.deleted', {
                                  time: formatRelativeTime(
                                    doc.deleted_at,
                                    activeLanguage
                                  ),
                                })
                              : t('documents:meta.updated', {
                                  time: formatRelativeTime(
                                    doc.updated_at,
                                    activeLanguage
                                  ),
                                })}
                          </span>
                          {folder && (
                            <span className="inline-flex max-w-full items-center gap-1 rounded bg-surface-muted px-1.5 py-0.5 text-[11px]">
                              <FolderIcon className="size-3 shrink-0" aria-hidden="true" />
                              <span className="truncate">{folder.name}</span>
                            </span>
                          )}
                          {docTags.map((tag) => {
                            const tagColor = tag.color ?? TAG_COLOR_SWATCHES[0];
                            return (
                              <span
                                key={tag.id}
                                style={{
                                  borderColor: `${tagColor}55`,
                                  backgroundColor: `${tagColor}1A`,
                                }}
                                className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium text-ink"
                              >
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: tagColor }}
                                  aria-hidden="true"
                                />
                                {tag.name}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center justify-end gap-1">
                      {isTrashed ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleRestore(doc)}
                            className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-success-soft hover:text-success"
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t('documents:actions.restore')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPermanentDeleteDoc(doc)}
                            aria-label={t('documents:actions.deletePermanently')}
                            title={t('documents:actions.deletePermanently')}
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-ink-muted hover:bg-danger-soft hover:text-danger"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setRenamingDoc(doc)}
                            aria-label={t('documents:actions.rename')}
                            title={t('documents:actions.rename')}
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDuplicate(doc)}
                            aria-label={t('documents:actions.duplicate')}
                            title={t('documents:actions.duplicate')}
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                          >
                            <Copy className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setMovingDoc(doc)}
                            aria-label={t('documents:actions.moveToFolder')}
                            title={t('documents:actions.moveToFolder')}
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                          >
                            <FolderInput className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setTaggingDoc(doc)}
                            aria-label={t('documents:actions.editTags')}
                            title={t('documents:actions.editTags')}
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                          >
                            <TagIcon className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSoftDelete(doc)}
                            aria-label={t('documents:actions.moveToTrash')}
                            title={t('documents:actions.moveToTrash')}
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-ink-muted hover:bg-danger-soft hover:text-danger"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      {/* Action Modals */}
      <RenameDocumentModal
        document={renamingDoc}
        onClose={() => setRenamingDoc(null)}
        onRename={handleRename}
      />

      <MoveDocumentModal
        document={movingDoc}
        onClose={() => setMovingDoc(null)}
        onMove={handleMove}
      />

      <DocumentTagsModal
        document={taggingDoc}
        onClose={() => setTaggingDoc(null)}
        onSaveTags={handleSaveTags}
      />

      <FolderModal
        open={subfolderModalOpen}
        mode="create"
        initialParentId={activeFolderId}
        onClose={() => setSubfolderModalOpen(false)}
      />

      <TagManagerModal
        open={tagManagerOpen}
        onClose={() => setTagManagerOpen(false)}
      />

      <ImportMarkdownModal
        open={importModalOpen}
        allowReplaceCurrent={false}
        onClose={() => setImportModalOpen(false)}
        onImport={async ({ title, content }) => {
          if (!userId) return false;
          try {
            const created = await createDocument(userId, {
              title,
              content,
              folderId: activeFolderId,
            });
            bumpFromSelf();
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
        }}
      />

      <ConfirmDialog
        open={Boolean(permanentDeleteDoc)}
        title={t('documents:modals.deletePermanentTitle', {
          title: permanentDeleteDoc?.title.trim() || t('documents:untitled'),
        })}
        description={t('documents:modals.deletePermanentDescription')}
        confirmLabel={t('documents:modals.deletePermanentConfirm')}
        destructive
        busy={permanentDeleteBusy}
        onConfirm={handleConfirmPermanentDelete}
        onClose={() => setPermanentDeleteDoc(null)}
      />

      <ConfirmDialog
        open={emptyTrashConfirmOpen}
        title={t('documents:modals.emptyTrashTitle')}
        description={t('documents:modals.emptyTrashDescription', {
          count: tabCounts.trash,
        })}
        confirmLabel={t('documents:modals.emptyTrashConfirm')}
        destructive
        busy={emptyTrashBusy}
        onConfirm={handleConfirmEmptyTrash}
        onClose={() => setEmptyTrashConfirmOpen(false)}
      />
    </>
  );
}
