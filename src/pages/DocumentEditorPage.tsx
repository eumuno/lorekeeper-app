import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  Folder as FolderIcon,
  Info,
  Loader2,
  RotateCcw,
  Save,
  Star,
  Tag as TagIcon,
  Trash2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { AppShell } from '../components/layout/AppShell';
import { DocumentTagsModal } from '../components/library/DocumentActionModals';
import { useAuth } from '../contexts/AuthContext';
import { useLibrary } from '../contexts/LibraryContext';
import { useToast } from '../contexts/ToastContext';
import { getActiveLanguage } from '../i18n';
import {
  duplicateDocument,
  getDocumentById,
  permanentlyDeleteDocument,
  restoreDocument,
  softDeleteDocument,
  touchDocumentOpened,
  updateDocument,
} from '../services/documentService';
import { buildFolderTree, flattenFolderTree } from '../services/folderService';
import { setDocumentTags } from '../services/tagService';
import {
  TAG_COLOR_SWATCHES,
  type DocumentWithTags,
} from '../types/library';
import { mapToErrorCode } from '../utils/errorMapper';
import {
  countWords,
  formatDateTime,
  formatNumber,
  formatRelativeTime,
} from '../utils/formatters';

type SaveState = 'saved' | 'unsaved' | 'saving' | 'error';

export function DocumentEditorPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation(['documents', 'common', 'errors']);
  const { user } = useAuth();
  const { folders, tags, bumpDataVersion } = useLibrary();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const activeLanguage = getActiveLanguage();

  const [doc, setDoc] = useState<DocumentWithTags | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [folderId, setFolderId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('saved');

  const [tagsModalOpen, setTagsModalOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const flatFolders = useMemo(
    () => flattenFolderTree(buildFolderTree(folders, activeLanguage)),
    [folders, activeLanguage]
  );

  const tagMap = useMemo(
    () => new Map(tags.map((tag) => [tag.id, tag])),
    [tags]
  );

  const userId = user?.id ?? null;
  const tRef = useRef(t);
  const showToastRef = useRef(showToast);

  useEffect(() => {
    tRef.current = t;
    showToastRef.current = showToast;
  }, [t, showToast]);

  // Load document only when the document id or authenticated userId changes
  useEffect(() => {
    if (!userId || !id) return;
    let active = true;
    setLoading(true);
    setNotFound(false);

    void getDocumentById(userId, id)
      .then((loaded) => {
        if (!active) return;
        setDoc(loaded);
        setTitle(loaded.title);
        setContent(loaded.content);
        setFolderId(loaded.folder_id);
        setSaveState('saved');
        if (!loaded.deleted_at) {
          void touchDocumentOpened(userId, loaded.id);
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

  useEffect(() => {
    if (saveState === 'saving') return;
    if (isDirty) {
      setSaveState('unsaved');
    } else if (saveState === 'unsaved') {
      setSaveState('saved');
    }
  }, [isDirty, saveState]);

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

  const handleSave = useCallback(async () => {
    if (!user || !doc || doc.deleted_at) return;
    setSaveState('saving');
    try {
      const updated = await updateDocument(user.id, doc.id, {
        title,
        content,
        folder_id: folderId,
      });
      setDoc((prev) =>
        prev
          ? {
              ...prev,
              ...updated,
            }
          : null
      );
      setSaveState('saved');
      bumpDataVersion();
      showToast(t('documents:toasts.saved'));
    } catch (error) {
      setSaveState('error');
      showToast(t(`errors:${mapToErrorCode(error, 'document_save')}`), 'error');
    }
  }, [user, doc, title, content, folderId, bumpDataVersion, showToast, t]);

  // Keyboard shortcut Ctrl+S / Cmd+S
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (doc && !doc.deleted_at && saveState !== 'saving') {
          void handleSave();
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [doc, saveState, handleSave]);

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

  function handleBackClick(event: React.MouseEvent<HTMLAnchorElement>) {
    if (isDirty && !window.confirm(t('documents:editor.leaveConfirm'))) {
      event.preventDefault();
    }
  }

  if (loading) {
    return (
      <AppShell>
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

  const isTrashed = Boolean(doc.deleted_at);
  const docTags = doc.tag_ids
    .map((tagId) => tagMap.get(tagId))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  const words = countWords(content);
  const chars = content.length;

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-5">
        {/* Top bar of editor */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to={folderId ? `/documents?folder=${encodeURIComponent(folderId)}` : '/documents'}
            onClick={handleBackClick}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{t('documents:editor.backToLibrary')}</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {/* Save status pill */}
            {!isTrashed && (
              <span
                role="status"
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                  saveState === 'error'
                    ? 'bg-danger-soft text-danger'
                    : saveState === 'unsaved'
                      ? 'bg-warning-soft text-warning'
                      : saveState === 'saving'
                        ? 'bg-surface-muted text-ink-muted'
                        : 'bg-success-soft text-success'
                }`}
              >
                {saveState === 'saving' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : saveState === 'error' ? (
                  <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {saveState === 'saving'
                    ? t('documents:editor.savingButton')
                    : saveState === 'unsaved'
                      ? t('documents:editor.unsavedStatus')
                      : saveState === 'error'
                        ? t('documents:editor.saveErrorStatus')
                        : t('documents:editor.savedStatus')}
                </span>
              </span>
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
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-ink-muted hover:bg-surface-muted hover:text-warning"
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
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-ink-muted hover:bg-surface-muted hover:text-ink"
                >
                  <Copy className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleSoftDelete()}
                  aria-label={t('documents:actions.moveToTrash')}
                  title={t('documents:actions.moveToTrash')}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-ink-muted hover:bg-danger-soft hover:text-danger"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={saveState === 'saving' || !isDirty}
                  onClick={() => void handleSave()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-4 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50 sm:text-sm"
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {saveState === 'saving'
                      ? t('documents:editor.savingButton')
                      : t('documents:editor.saveButton')}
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
            className="flex items-center gap-2.5 rounded-xl border border-warning/35 bg-warning-soft px-4 py-3 text-xs font-medium text-ink sm:text-sm"
          >
            <AlertCircle
              className="h-4 w-4 shrink-0 text-warning"
              aria-hidden="true"
            />
            <span>{t('documents:meta.inTrashBanner')}</span>
          </div>
        )}

        {/* Phase 2 simple editor notice */}
        {!isTrashed && (
          <div className="flex items-center gap-2 rounded-xl border border-border bg-surface-muted/60 px-3.5 py-2 text-xs text-ink-muted">
            <Info className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
            <span>{t('documents:editor.simpleEditorNote')}</span>
          </div>
        )}

        {/* Document canvas */}
        <article className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-8">
          {/* Title input */}
          <input
            type="text"
            disabled={isTrashed}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t('documents:editor.titlePlaceholder')}
            aria-label={t('documents:editor.titleAriaLabel')}
            className="w-full border-none bg-transparent font-serif text-2xl font-semibold tracking-tight text-ink placeholder:text-ink-muted/50 focus:outline-none disabled:opacity-70 sm:text-3xl"
          />

          {/* Metadata row: Folder + Tags */}
          <div className="mt-4 flex flex-wrap items-center gap-3 border-y border-border/80 py-3">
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
                    {'— '.repeat(folder.depth)}
                    {folder.name}
                  </option>
                ))}
              </select>
            </div>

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

          {/* Raw Markdown textarea */}
          <textarea
            disabled={isTrashed}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder={t('documents:editor.contentPlaceholder')}
            aria-label={t('documents:editor.contentAriaLabel')}
            rows={18}
            className="mt-5 w-full resize-y rounded-xl border border-border/70 bg-paper/70 p-4 font-mono text-sm leading-relaxed text-ink placeholder:text-ink-muted/60 focus:border-accent focus:outline-none disabled:opacity-70"
          />

          {/* Footer stats */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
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

      <DocumentTagsModal
        document={tagsModalOpen ? doc : null}
        onClose={() => setTagsModalOpen(false)}
        onSaveTags={handleSaveTags}
      />

      <ConfirmDialog
        open={deleteDialogOpen}
        title={t('documents:modals.deletePermanentTitle', {
          title: doc.title.trim() || t('documents:untitled'),
        })}
        description={t('documents:modals.deletePermanentDescription')}
        confirmLabel={t('documents:modals.deletePermanentConfirm')}
        destructive
        busy={deleteBusy}
        onConfirm={handleConfirmPermanentDelete}
        onClose={() => setDeleteDialogOpen(false)}
      />
    </AppShell>
  );
}
