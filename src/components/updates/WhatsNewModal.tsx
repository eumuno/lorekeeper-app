// Author: EuMuno (@eumuno)

import { useEffect, useMemo, useState, type UIEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { getLatestModalAnnouncement } from '../../data/announcements';
import { useExitTransition } from '../../hooks/useExitTransition';
import { getActiveLanguage } from '../../i18n';
import { dismissAnnouncementForUser } from '../../services/authService';
import { logDevError } from '../../utils/errorMapper';
import { formatDate } from '../../utils/formatters';
import { UpdateIllustration } from './UpdateIllustrations';

const DISMISSED_LOCAL_PREFIX = 'lorekeeper_dismissed_announcements_v1';
const SESSION_CLOSED_PREFIX = 'lorekeeper_session_announcements_v1';

function readStoredIdList(storage: Storage, key: string): string[] {
  try {
    const raw = storage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}

function appendStoredId(storage: Storage, key: string, id: string): void {
  try {
    const current = readStoredIdList(storage, key);
    if (current.includes(id)) return;
    storage.setItem(key, JSON.stringify([...current, id].slice(-50)));
  } catch {
    // Ignore storage quota or restricted environment errors
  }
}

function getMetadataDismissedIds(metadata: Record<string, unknown> | undefined): string[] {
  const raw = metadata?.dismissed_announcement_ids;
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === 'string');
}

/**
 * Automatic "What's New" modal shown on login for the single most recent
 * announcement published within the last 7 days.
 * Respects MarkdownGuidePrompt so both welcome dialogs never stack.
 */
export function WhatsNewModal() {
  const { t } = useTranslation('updates');
  const { user } = useAuth();
  const location = useLocation();
  const activeLanguage = getActiveLanguage();

  const userId = user?.id ?? null;
  const announcement = useMemo(() => getLatestModalAnnouncement(), []);

  const [dontShowAgain, setDontShowAgain] = useState(false);
  const [closedLocally, setClosedLocally] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  const localKey = userId ? `${DISMISSED_LOCAL_PREFIX}:${userId}` : null;
  const sessionKey = userId ? `${SESSION_CLOSED_PREFIX}:${userId}` : null;

  const metadataDismissedIds = useMemo(
    () => getMetadataDismissedIds(user?.user_metadata as Record<string, unknown> | undefined),
    [user?.user_metadata]
  );

  // Never stack on top of the first-login MarkdownGuidePrompt
  const guidePromptAlreadySeen =
    user?.user_metadata?.markdown_guide_prompt_seen === true;
  const onSuppressedRoute =
    location.pathname === '/updates' || location.pathname === '/guide';

  const isAlreadyDismissed = useMemo(() => {
    if (!announcement || !localKey || !sessionKey) return true;
    if (metadataDismissedIds.includes(announcement.id)) return true;
    if (readStoredIdList(window.localStorage, localKey).includes(announcement.id)) {
      return true;
    }
    if (readStoredIdList(window.sessionStorage, sessionKey).includes(announcement.id)) {
      return true;
    }
    return false;
  }, [announcement, localKey, sessionKey, metadataDismissedIds]);

  const shouldShow =
    Boolean(userId) &&
    Boolean(announcement) &&
    guidePromptAlreadySeen &&
    !onSuppressedRoute &&
    !isAlreadyDismissed &&
    !closedLocally;

  const { render, closing } = useExitTransition(shouldShow, 170);

  // Allow Escape to close for the current session
  useEffect(() => {
    if (!shouldShow) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        handleConfirm(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldShow, announcement?.id, sessionKey]);

  if (!render || !announcement) {
    return null;
  }

  const localized = announcement.content[activeLanguage] ?? announcement.content.en;
  const formattedDate = formatDate(announcement.publishedAt, activeLanguage);

  function handleBodyScroll(event: UIEvent<HTMLDivElement>) {
    const nextScrolled = event.currentTarget.scrollTop > 14;
    if (nextScrolled !== isScrolled) {
      setIsScrolled(nextScrolled);
    }
  }

  async function handleConfirm(persistPermanent: boolean) {
    if (!announcement) return;
    setClosedLocally(true);

    if (sessionKey) {
      appendStoredId(window.sessionStorage, sessionKey, announcement.id);
    }

    if (persistPermanent) {
      if (localKey) {
        appendStoredId(window.localStorage, localKey, announcement.id);
      }
      try {
        await dismissAnnouncementForUser(announcement.id, metadataDismissedIds);
      } catch (error) {
        logDevError('WhatsNewModal:dismissAnnouncement', error);
      }
    }
  }

  return (
    <div
      className="lk-no-print lk-overlay-anim fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-3 backdrop-blur-[2px] sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="whats-new-modal-title"
      data-closing={closing || undefined}
      onClick={() => void handleConfirm(false)}
    >
      <div
        data-closing={closing || undefined}
        onClick={(event) => event.stopPropagation()}
        className="lk-modal-anim flex max-h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xl"
      >
        {/* Sticky header that smoothly shrinks while the body scrolls */}
        <header
          data-compact={isScrolled ? 'true' : 'false'}
          className="lk-news-header shrink-0 bg-surface"
        >
          <div className="flex items-center gap-3 sm:gap-4">
            <div className="lk-news-art flex items-center justify-center">
              <UpdateIllustration
                kind={announcement.illustration}
                className="h-full w-full"
              />
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-ink uppercase">
                  {t(`categories.${announcement.category}`)}
                </span>
                <time
                  dateTime={announcement.publishedAt}
                  className="text-xs text-ink-muted"
                >
                  {formattedDate}
                </time>
              </div>
              <h2
                id="whats-new-modal-title"
                className="lk-news-title font-serif font-semibold tracking-tight text-ink"
              >
                {localized.title}
              </h2>
            </div>
          </div>
        </header>

        {/* Scrollable body */}
        <div
          onScroll={handleBodyScroll}
          className="lk-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm leading-relaxed text-ink sm:px-6"
        >
          <p className="text-ink-muted">{localized.intro}</p>

          {localized.highlights.length > 0 && (
            <ul className="space-y-2.5">
              {localized.highlights.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 rounded-xl border border-border/70 bg-paper/65 px-3.5 py-2.5 text-sm leading-relaxed text-ink"
                >
                  <span
                    aria-hidden="true"
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}

          {localized.outro && (
            <p className="text-sm text-ink-muted">{localized.outro}</p>
          )}

          <div className="pt-1">
            <Link
              to="/updates"
              onClick={() => void handleConfirm(dontShowAgain)}
              className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted underline decoration-border underline-offset-4 transition-colors hover:text-ink"
            >
              <span>{t('modal.seeAllUpdates')}</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Sticky footer with "Don't show again" checkbox + OK button */}
        <footer className="flex shrink-0 flex-col gap-3 border-t border-border bg-paper/60 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-medium text-ink-muted select-none hover:text-ink">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(event) => setDontShowAgain(event.target.checked)}
              className="lk-checkbox"
            />
            <span>{t('modal.dontShowAgain')}</span>
          </label>

          <button
            type="button"
            autoFocus
            onClick={() => void handleConfirm(dontShowAgain)}
            className="inline-flex h-9 items-center justify-center rounded-lg bg-accent px-5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
          >
            {t('modal.ok')}
          </button>
        </footer>
      </div>
    </div>
  );
}
