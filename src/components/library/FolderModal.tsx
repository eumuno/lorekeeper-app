// Author: EuMuno (@eumuno)

import { NAME_MAX_LENGTH, limitLabelInput } from '../../utils/textLimits';
import { useEffect, useState, type FormEvent } from 'react';
import { FolderPlus, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLibrary } from '../../contexts/LibraryContext';
import { useToast } from '../../contexts/ToastContext';
import { getActiveLanguage } from '../../i18n';
import {
  buildFolderTree,
  flattenFolderTree,
  getDescendantFolderIds,
} from '../../services/folderService';
import type { Folder } from '../../types/library';
import { mapToErrorCode } from '../../utils/errorMapper';
import { useExitTransition } from '../../hooks/useExitTransition';

interface FolderModalProps {
  open: boolean;
  mode: 'create' | 'rename';
  initialParentId?: string | null;
  targetFolder?: Folder | null;
  onClose: () => void;
  onSuccess?: (folder: Folder) => void;
}

export function FolderModal({
  open,
  mode,
  initialParentId = null,
  targetFolder = null,
  onClose,
  onSuccess,
}: FolderModalProps) {
  const { t } = useTranslation(['documents', 'common', 'errors']);
  const { render, closing } = useExitTransition(open);
  const { folders, addFolder, renameFolder, moveFolder } = useLibrary();
  const { showToast } = useToast();
  const activeLanguage = getActiveLanguage();

  const [name, setName] = useState('');
  const [parentId, setParentId] = useState<string | null>(initialParentId);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(mode === 'rename' && targetFolder ? targetFolder.name : '');
    setParentId(mode === 'create' ? initialParentId : targetFolder?.parent_id ?? null);
    setErrorMessage(null);
  }, [open, mode, initialParentId, targetFolder]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !submitting) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, submitting, onClose]);

  if (!render) return null;

  const flatFolders = flattenFolderTree(buildFolderTree(folders, activeLanguage));
  const forbiddenParentIds =
    mode === 'rename' && targetFolder
      ? new Set([
          targetFolder.id,
          ...getDescendantFolderIds(folders, targetFolder.id),
        ])
      : null;
  const availableParentFolders = forbiddenParentIds
    ? flatFolders.filter((item) => !forbiddenParentIds.has(item.id))
    : flatFolders;
  const parentFolder = parentId ? folders.find((f) => f.id === parentId) : null;

  const heading =
    mode === 'rename'
      ? t('documents:folders.renameTitle')
      : parentFolder
        ? t('documents:folders.createSubfolderTitle', { parent: parentFolder.name })
        : t('documents:folders.createTitle');

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setErrorMessage(t('documents:folders.nameRequired'));
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      if (mode === 'rename' && targetFolder) {
        const nameChanged = trimmed !== targetFolder.name;
        const parentChanged = parentId !== targetFolder.parent_id;
        let updated = targetFolder;

        if (nameChanged) {
          updated = await renameFolder(targetFolder.id, trimmed);
        }
        if (parentChanged) {
          updated = await moveFolder(targetFolder.id, parentId);
        }

        if (parentChanged) {
          const destinationName = parentId
            ? folders.find((item) => item.id === parentId)?.name
            : null;
          showToast(
            destinationName
              ? t('documents:folders.movedToFolderToast', {
                  name: updated.name,
                  destination: destinationName,
                })
              : t('documents:folders.movedToRootToast', { name: updated.name })
          );
        } else if (nameChanged) {
          showToast(t('documents:folders.renamedToast', { name: updated.name }));
        }
        onSuccess?.(updated);
      } else {
        const created = await addFolder(trimmed, parentId);
        showToast(t('documents:folders.createdToast', { name: created.name }));
        onSuccess?.(created);
      }
      onClose();
    } catch (error) {
      const code = mapToErrorCode(error, 'folder_save');
      setErrorMessage(t(`errors:${code}`));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="lk-overlay-anim fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      data-closing={closing || undefined}
      aria-labelledby="folder-modal-title"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        data-closing={closing || undefined}
        className="lk-modal-anim w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <FolderPlus className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2
              id="folder-modal-title"
              className="font-serif text-lg font-semibold text-ink"
            >
              {heading}
            </h2>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label={t('common:actions.close')}
            className="rounded-lg p-1 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(event) => void handleSubmit(event)} className="mt-5 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="folder-name-input"
              className="block text-sm font-medium text-ink"
            >
              {t('documents:folders.nameLabel')}
            </label>
            <input
              id="folder-name-input"
              type="text"
              autoFocus
              maxLength={NAME_MAX_LENGTH}
              value={name}
              onChange={(event) => setName(limitLabelInput(event.target.value, name, NAME_MAX_LENGTH))}
              placeholder={t('documents:folders.namePlaceholder')}
              className="w-full rounded-lg border border-border bg-paper px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="folder-parent-select"
              className="block text-sm font-medium text-ink"
            >
              {t('documents:folders.parentLabel')}
            </label>
            <select
              id="folder-parent-select"
              value={parentId ?? ''}
              onChange={(event) => setParentId(event.target.value || null)}
              className="w-full rounded-lg border border-border bg-paper px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
            >
              <option value="">{t('documents:filters.rootFolder')}</option>
              {availableParentFolders.map((item) => (
                <option key={item.id} value={item.id}>
                  {'· '.repeat(item.depth)}
                  {item.name}
                </option>
              ))}
            </select>
          </div>

          {errorMessage && (
            <p role="alert" className="text-xs font-medium text-danger">
              {errorMessage}
            </p>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface-muted"
            >
              {t('common:actions.cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {submitting
                ? t('common:actions.saving')
                : mode === 'rename'
                  ? t('common:actions.save')
                  : t('common:actions.create')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
