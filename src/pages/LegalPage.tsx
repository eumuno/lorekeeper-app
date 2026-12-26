// Author: EuMuno (@eumuno)

import { Link } from 'react-router-dom';
import { ArrowLeft, Mail } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BrandLogo } from '../components/common/BrandLogo';
import { LanguageSwitcher } from '../components/common/LanguageSwitcher';
import { ThemeToggle } from '../components/common/ThemeToggle';
import { AppShell } from '../components/layout/AppShell';
import { SiteFooter } from '../components/layout/SiteFooter';
import { useAuth } from '../contexts/AuthContext';
import { getActiveLanguage } from '../i18n';
import { formatDate } from '../utils/formatters';

export type LegalPageKind = 'terms' | 'privacy' | 'accessibility';

const CONTACT_EMAIL = 'brunarosasup@gmail.com';
const LAST_UPDATED_ISO = '2026-04-01T12:00:00Z';

interface LegalPageProps {
  kind: LegalPageKind;
}

export function LegalPage({ kind }: LegalPageProps) {
  const { t } = useTranslation(['legal', 'common']);
  const { session, isSigningUp } = useAuth();
  const activeLanguage = getActiveLanguage();

  const isAuthenticated = Boolean(session) && !isSigningUp;
  const formattedDate = formatDate(LAST_UPDATED_ISO, activeLanguage, {
    dateStyle: 'long',
  });

  const sections =
    kind === 'terms'
      ? [
          {
            title: t('legal:terms.sections.serviceTitle'),
            body: t('legal:terms.sections.serviceBody'),
          },
          {
            title: t('legal:terms.sections.ownershipTitle'),
            body: t('legal:terms.sections.ownershipBody'),
          },
          {
            title: t('legal:terms.sections.recoveryTitle'),
            body: t('legal:terms.sections.recoveryBody'),
          },
          {
            title: t('legal:terms.sections.conductTitle'),
            body: t('legal:terms.sections.conductBody'),
          },
        ]
      : kind === 'privacy'
        ? [
            {
              title: t('legal:privacy.sections.noPersonalDataTitle'),
              body: t('legal:privacy.sections.noPersonalDataBody'),
            },
            {
              title: t('legal:privacy.sections.isolationTitle'),
              body: t('legal:privacy.sections.isolationBody'),
            },
            {
              title: t('legal:privacy.sections.localStorageTitle'),
              body: t('legal:privacy.sections.localStorageBody'),
            },
            {
              title: t('legal:privacy.sections.noTrackingTitle'),
              body: t('legal:privacy.sections.noTrackingBody'),
            },
          ]
        : [
            {
              title: t('legal:accessibility.sections.commitmentTitle'),
              body: t('legal:accessibility.sections.commitmentBody'),
            },
            {
              title: t('legal:accessibility.sections.controlsTitle'),
              body: t('legal:accessibility.sections.controlsBody'),
            },
            {
              title: t('legal:accessibility.sections.feedbackTitle'),
              body: t('legal:accessibility.sections.feedbackBody'),
            },
          ];

  const pageBody = (
    <article className="mx-auto w-full max-w-3xl space-y-8">
      <div className="space-y-3">
        <Link
          to={isAuthenticated ? '/' : '/login'}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {isAuthenticated ? t('legal:backToApp') : t('legal:backToSignIn')}
          </span>
        </Link>

        <div className="space-y-2">
          <p className="flex items-center gap-2 text-xs font-medium text-ink-muted">
            <span aria-hidden="true">✦</span>
            <span>{t('legal:lastUpdated', { date: formattedDate })}</span>
          </p>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            {t(`legal:${kind}.title`)}
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted">
            {t(`legal:${kind}.subtitle`)}
          </p>
        </div>

        <div className="pt-1" aria-hidden="true">
          <span className="block h-px w-16 bg-border" />
        </div>
      </div>

      <div className="space-y-4">
        {sections.map((section) => (
          <section
            key={section.title}
            className="rounded-2xl border border-border bg-surface p-5 sm:p-6"
          >
            <h2 className="font-serif text-xl font-semibold text-ink">
              {section.title}
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">
              {section.body}
            </p>
          </section>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface/70 px-5 py-4 text-sm text-ink-muted">
        <span>{t('legal:contactPrompt')}</span>
        <a
          href={`mailto:${CONTACT_EMAIL}`}
          className="inline-flex items-center gap-2 font-medium text-ink underline underline-offset-4 transition-colors hover:text-ink-muted"
        >
          <Mail className="h-4 w-4" aria-hidden="true" />
          <span>{CONTACT_EMAIL}</span>
        </a>
      </div>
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
