// Author: EuMuno (@eumuno)

import { useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BookOpenText } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { markMarkdownGuidePromptSeen } from '../../services/authService';
import { logDevError } from '../../utils/errorMapper';

/**
 * One-time welcome prompt asking whether the user needs help with Markdown.
 * The "seen" flag lives in the Supabase auth user metadata, so it follows the
 * account across devices and is only ever shown once per user.
 */
export function MarkdownGuidePrompt() {
  const { t } = useTranslation('guide');
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [dismissed, setDismissed] = useState(false);

  const alreadySeen = user?.user_metadata?.markdown_guide_prompt_seen === true;
  const onGuidePage = location.pathname === '/guide';
  const isOpen = Boolean(user) && !alreadySeen && !dismissed && !onGuidePage;
  const dialogRef = useRef<HTMLDivElement>(null);

  async function handleChoice(wantsGuide: boolean) {
    setDismissed(true);
    if (wantsGuide) {
      navigate('/guide');
    }
    try {
      await markMarkdownGuidePromptSeen();
    } catch (error) {
      logDevError('MarkdownGuidePrompt:markSeen', error);
    }
  }

  useDialogFocus(dialogRef, {
    open: isOpen,
    onClose: () => void handleChoice(false),
  });

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="lk-no-print lk-overlay-anim fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="markdown-guide-prompt-title"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="lk-modal-anim w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-xl focus:outline-none"
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent-soft text-ink">
          <BookOpenText className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2
          id="markdown-guide-prompt-title"
          className="mt-4 font-serif text-xl font-semibold text-ink"
        >
          {t('intro.title')}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">
          {t('intro.body')}
        </p>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => void handleChoice(false)}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-border bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-surface-muted"
          >
            {t('intro.no')}
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => void handleChoice(true)}
            className="inline-flex h-10 items-center justify-center rounded-lg bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
          >
            {t('intro.yes')}
          </button>
        </div>
      </div>
    </div>
  );
}
