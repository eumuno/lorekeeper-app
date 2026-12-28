// Author: EuMuno (@eumuno)

import { NAME_MAX_LENGTH, limitLabelInput } from '../../utils/textLimits';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { UserPlus, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { useLibrary } from '../../contexts/LibraryContext';
import { useToast } from '../../contexts/ToastContext';
import { createQuickCharacter } from '../../services/dashboardService';
import type { CharacterSummary } from '../../types/library';
import { mapToErrorCode } from '../../utils/errorMapper';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { useExitTransition } from '../../hooks/useExitTransition';

interface QuickCharacterModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (character: CharacterSummary) => void;
}

export function QuickCharacterModal({
  open,
  onClose,
  onCreated,
}: QuickCharacterModalProps) {
  const { t } = useTranslation(['dashboard', 'common', 'errors']);
  const { render, closing } = useExitTransition(open);
  const dialogRef = useRef<HTMLDivElement>(null);
  const { user } = useAuth();
  const { bumpDataVersion } = useLibrary();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState('');
  const [universe, setUniverse] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFullName('');
    setUniverse('');
    setErrorMessage(null);
  }, [open]);

  useDialogFocus(dialogRef, {
    open,
    onClose,
    closeOnEscape: !submitting,
  });

  if (!render) return null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!user) return;
    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setErrorMessage(t('dashboard:character.nameRequired'));
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const created = await createQuickCharacter(user.id, {
        fullName: trimmedName,
        universe: universe.trim() || undefined,
      });
      bumpDataVersion();
      showToast(t('dashboard:character.createdToast', { name: created.full_name }));
      onCreated?.(created);
      onClose();
    } catch (error) {
      const code = mapToErrorCode(error, 'character_save');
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
      aria-labelledby="quick-character-title"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        data-closing={closing || undefined}
        className="lk-modal-anim w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-xl focus:outline-none"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <UserPlus className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="quick-character-title"
                className="font-serif text-lg font-semibold text-ink"
              >
                {t('dashboard:character.modalTitle')}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                {t('dashboard:character.modalDescription')}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label={t('common:actions.close')}
            className="inline-flex shrink-0 items-center justify-center rounded-lg p-1 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(event) => void handleSubmit(event)} className="mt-5 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="quick-character-name"
              className="block text-sm font-medium text-ink"
            >
              {t('dashboard:character.nameLabel')}
            </label>
            <input
              id="quick-character-name"
              type="text"
              autoFocus
              maxLength={NAME_MAX_LENGTH}
              value={fullName}
              onChange={(event) => setFullName(limitLabelInput(event.target.value, fullName, NAME_MAX_LENGTH))}
              placeholder={t('dashboard:character.namePlaceholder')}
              className="w-full rounded-lg border border-border bg-paper px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="quick-character-universe"
              className="block text-sm font-medium text-ink"
            >
              {t('dashboard:character.universeLabel')}
            </label>
            <input
              id="quick-character-universe"
              type="text"
              maxLength={NAME_MAX_LENGTH}
              value={universe}
              onChange={(event) => setUniverse(limitLabelInput(event.target.value, universe, NAME_MAX_LENGTH))}
              placeholder={t('dashboard:character.universePlaceholder')}
              className="w-full rounded-lg border border-border bg-paper px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
            />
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
                ? t('common:actions.creating')
                : t('dashboard:character.createAction')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
