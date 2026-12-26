// Author: EuMuno (@eumuno)

import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BrandLogo } from '../components/common/BrandLogo';
import { LanguageSwitcher } from '../components/common/LanguageSwitcher';
import { ThemeToggle } from '../components/common/ThemeToggle';
import { SiteFooter } from '../components/layout/SiteFooter';
import { UpdateHighlights } from '../components/updates/UpdateHighlights';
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
    <article className="lk-page-anim mx-auto w-full max-w-4xl space-y-8 pb-8 sm:space-y-10">
      <div className="space-y-3">
        <Link
          to={isAuthenticated ? '/' : '/login'}
          className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-ink-muted transition-colors hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {isAuthenticated
              ? t('updates:page.backToApp')
              : t('updates:page.backToSignIn')}
          </span>
        </Link>

        <div className="space-y-2">
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            {t('updates:page.title')}
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-ink-muted">
            {t('updates:page.subtitle')}
          </p>
        </div>
      </div>

      {updates.length === 0 ? (
        <section className="rounded-2xl border border-border bg-surface px-5 py-8 text-center sm:py-12">
          <UpdateIllustration kind="sparkles" className="mx-auto h-28 w-36" />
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
            const formattedDate = formatDate(item.publishedAt, activeLanguage, {
              dateStyle: 'long',
            });

            return (
              <section
                key={item.id}
                className="overflow-hidden rounded-2xl border border-border bg-surface sm:grid sm:grid-cols-[minmax(9rem,1fr)_minmax(0,3fr)]"
              >
                <div className="lk-update-art flex items-start justify-center border-b border-border px-5 py-3 sm:border-r sm:border-b-0 sm:py-9">
                  <UpdateIllustration
                    kind={item.illustration}
                    className="h-32 w-full max-w-44 sm:h-auto"
                  />
                </div>

                <div className="min-w-0 space-y-4 p-5 text-sm leading-relaxed text-ink sm:p-8 sm:text-base">
                  <header className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="rounded-full border border-border bg-paper px-2.5 py-0.5 text-xs font-semibold text-ink">
                        {t(`updates:categories.${item.category}`)}
                      </span>
                      <time
                        dateTime={item.publishedAt}
                        className="text-xs text-ink-muted"
                      >
                        {formattedDate}
                      </time>
                    </div>

                    <h2 className="font-serif text-2xl leading-tight font-semibold tracking-tight text-ink sm:text-3xl">
                      {localized.title}
                    </h2>
                  </header>

                  <p className="text-ink-muted">{localized.intro}</p>

                  <UpdateHighlights items={localized.highlights} />

                  {localized.outro && (
                    <p className="text-ink-muted">{localized.outro}</p>
                  )}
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
    return pageBody;
  }

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2 px-3 py-4 sm:gap-3 sm:px-6">
        <Link
          to="/login"
          className="flex items-center gap-1.5 focus-visible:rounded-lg sm:gap-2.5"
          title={t('common:appName')}
        >
          <BrandLogo
            variant="icon"
            surface="auto"
            className="size-7 shrink-0 object-contain sm:size-9"
            alt={t('common:appName')}
          />
          <span className="font-serif text-lg font-semibold tracking-tight text-ink sm:text-xl">
            {t('common:appName')}
          </span>
        </Link>
        <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap sm:gap-2">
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
