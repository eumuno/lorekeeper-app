// Author: EuMuno (@eumuno)

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Clock,
  FilePlus2,
  FileText,
  Folder as FolderIcon,
  RefreshCw,
  Star,
  UserPlus,
  Users,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CharacterAvatar } from '../components/characters/CharacterAvatar';
import {
  DashboardHeroArtwork,
  DocumentCardThumbnail,
} from '../components/dashboard/EditorialIllustrations';
import { QuickCharacterModal } from '../components/library/QuickCharacterModal';
import { useAuth } from '../contexts/AuthContext';
import { useLibrary } from '../contexts/LibraryContext';
import { useToast } from '../contexts/ToastContext';
import { getActiveLanguage } from '../i18n';
import { fetchDashboardSummary } from '../services/dashboardService';
import { createDocument } from '../services/documentService';
import type { DashboardSummary } from '../types/library';
import { mapToErrorCode } from '../utils/errorMapper';
import {
  extractMarkdownExcerpt,
  formatDate,
  formatDateTime,
  formatNumber,
  formatRelativeTime,
} from '../utils/formatters';

function getGreetingKey(
  hour: number
): 'greeting.morning' | 'greeting.afternoon' | 'greeting.evening' {
  if (hour < 12) return 'greeting.morning';
  if (hour < 18) return 'greeting.afternoon';
  return 'greeting.evening';
}

interface SectionHeadingProps {
  title: string;
  viewAllTo: string;
  viewAllLabel: string;
}

function EditorialSectionHeading({
  title,
  viewAllTo,
  viewAllLabel,
}: SectionHeadingProps) {
  return (
    <div className="flex items-center gap-2 sm:gap-3">
      <div className="flex min-w-0 items-center gap-2">
        <span aria-hidden="true" className="text-sm leading-none text-ink-muted">
          ✦
        </span>
        <h2 className="truncate font-serif text-xl font-semibold tracking-tight text-ink sm:text-2xl">
          {title}
        </h2>
      </div>
      <span className="h-px min-w-2 flex-1 bg-border" aria-hidden="true" />
      <Link
        to={viewAllTo}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-fg transition-colors hover:bg-accent-hover"
      >
        <span>{viewAllLabel}</span>
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </div>
  );
}

export function DashboardPage() {
  const { t } = useTranslation(['dashboard', 'documents', 'common', 'errors']);
  const { user, displayUsername } = useAuth();
  const { folders, dataVersion, bumpDataVersion } = useLibrary();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const activeLanguage = getActiveLanguage();

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [creatingDoc, setCreatingDoc] = useState(false);
  const [characterModalOpen, setCharacterModalOpen] = useState(false);

  const userId = user?.id ?? null;
  const hasLoadedRef = useRef(false);
  const fetchSeqRef = useRef(0);

  const folderMap = useMemo(
    () => new Map(folders.map((folder) => [folder.id, folder])),
    [folders]
  );

  const loadDashboard = useCallback(async () => {
    if (!userId) return;
    const seq = ++fetchSeqRef.current;
    if (!hasLoadedRef.current) {
      setLoading(true);
    }
    setErrorCode(null);
    try {
      const data = await fetchDashboardSummary(userId);
      if (seq !== fetchSeqRef.current) return;
      setSummary(data);
      hasLoadedRef.current = true;
    } catch (error) {
      if (seq !== fetchSeqRef.current) return;
      setErrorCode(mapToErrorCode(error, 'general'));
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoading(false);
      }
    }
  }, [userId]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard, dataVersion]);

  async function handleNewDocument() {
    if (!user || creatingDoc) return;
    setCreatingDoc(true);
    try {
      const created = await createDocument(user.id);
      bumpDataVersion();
      showToast(t('documents:toasts.created'));
      navigate(`/documents/${created.id}`, {
        state: { startInEditMode: true },
      });
    } catch (error) {
      const code = mapToErrorCode(error, 'document_save');
      showToast(t(`errors:${code}`), 'error');
    } finally {
      setCreatingDoc(false);
    }
  }

  const greetingKey = getGreetingKey(new Date().getHours());
  const todayFormatted = formatDate(new Date(), activeLanguage, {
    dateStyle: 'full',
  });

  const statCards = [
    {
      label: t('dashboard:stats.documents'),
      value: summary?.counts.documents ?? 0,
      icon: BookOpen,
      to: '/documents',
    },
    {
      label: t('dashboard:stats.characters'),
      value: summary?.counts.characters ?? 0,
      icon: Users,
      to: '/characters',
    },
    {
      label: t('dashboard:stats.folders'),
      value: summary?.counts.folders ?? 0,
      icon: FolderIcon,
      to: '/documents',
    },
    {
      label: t('dashboard:stats.favorites'),
      value: summary?.counts.favorites ?? 0,
      icon: Star,
      to: '/documents?filter=favorites',
    },
  ];

  const hasFavorites =
    (summary?.favoriteDocuments.length ?? 0) > 0 ||
    (summary?.favoriteCharacters.length ?? 0) > 0;

  return (
    <>
      <div className="space-y-7 sm:space-y-9">
        {/* Editorial Hero Banner */}
        <section className="lk-dark-panel relative flex flex-col gap-5 overflow-hidden rounded-3xl border border-[#2E2E2E] bg-[#151515] p-5 text-ink sm:p-8 md:min-h-[17rem] md:justify-center">
          <div className="relative z-10 min-w-0 space-y-2 md:max-w-[52%]">
            <p className="flex items-center gap-2 text-xs font-medium capitalize tracking-wide text-ink-muted">
              <span aria-hidden="true" className="text-[11px] leading-none">
                ✦
              </span>
              <span>{todayFormatted}</span>
            </p>
            <h1 className="break-words font-serif text-3xl font-semibold tracking-tight text-ink sm:text-4xl lg:text-[2.75rem] lg:leading-[1.12]">
              {t(`dashboard:${greetingKey}`, { username: displayUsername })}{' '}
              <span
                aria-hidden="true"
                className="inline-block align-middle text-xl leading-none text-ink-muted sm:text-2xl"
              >
                ✦
              </span>
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-ink-muted">
              {t('dashboard:subtitle')}
            </p>
            <div className="pt-2" aria-hidden="true">
              <span className="block h-px w-14 bg-border" />
            </div>

            {/* Mobile-only quick actions (desktop has them in the top bar) */}
            <div className="flex flex-wrap items-center gap-2 pt-3 sm:hidden">
              <button
                type="button"
                disabled={creatingDoc}
                onClick={() => void handleNewDocument()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-60"
              >
                <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('dashboard:shortcuts.newDocument')}</span>
              </button>
              <Link
                to="/characters/new"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface-muted"
              >
                <UserPlus className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                <span>{t('dashboard:shortcuts.newCharacter')}</span>
              </Link>
            </div>
          </div>

          <DashboardHeroArtwork />
        </section>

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
              <span>
                {t('dashboard:loadError')}{' '}
                <span className="text-ink-muted">
                  {t(`errors:${errorCode}` as 'errors:unknown_error')}
                </span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('dashboard:retry')}</span>
            </button>
          </div>
        )}

        {/* Metrics row */}
        <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.label}
                to={card.to}
                className="group flex min-w-0 items-center justify-between gap-2 rounded-2xl border-[1.5px] border-ink/25 bg-surface px-3 py-3.5 transition-colors hover:border-ink-muted hover:bg-surface-muted/40 sm:gap-3 sm:px-5 sm:py-4"
              >
                <div className="flex min-w-0 items-center gap-2.5 sm:gap-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-paper text-ink transition-colors group-hover:bg-surface-muted">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-ink-muted">
                      {card.label}
                    </p>
                    <p className="mt-0.5 font-serif text-2xl font-semibold leading-none text-ink sm:text-3xl">
                      {loading ? '…' : formatNumber(card.value, activeLanguage)}
                    </p>
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className="hidden shrink-0 text-xs leading-none text-ink-muted/70 transition-transform group-hover:scale-110 group-hover:text-ink sm:inline"
                >
                  ✦
                </span>
              </Link>
            );
          })}
        </section>

        {/* Continue Editing / Reading */}
        <section className="space-y-4">
          <EditorialSectionHeading
            title={t('dashboard:sections.continueEditing')}
            viewAllTo="/documents"
            viewAllLabel={t('dashboard:sections.viewAll')}
          />

          {loading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-36 animate-pulse rounded-2xl border border-border bg-surface/60"
                />
              ))}
            </div>
          ) : summary && summary.continueEditing.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {summary.continueEditing.slice(0, 3).map((doc) => {
                const folder = doc.folder_id ? folderMap.get(doc.folder_id) : null;
                const displayTitle = doc.title.trim() || t('documents:untitled');
                const excerpt = extractMarkdownExcerpt(doc.content, 115);
                const timestamp = doc.last_opened_at ?? doc.updated_at;
                return (
                  <Link
                    key={doc.id}
                    to={`/documents/${doc.id}`}
                    className="lk-card group flex min-h-[148px] min-w-0 overflow-hidden rounded-2xl border-[1.5px] border-ink/25 bg-surface hover:border-ink-muted hover:shadow-xs"
                  >
                    <DocumentCardThumbnail seed={doc.id} />

                    <div className="flex min-w-0 flex-1 flex-col justify-between p-3.5">
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <h3 title={displayTitle} className="min-w-0 truncate font-serif text-lg font-semibold text-ink group-hover:underline group-hover:underline-offset-4">
                            {displayTitle}
                          </h3>
                          {doc.is_favorite && (
                            <Star
                              className="mt-0.5 h-4 w-4 shrink-0 fill-ink text-ink"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <p className="line-clamp-3 text-xs leading-relaxed text-ink-muted">
                          {excerpt || t('documents:empty.noContent')}
                        </p>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2 text-[11px] text-ink-muted">
                        <span
                          className="inline-flex items-center gap-1"
                          title={formatDateTime(timestamp, activeLanguage)}
                        >
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {t('dashboard:openedAt', {
                            time: formatRelativeTime(timestamp, activeLanguage),
                          })}
                        </span>
                        {folder && (
                          <span className="inline-flex max-w-[130px] items-center gap-1 rounded-md bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                            <FolderIcon
                              className="h-3 w-3 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="truncate">{folder.name}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-border bg-surface/60 px-5 py-8 text-center">
              <p className="font-serif text-base font-medium text-ink">
                {t('dashboard:empty.continueEditingTitle')}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {t('dashboard:empty.continueEditingDescription')}
              </p>
            </div>
          )}
        </section>

        {/* Recent Documents & Recent Characters */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Recent Documents */}
          <div className="lk-dark-panel flex min-w-0 flex-col space-y-4 rounded-2xl border border-[#2E2E2E] bg-[#151515] p-4 text-ink sm:p-6">
            <EditorialSectionHeading
              title={t('dashboard:sections.recentDocuments')}
              viewAllTo="/documents"
              viewAllLabel={t('dashboard:sections.viewAll')}
            />

            <div className="flex flex-1 flex-col border-t border-border pt-3">
              {loading ? (
                <div className="space-y-2.5">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="h-12 animate-pulse rounded-xl bg-surface-muted/70"
                    />
                  ))}
                </div>
              ) : summary && summary.recentDocuments.length > 0 ? (
                <ul className="divide-y divide-border/70">
                  {summary.recentDocuments.map((doc) => {
                    const folder = doc.folder_id
                      ? folderMap.get(doc.folder_id)
                      : null;
                    const displayTitle =
                      doc.title.trim() || t('documents:untitled');
                    return (
                      <li key={doc.id}>
                        <Link
                          to={`/documents/${doc.id}`}
                          className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 transition-colors hover:bg-surface-muted/70"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-paper text-ink-muted">
                              <FileText className="h-4 w-4" aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <p title={displayTitle} className="truncate font-serif text-base font-medium text-ink">
                                {displayTitle}
                              </p>
                              <p className="truncate text-xs text-ink-muted">
                                {folder ? `${folder.name} · ` : ''}
                                <span
                                  title={formatDateTime(
                                    doc.updated_at,
                                    activeLanguage
                                  )}
                                >
                                  {t('dashboard:updatedAt', {
                                    time: formatRelativeTime(
                                      doc.updated_at,
                                      activeLanguage
                                    ),
                                  })}
                                </span>
                              </p>
                            </div>
                          </div>
                          {doc.is_favorite && (
                            <Star
                              className="h-3.5 w-3.5 shrink-0 fill-ink text-ink"
                              aria-hidden="true"
                            />
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
                  <p className="font-serif text-base font-medium text-ink">
                    {t('dashboard:empty.recentDocumentsTitle')}
                  </p>
                  <p className="mt-1 max-w-xs text-xs text-ink-muted">
                    {t('dashboard:empty.recentDocumentsDescription')}
                  </p>
                  <button
                    type="button"
                    disabled={creatingDoc}
                    onClick={() => void handleNewDocument()}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-fg hover:bg-accent-hover"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('dashboard:shortcuts.newDocument')}</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Recent Characters */}
          <div className="lk-dark-panel flex min-w-0 flex-col space-y-4 rounded-2xl border border-[#2E2E2E] bg-[#151515] p-4 text-ink sm:p-6">
            <EditorialSectionHeading
              title={t('dashboard:sections.recentCharacters')}
              viewAllTo="/characters"
              viewAllLabel={t('dashboard:sections.viewAll')}
            />

            <div className="flex flex-1 flex-col border-t border-border pt-3">
              {loading ? (
                <div className="space-y-2.5">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="h-12 animate-pulse rounded-xl bg-surface-muted/70"
                    />
                  ))}
                </div>
              ) : summary && summary.recentCharacters.length > 0 ? (
                <ul className="divide-y divide-border/70">
                  {summary.recentCharacters.map((char) => (
                    <li key={char.id}>
                      <Link
                        to={`/characters/${char.id}`}
                        className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 transition-colors hover:bg-surface-muted/70"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <CharacterAvatar
                            avatarPath={char.avatar_path}
                            name={
                              char.full_name.trim() ||
                              t('dashboard:character.unnamed')
                            }
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-serif text-base font-medium text-ink">
                              {char.full_name.trim() ||
                                t('dashboard:character.unnamed')}
                            </p>
                            <p className="truncate text-xs text-ink-muted">
                              {char.universe?.trim() ||
                                t('dashboard:character.noUniverse')}
                              {' · '}
                              <span
                                title={formatDateTime(
                                  char.updated_at,
                                  activeLanguage
                                )}
                              >
                                {t('dashboard:updatedAt', {
                                  time: formatRelativeTime(
                                    char.updated_at,
                                    activeLanguage
                                  ),
                                })}
                              </span>
                            </p>
                          </div>
                        </div>
                        {char.is_favorite && (
                          <Star
                            className="h-3.5 w-3.5 shrink-0 fill-ink text-ink"
                            aria-hidden="true"
                          />
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
                  <p className="font-serif text-base font-medium text-ink">
                    {t('dashboard:empty.recentCharactersTitle')}
                  </p>
                  <p className="mt-1 max-w-xs text-xs text-ink-muted">
                    {t('dashboard:empty.recentCharactersDescription')}
                  </p>
                  <button
                    type="button"
                    onClick={() => setCharacterModalOpen(true)}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
                  >
                    <UserPlus
                      className="h-3.5 w-3.5 text-ink-muted"
                      aria-hidden="true"
                    />
                    <span>{t('dashboard:shortcuts.newCharacter')}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Favorites */}
        <section className="space-y-4">
          <EditorialSectionHeading
            title={t('dashboard:sections.favorites')}
            viewAllTo="/documents?filter=favorites"
            viewAllLabel={t('dashboard:sections.viewAll')}
          />

          <div className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
            {loading ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-16 animate-pulse rounded-xl bg-surface-muted/70"
                  />
                ))}
              </div>
            ) : hasFavorites && summary ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {summary.favoriteDocuments.map((doc) => (
                  <Link
                    key={doc.id}
                    to={`/documents/${doc.id}`}
                    className="flex items-center gap-3 rounded-xl border border-border bg-paper/70 px-3.5 py-3 transition-colors hover:border-ink-muted/60 hover:bg-paper"
                  >
                    <FileText
                      className="h-4 w-4 shrink-0 text-ink-muted"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-serif text-sm font-medium text-ink">
                        {doc.title.trim() || t('documents:untitled')}
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        {t('dashboard:documentBadge')} ·{' '}
                        {formatRelativeTime(doc.updated_at, activeLanguage)}
                      </p>
                    </div>
                  </Link>
                ))}
                {summary.favoriteCharacters.map((char) => (
                  <Link
                    key={char.id}
                    to={`/characters/${char.id}`}
                    className="flex items-center gap-3 rounded-xl border border-border bg-paper/70 px-3.5 py-3 transition-colors hover:border-ink-muted/60 hover:bg-paper"
                  >
                    <CharacterAvatar
                      avatarPath={char.avatar_path}
                      name={
                        char.full_name.trim() || t('dashboard:character.unnamed')
                      }
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-serif text-sm font-medium text-ink">
                        {char.full_name.trim() ||
                          t('dashboard:character.unnamed')}
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        {t('dashboard:character.badge')}
                        {char.universe ? ` · ${char.universe}` : ''}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="py-7 text-center">
                <p className="font-serif text-base font-medium text-ink">
                  {t('dashboard:empty.favoritesTitle')}
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  {t('dashboard:empty.favoritesDescription')}
                </p>
              </div>
            )}
          </div>
        </section>
      </div>

      <QuickCharacterModal
        open={characterModalOpen}
        onClose={() => setCharacterModalOpen(false)}
        onCreated={(created) => navigate(`/characters/${created.id}`)}
      />
    </>
  );
}
