// Author: EuMuno (@eumuno)

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { getLatestModalAnnouncement } from '../../data/announcements';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { useExitTransition } from '../../hooks/useExitTransition';
import { getActiveLanguage } from '../../i18n';
import { dismissAnnouncementForUser } from '../../services/authService';
import { logDevError } from '../../utils/errorMapper';
import { formatDate } from '../../utils/formatters';
import { UpdateHighlights } from './UpdateHighlights';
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
  const { showToast } = useToast();
  const location = useLocation();
  const activeLanguage = getActiveLanguage();

  const userId = user?.id ?? null;
  const [announcement, setAnnouncement] = useState(() =>
    getLatestModalAnnouncement()
  );

  // Re-evaluate modal eligibility whenever the user returns to the tab
  // so expired announcements are never shown during long-lived sessions.
  useEffect(() => {
    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        setAnnouncement(getLatestModalAnnouncement());
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const [dontShowAgain, setDontShowAgain] = useState(false);
  const [closedLocally, setClosedLocally] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const headerTravelRef = useRef(0);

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

  function updateHeaderPosition() {
    const header = headerRef.current;
    const scroller = scrollRef.current;
    if (!header || !scroller) return;

    const travel = headerTravelRef.current;
    const offset = Math.max(0, Math.min(scroller.scrollTop, travel));
    header.style.setProperty('--lk-news-offset', `${offset}px`);
    header.style.setProperty('--lk-news-progress', String(travel > 0 ? offset / travel : 0));
  }

  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!render || !header) return;

    function measureHeader(element: HTMLElement) {
      // Keep the expanded height in flow. Only the visible portion compacts.
      const travel = Math.round(element.offsetHeight * 0.24);
      headerTravelRef.current = travel;
      element.style.setProperty('--lk-news-travel', `${travel}px`);
      updateHeaderPosition();
    }

    measureHeader(header);
    const observer = new ResizeObserver(() => measureHeader(header));
    observer.observe(header, { box: 'border-box' });
    return () => observer.disconnect();
  }, [render]);

  const handleConfirm = useCallback(
    async (persistPermanent: boolean) => {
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
          showToast(t('modal.dismissSyncWarning'), 'error');
        }
      }
    },
    [announcement, sessionKey, localKey, metadataDismissedIds, showToast, t]
  );

  useDialogFocus(dialogRef, {
    open: shouldShow,
    onClose: () => void handleConfirm(false),
  });

  if (!render || !announcement) {
    return null;
  }

  const localized = announcement.content[activeLanguage] ?? announcement.content.en;
  const formattedDate = formatDate(announcement.publishedAt, activeLanguage);

  return (
    <div
      className="lk-no-print lk-overlay-anim fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-[2px] sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="whats-new-modal-title"
      data-closing={closing || undefined}
      onClick={() => void handleConfirm(false)}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        data-closing={closing || undefined}
        onClick={(event) => event.stopPropagation()}
        className="lk-modal-anim flex max-h-[calc(100dvh-1.5rem)] w-full max-w-xl sm:max-h-[min(88dvh,52rem)] flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xl focus:outline-none"
      >
        <div
          ref={scrollRef}
          onScroll={updateHeaderPosition}
          tabIndex={0}
          role="region"
          aria-labelledby="whats-new-modal-title"
          className="lk-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain focus-visible:outline-offset-[-3px]"
        >
          <header
            ref={headerRef}
            className="lk-update-art lk-news-header sticky z-10 border-b border-border"
          >
            <div className="lk-news-heading grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 px-4 sm:gap-5 sm:px-7">
              <UpdateIllustration kind={announcement.illustration} className="lk-news-art" />

              <div className="lk-news-copy min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-semibold text-ink">
                    {t(`categories.${announcement.category}`)}
                  </span>
                  <time dateTime={announcement.publishedAt} className="text-xs text-ink-muted">
                    {formattedDate}
                  </time>
                </div>
                <h2
                  id="whats-new-modal-title"
                  className="lk-news-title font-serif leading-tight font-semibold tracking-tight text-ink"
                >
                  {localized.title}
                </h2>
              </div>
            </div>
          </header>

          <div className="space-y-4 px-5 py-5 text-sm leading-relaxed text-ink sm:px-7 sm:text-base">
            <p className="text-ink-muted">{localized.intro}</p>

            <UpdateHighlights items={localized.highlights} />

            {localized.outro && (
              <p className="text-ink-muted">{localized.outro}</p>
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
        </div>

        {/* Sticky footer with "Don't show again" checkbox + OK button */}
        <footer className="flex shrink-0 flex-col gap-2 border-t border-border bg-paper px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2.5 text-sm font-medium text-ink-muted select-none hover:text-ink">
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
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-accent px-6 py-2 text-sm font-semibold text-accent-fg transition-colors hover:bg-accent-hover"
          >
            {t('modal.ok')}
          </button>
        </footer>
      </div>
    </div>
  );
}
