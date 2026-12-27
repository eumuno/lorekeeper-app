// Author: EuMuno (@eumuno)

import { useEffect } from 'react';
import { FileWarning, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useExitTransition } from '../../hooks/useExitTransition';

interface SignOutDraftsDialogProps {
  open: boolean;
  draftCount: number;
  busy?: boolean;
  onKeepAndSignOut: () => void | Promise<void>;
  onClearAndSignOut: () => void | Promise<void>;
  onClose: () => void;
}

export function SignOutDraftsDialog({
  open,
  draftCount,
  busy = false,
  onKeepAndSignOut,
  onClearAndSignOut,
  onClose,
}: SignOutDraftsDialogProps) {
  const { t } = useTranslation('common');
  const { render, closing } = useExitTransition(open);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !busy) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, busy, onClose]);

  if (!render) return null;

  return (
    <div
      className="lk-overlay-anim fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      data-closing={closing || undefined}
      aria-labelledby="signout-drafts-dialog-title"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        data-closing={closing || undefined}
        className="lk-modal-anim w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning">
              <FileWarning className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2
                id="signout-drafts-dialog-title"
                className="font-serif text-lg font-semibold text-ink"
              >
                {t('signOutDrafts.title')}
              </h2>
              <p className="text-sm leading-relaxed text-ink-muted">
                {t('signOutDrafts.description', { count: draftCount })}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label={t('actions.close')}
            className="rounded-lg p-1 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void onKeepAndSignOut()}
            className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface-muted disabled:opacity-60"
          >
            {busy ? t('nav.signingOut') : t('signOutDrafts.keepAndSignOut')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onClearAndSignOut()}
            className="rounded-lg bg-danger px-4 py-2 text-sm font-medium text-danger-fg transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {busy ? t('nav.signingOut') : t('signOutDrafts.clearAndSignOut')}
          </button>
        </div>
      </div>
    </div>
  );
}
