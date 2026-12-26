// Author: EuMuno (@eumuno)

import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Calendar, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BrandLogo } from '../components/common/BrandLogo';
import { LanguageSwitcher } from '../components/common/LanguageSwitcher';
import { ThemeToggle } from '../components/common/ThemeToggle';
import { AppShell } from '../components/layout/AppShell';
import { SiteFooter } from '../components/layout/SiteFooter';
import { UpdateIllustration } from '../components/updates/UpdateIllustrations';
import { useAuth } from '../contexts/AuthContext';
import { getVisibleUpdates } from '../data/announcements';
import { getActiveLanguage } from '../i18n';
import { formatDate } from '../utils/formatters';

export function UpdatesPage() {
  const { t } = useTranslation(['updates', 'common']);
  const { session, isSigningUp } = useAuth();
  const activeLanguage = getActiveLanguage();
  const isAuthenticated = Boolean(session) && !isSigningUp;

  const updates = useMemo(() => getVisibleUpdates(), []);

  const pageBody = (
    <article className="lk-page-anim mx-auto w-full max-w-4xl space-y-8 pb-8">
      <div className="space-y-3">
        <Link
          to={isAuthenticated ? '/' : '/login'}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {isAuthenticated
              ? t('updates:page.backToApp')
              : t('updates:page.backToSignIn')}
          </span>
        </Link>

        <div className="space-y-2">
          <p aria-hidden="true" className="text-xs font-medium text-ink-muted">
            ✦
          </p>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            {t('updates:page.title')}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">
            {t('updates:page.subtitle')}
          </p>
        </div>
      </div>

      {updates.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-border bg-surface/70 px-6 py-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-ink">
            <Sparkles className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-serif text-xl font-semibold text-ink">
            {t('updates:page.emptyTitle')}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-ink-muted">
            {t('updates:page.emptyBody')}
          </p>
        </section>
      ) : (
        <div className="space-y-6">
          {updates.map((item) => {
            const localized =
              item.content[activeLanguage] ?? item.content.en;
            const formattedDate = formatDate(item.publishedAt, activeLanguage);

            return (
              <section
                key={item.id}
                className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs"
              >
                <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-start sm:gap-6 sm:p-7">
                  {/* Exclusive SVG illustration (sits directly on the surface, no nested card) */}
                  <div className="flex h-24 w-24 shrink-0 items-center justify-center self-center sm:h-28 sm:w-28 sm:self-start">
                    <UpdateIllustration
                      kind={item.illustration}
                      className="h-full w-full"
                    />
                  </div>

                  {/* Editorial copy */}
                  <div className="min-w-0 flex-1 space-y-4">
                    <header className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="inline-flex items-center rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-ink uppercase">
                          {t(`updates:categories.${item.category}`)}
                        </span>
                        <time
                          dateTime={item.publishedAt}
                          className="inline-flex items-center gap-1.5 text-xs text-ink-muted"
                        >
                          <Calendar
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>{formattedDate}</span>
                        </time>
                      </div>

                      <h2 className="font-serif text-xl font-semibold tracking-tight text-ink sm:text-2xl">
                        {localized.title}
                      </h2>
                    </header>

                    <p className="text-sm leading-relaxed text-ink-muted">
                      {localized.intro}
                    </p>

                    {localized.highlights.length > 0 && (
                      <ul className="space-y-2">
                        {localized.highlights.map((highlight, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2.5 rounded-xl border border-border/70 bg-paper/60 px-3.5 py-2.5 text-sm leading-relaxed text-ink"
                          >
                            <span
                              aria-hidden="true"
                              className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
                            />
                            <span>{highlight}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {localized.outro && (
                      <p className="text-sm leading-relaxed text-ink-muted">
                        {localized.outro}
                      </p>
                    )}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      <p className="text-center text-xs text-ink-muted">
        {t('updates:page.retentionNote')}
      </p>
    </article>
  );

  if (isAuthenticated) {
    return <AppShell>{pageBody}</AppShell>;
  }

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Link
          to="/login"
          className="flex items-center gap-2.5 focus-visible:rounded-lg"
          title={t('common:appName')}
        >
          <BrandLogo
            variant="icon"
            surface="auto"
            className="h-9 w-9 object-contain"
            alt={t('common:appName')}
          />
          <span className="font-serif text-xl font-semibold tracking-tight text-ink">
            {t('common:appName')}
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <LanguageSwitcher />
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {pageBody}
      </main>

      <SiteFooter />
    </div>
  );
}
