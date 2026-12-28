// Author: EuMuno (@eumuno)

import { DOCUMENT_TITLE_MAX_LENGTH, TAG_NAME_MAX_LENGTH, limitLabelInput } from '../../utils/textLimits';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, FolderInput, Pencil, Plus, Tag as TagIcon, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLibrary } from '../../contexts/LibraryContext';
import { useToast } from '../../contexts/ToastContext';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { getActiveLanguage } from '../../i18n';
import { buildFolderTree, flattenFolderTree } from '../../services/folderService';
import {
  TAG_COLOR_SWATCHES,
  type DocumentWithTags,
} from '../../types/library';
import { mapToErrorCode } from '../../utils/errorMapper';
import { compareLocalized } from '../../utils/formatters';

/* -------------------------------------------------------------------------- */
/* Rename Document Modal                                                      */
/* -------------------------------------------------------------------------- */

interface RenameDocumentModalProps {
  document: DocumentWithTags | null;
  onClose: () => void;
  onRename: (documentId: string, newTitle: string) => Promise<void>;
}

export function RenameDocumentModal({
  document,
  onClose,
  onRename,
}: RenameDocumentModalProps) {
  const { t } = useTranslation(['documents', 'common', 'errors']);
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!document) return;
    setTitle(document.title);
    setError(null);
  }, [document]);

  useDialogFocus(dialogRef, {
    open: Boolean(document),
    onClose,
    closeOnEscape: !saving,
  });

  if (!document) return null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!document) return;
    setSaving(true);
    setError(null);
    try {
      await onRename(document.id, title.trim());
      onClose();
    } catch (err) {
      setError(t(`errors:${mapToErrorCode(err, 'document_save')}`));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="lk-overlay-anim fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rename-doc-title"
      onClick={() => !saving && onClose()}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="lk-modal-anim w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-xl focus:outline-none"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </div>
            <h2
              id="rename-doc-title"
              className="font-serif text-lg font-semibold text-ink"
            >
              {t('documents:modals.renameDocumentTitle')}
            </h2>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label={t('common:actions.close')}
            className="inline-flex shrink-0 items-center justify-center rounded-lg p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(event) => void handleSubmit(event)} className="mt-5 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="rename-doc-input"
              className="block text-sm font-medium text-ink"
            >
              {t('documents:modals.documentTitleLabel')}
            </label>
            <input
              id="rename-doc-input"
              type="text"
              autoFocus
              maxLength={DOCUMENT_TITLE_MAX_LENGTH}
              value={title}
              onChange={(event) => setTitle(limitLabelInput(event.target.value, title, DOCUMENT_TITLE_MAX_LENGTH))}
              placeholder={t('documents:modals.documentTitlePlaceholder')}
              className="w-full rounded-lg border border-border bg-paper px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-danger">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-surface-muted"
            >
              {t('common:actions.cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-60"
            >
              {saving ? t('common:actions.saving') : t('common:actions.save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Move Document Modal                                                        */
/* -------------------------------------------------------------------------- */

interface MoveDocumentModalProps {
  document: DocumentWithTags | null;
  onClose: () => void;
  onMove: (documentId: string, folderId: string | null) => Promise<void>;
}

export function MoveDocumentModal({
  document,
  onClose,
  onMove,
}: MoveDocumentModalProps) {
  const { t } = useTranslation(['documents', 'common', 'errors']);
  const { folders } = useLibrary();
  const activeLanguage = getActiveLanguage();

  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!document) return;
    setSelectedFolderId(document.folder_id);
    setError(null);
  }, [document]);

  useDialogFocus(dialogRef, {
    open: Boolean(document),
    onClose,
    closeOnEscape: !saving,
  });

  if (!document) return null;

  const displayTitle = document.title.trim() || t('documents:untitled');
  const flatFolders = flattenFolderTree(buildFolderTree(folders, activeLanguage));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!document) return;
    setSaving(true);
    setError(null);
    try {
      await onMove(document.id, selectedFolderId);
      onClose();
    } catch (err) {
      setError(t(`errors:${mapToErrorCode(err, 'document_save')}`));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="lk-overlay-anim fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="move-doc-title"
      onClick={() => !saving && onClose()}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="lk-modal-anim w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-xl focus:outline-none"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <FolderInput className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="move-doc-title"
                className="font-serif text-lg font-semibold text-ink"
              >
                {t('documents:modals.moveDocumentTitle', { title: displayTitle })}
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                {t('documents:modals.moveDocumentDescription')}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label={t('common:actions.close')}
            className="inline-flex shrink-0 items-center justify-center rounded-lg p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(event) => void handleSubmit(event)} className="mt-5 space-y-4">
          <select
            aria-label={t('documents:editor.folderLabel')}
            value={selectedFolderId ?? ''}
            onChange={(event) => setSelectedFolderId(event.target.value || null)}
            className="w-full rounded-lg border border-border bg-paper px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
          >
            <option value="">{t('documents:filters.rootFolder')}</option>
            {flatFolders.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {'· '.repeat(folder.depth)}
                {folder.name}
              </option>
            ))}
          </select>

          {error && (
            <p role="alert" className="text-xs font-medium text-danger">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-surface-muted"
            >
              {t('common:actions.cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-60"
            >
              {saving
                ? t('common:actions.saving')
                : t('documents:modals.moveConfirm')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Edit Document Tags Modal                                                   */
/* -------------------------------------------------------------------------- */

interface DocumentTagsModalProps {
  document: DocumentWithTags | null;
  onClose: () => void;
  onSaveTags: (documentId: string, tagIds: string[]) => Promise<void>;
}

export function DocumentTagsModal({
  document,
  onClose,
  onSaveTags,
}: DocumentTagsModalProps) {
  const { t } = useTranslation(['documents', 'common', 'errors']);
  const { tags, addTag } = useLibrary();
  const { showToast } = useToast();
  const activeLanguage = getActiveLanguage();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [quickTagName, setQuickTagName] = useState('');
  const [creatingTag, setCreatingTag] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!document) return;
    setSelectedIds(document.tag_ids);
    setQuickTagName('');
    setError(null);
  }, [document]);

  useDialogFocus(dialogRef, {
    open: Boolean(document),
    onClose,
    closeOnEscape: !saving,
  });

  if (!document) return null;

  const displayTitle = document.title.trim() || t('documents:untitled');
  const sortedTags = [...tags].sort((a, b) =>
    compareLocalized(a.name, b.name, activeLanguage)
  );

  function toggleTag(tagId: string) {
    setSelectedIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  }

  async function handleQuickCreate(event: FormEvent) {
    event.preventDefault();
    const trimmed = quickTagName.trim();
    if (!trimmed) return;
    setCreatingTag(true);
    setError(null);
    try {
      const created = await addTag(
        trimmed,
        TAG_COLOR_SWATCHES[tags.length % TAG_COLOR_SWATCHES.length]
      );
      setSelectedIds((prev) => [...prev, created.id]);
      setQuickTagName('');
      showToast(t('documents:tags.createdToast', { name: created.name }));
    } catch (err) {
      setError(t(`errors:${mapToErrorCode(err, 'tag_save')}`));
    } finally {
      setCreatingTag(false);
    }
  }

  async function handleSave() {
    if (!document) return;
    setSaving(true);
    setError(null);
    try {
      await onSaveTags(document.id, selectedIds);
      onClose();
    } catch (err) {
      setError(t(`errors:${mapToErrorCode(err, 'tag_save')}`));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="lk-overlay-anim fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="doc-tags-title"
      onClick={() => !saving && onClose()}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="lk-modal-anim w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-xl focus:outline-none"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <TagIcon className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="doc-tags-title"
                className="font-serif text-lg font-semibold text-ink"
              >
                {t('documents:tags.editDocumentTagsTitle', { title: displayTitle })}
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                {t('documents:tags.editDocumentTagsDescription')}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label={t('common:actions.close')}
            className="inline-flex shrink-0 items-center justify-center rounded-lg p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(event) => void handleQuickCreate(event)} className="mt-4 flex gap-2">
          <input
            type="text"
            maxLength={TAG_NAME_MAX_LENGTH}
            value={quickTagName}
            onChange={(event) => setQuickTagName(limitLabelInput(event.target.value, quickTagName, TAG_NAME_MAX_LENGTH))}
            placeholder={t('documents:tags.createPlaceholder')}
            aria-label={t('documents:tags.createPlaceholder')}
            className="min-w-0 flex-1 rounded-lg border border-border bg-paper px-3 py-1.5 text-sm text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
          />
          <button
            type="submit"
            disabled={creatingTag || !quickTagName.trim()}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('documents:tags.createAction')}</span>
          </button>
        </form>

        <div className="mt-4 max-h-56 overflow-y-auto">
          {sortedTags.length === 0 ? (
            <p className="py-4 text-center text-sm text-ink-muted">
              {t('documents:tags.empty')}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {sortedTags.map((tag) => {
                const selected = selectedIds.includes(tag.id);
                const tagColor = tag.color ?? TAG_COLOR_SWATCHES[0];
                return (
                  <button
                    key={tag.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleTag(tag.id)}
                    style={{
                      borderColor: selected ? tagColor : `${tagColor}55`,
                      backgroundColor: selected
                        ? `${tagColor}2B`
                        : `${tagColor}12`,
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      selected ? 'text-ink' : 'text-ink/85 hover:text-ink'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: tagColor }}
                      aria-hidden="true"
                    />
                    <span>{tag.name}</span>
                    {selected && (
                      <Check
                        className="h-3 w-3 shrink-0 text-ink"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="mt-3 text-xs font-medium text-danger">
            {error}
          </p>
        )}

        <div className="mt-5 flex justify-end gap-2.5 border-t border-border pt-4">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-surface-muted"
          >
            {t('common:actions.cancel')}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-60"
          >
            {saving ? t('common:actions.saving') : t('common:actions.save')}
          </button>
        </div>
      </div>
    </div>
  );
}
