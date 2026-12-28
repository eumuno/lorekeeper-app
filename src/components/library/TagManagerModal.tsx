// Author: EuMuno (@eumuno)

import { TAG_NAME_MAX_LENGTH, limitLabelInput } from '../../utils/textLimits';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, Pencil, Plus, Tag as TagIcon, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLibrary } from '../../contexts/LibraryContext';
import { useToast } from '../../contexts/ToastContext';
import { getActiveLanguage } from '../../i18n';
import { TAG_COLOR_SWATCHES, type Tag } from '../../types/library';
import { mapToErrorCode } from '../../utils/errorMapper';
import { compareLocalized } from '../../utils/formatters';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { useExitTransition } from '../../hooks/useExitTransition';

interface TagManagerModalProps {
  open: boolean;
  onClose: () => void;
}

export function TagManagerModal({ open, onClose }: TagManagerModalProps) {
  const { t } = useTranslation(['documents', 'common', 'errors']);
  const { render, closing } = useExitTransition(open);
  const dialogRef = useRef<HTMLDivElement>(null);
  const { tags, addTag, editTag, removeTag } = useLibrary();
  const { showToast } = useToast();
  const activeLanguage = getActiveLanguage();

  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<string>(TAG_COLOR_SWATCHES[0]);
  const [creating, setCreating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [editingColor, setEditingColor] = useState<string>(TAG_COLOR_SWATCHES[0]);
  const [savingEdit, setSavingEdit] = useState(false);

  const [deletingTag, setDeletingTag] = useState<Tag | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    setEditingId(null);
  }, [open]);

  useDialogFocus(dialogRef, {
    open,
    onClose,
    closeOnEscape: !deletingTag,
  });

  if (!render) return null;

  const sortedTags = [...tags].sort((a, b) =>
    compareLocalized(a.name, b.name, activeLanguage)
  );

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setErrorMessage(t('documents:tags.nameRequired'));
      return;
    }

    setCreating(true);
    setErrorMessage(null);
    try {
      const created = await addTag(trimmed, newColor);
      setNewName('');
      showToast(t('documents:tags.createdToast', { name: created.name }));
    } catch (error) {
      const code = mapToErrorCode(error, 'tag_save');
      setErrorMessage(t(`errors:${code}`));
    } finally {
      setCreating(false);
    }
  }

  function startEdit(tag: Tag) {
    setEditingId(tag.id);
    setEditingName(tag.name);
    setEditingColor(tag.color ?? TAG_COLOR_SWATCHES[0]);
    setErrorMessage(null);
  }

  async function handleSaveEdit(tagId: string) {
    const trimmed = editingName.trim();
    if (!trimmed) {
      setErrorMessage(t('documents:tags.nameRequired'));
      return;
    }

    setSavingEdit(true);
    setErrorMessage(null);
    try {
      const updated = await editTag(tagId, { name: trimmed, color: editingColor });
      setEditingId(null);
      showToast(t('documents:tags.updatedToast', { name: updated.name }));
    } catch (error) {
      const code = mapToErrorCode(error, 'tag_save');
      setErrorMessage(t(`errors:${code}`));
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingTag) return;
    setDeletingBusy(true);
    try {
      await removeTag(deletingTag.id);
      showToast(t('documents:tags.deletedToast', { name: deletingTag.name }));
      setDeletingTag(null);
    } catch (error) {
      const code = mapToErrorCode(error, 'tag_delete');
      showToast(t(`errors:${code}`), 'error');
    } finally {
      setDeletingBusy(false);
    }
  }

  return (
    <>
      <div
        className="lk-overlay-anim fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
      data-closing={closing || undefined}
        aria-labelledby="tag-manager-title"
        onClick={onClose}
      >
        <div
          ref={dialogRef}
          tabIndex={-1}
          data-closing={closing || undefined}
          className="lk-modal-anim flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl border border-border bg-surface p-6 shadow-xl focus:outline-none"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <TagIcon className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2
                  id="tag-manager-title"
                  className="font-serif text-lg font-semibold text-ink"
                >
                  {t('documents:tags.manageTitle')}
                </h2>
                <p className="text-xs text-ink-muted">
                  {t('documents:tags.manageDescription')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common:actions.close')}
              className="inline-flex shrink-0 items-center justify-center rounded-lg p-1 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={(event) => void handleCreate(event)} className="mt-5 space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={TAG_NAME_MAX_LENGTH}
                value={newName}
                onChange={(event) => setNewName(limitLabelInput(event.target.value, newName, TAG_NAME_MAX_LENGTH))}
                placeholder={t('documents:tags.createPlaceholder')}
                aria-label={t('documents:tags.createPlaceholder')}
                className="min-w-0 flex-1 rounded-lg border border-border bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                disabled={creating}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{t('documents:tags.createAction')}</span>
              </button>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-ink-muted">
                {t('documents:tags.colorLabel')}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {TAG_COLOR_SWATCHES.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setNewColor(swatch)}
                    aria-label={`${t('documents:tags.colorLabel')} ${swatch}`}
                    aria-pressed={newColor === swatch}
                    style={{ backgroundColor: swatch }}
                    className={`h-6 w-6 rounded-full border border-black/15 transition-transform dark:border-white/20 ${
                      newColor === swatch
                        ? 'scale-110 ring-2 ring-ink ring-offset-2 ring-offset-surface'
                        : 'opacity-90 hover:scale-105 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>

            {errorMessage && (
              <p role="alert" className="text-xs font-medium text-danger">
                {errorMessage}
              </p>
            )}
          </form>

          <div className="mt-5 flex-1 overflow-y-auto border-t border-border pt-4">
            {sortedTags.length === 0 ? (
              <p className="py-6 text-center text-sm text-ink-muted">
                {t('documents:tags.empty')}
              </p>
            ) : (
              <ul className="space-y-2">
                {sortedTags.map((tag) => {
                  const isEditing = editingId === tag.id;
                  return (
                    <li
                      key={tag.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border bg-paper/70 px-3 py-2"
                    >
                      {isEditing ? (
                        <div className="flex min-w-0 flex-1 flex-col gap-2">
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              maxLength={TAG_NAME_MAX_LENGTH}
                              value={editingName}
                              onChange={(event) => setEditingName(limitLabelInput(event.target.value, editingName, TAG_NAME_MAX_LENGTH))}
                              placeholder={t('documents:tags.renamePlaceholder')}
                              aria-label={t('documents:tags.renamePlaceholder')}
                              className="min-w-0 flex-1 rounded-md border border-border bg-surface px-2.5 py-1 text-sm text-ink focus:border-accent focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={savingEdit}
                              onClick={() => void handleSaveEdit(tag.id)}
                              aria-label={t('common:actions.save')}
                              className="inline-flex items-center justify-center rounded-md bg-accent p-1.5 text-white hover:bg-accent-hover disabled:opacity-60"
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={savingEdit}
                              onClick={() => setEditingId(null)}
                              aria-label={t('common:actions.cancel')}
                              className="inline-flex items-center justify-center rounded-md border border-border bg-surface p-1.5 text-ink-muted hover:text-ink"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {TAG_COLOR_SWATCHES.map((swatch) => (
                              <button
                                key={swatch}
                                type="button"
                                onClick={() => setEditingColor(swatch)}
                                aria-label={`${t('documents:tags.colorLabel')} ${swatch}`}
                                aria-pressed={editingColor === swatch}
                                style={{ backgroundColor: swatch }}
                                className={`h-5 w-5 rounded-full border border-black/15 transition-transform dark:border-white/20 ${
                                  editingColor === swatch
                                    ? 'scale-110 ring-2 ring-ink ring-offset-1 ring-offset-paper'
                                    : 'opacity-90 hover:scale-105 hover:opacity-100'
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="h-3 w-3 shrink-0 rounded-full"
                              style={{
                                backgroundColor: tag.color ?? TAG_COLOR_SWATCHES[0],
                              }}
                              aria-hidden="true"
                            />
                            <span className="truncate text-sm font-medium text-ink">
                              {tag.name}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEdit(tag)}
                              aria-label={`${t('documents:actions.rename')} ${tag.name}`}
                              title={t('documents:actions.rename')}
                              className="inline-flex items-center justify-center rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingTag(tag)}
                              aria-label={`${t('common:actions.delete')} ${tag.name}`}
                              title={t('common:actions.delete')}
                              className="inline-flex items-center justify-center rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deletingTag)}
        title={t('documents:tags.deleteTitle', { name: deletingTag?.name ?? '' })}
        description={t('documents:tags.deleteDescription')}
        confirmLabel={t('documents:tags.deleteConfirm')}
        destructive
        busy={deletingBusy}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeletingTag(null)}
      />
    </>
  );
}
