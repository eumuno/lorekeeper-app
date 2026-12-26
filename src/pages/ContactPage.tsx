// Author: EuMuno (@eumuno)

import { Link } from 'react-router-dom';
import { ArrowLeft, Coffee, Github, Mail } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BrandLogo } from '../components/common/BrandLogo';
import { LanguageSwitcher } from '../components/common/LanguageSwitcher';
import { ThemeToggle } from '../components/common/ThemeToggle';
import { AppShell } from '../components/layout/AppShell';
import { SiteFooter } from '../components/layout/SiteFooter';
import { useAuth } from '../contexts/AuthContext';

const CONTACT_EMAIL = 'brunarosasup@gmail.com';
const GITHUB_URL = 'https://github.com/eumuno';
const KOFI_URL = 'https://ko-fi.com/eumuno';

const linkButtonClass =
  'inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-surface-muted';

export function ContactPage() {
  const { t } = useTranslation(['contact', 'common']);
  const { session, isSigningUp } = useAuth();
  const isAuthenticated = Boolean(session) && !isSigningUp;

  const pageBody = (
    <article className="mx-auto w-full max-w-3xl space-y-8">
      <div className="space-y-3">
        <Link
          to={isAuthenticated ? '/' : '/login'}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {isAuthenticated
              ? t('contact:backToApp')
              : t('contact:backToSignIn')}
          </span>
        </Link>
        <div className="space-y-2">
          <p aria-hidden="true" className="text-xs font-medium text-ink-muted">
            ✦
          </p>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            {t('contact:title')}
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted">
            {t('contact:subtitle')}
          </p>
        </div>
      </div>

      <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
        <h2 className="font-serif text-xl font-semibold text-ink">
          {t('contact:email.title')}
        </h2>
        <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">
          {t('contact:email.body')}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <a href={`mailto:${CONTACT_EMAIL}`} className={linkButtonClass}>
            <Mail className="h-4 w-4" aria-hidden="true" />
            <span>{t('contact:email.action')}</span>
          </a>
          <span className="text-sm text-ink-muted">{CONTACT_EMAIL}</span>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
        <h2 className="font-serif text-xl font-semibold text-ink">
          {t('contact:tips.title')}
        </h2>
        <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">
          {t('contact:tips.body')}
        </p>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
        <h2 className="font-serif text-xl font-semibold text-ink">
          {t('contact:support.title')}
        </h2>
        <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">
          {t('contact:support.body')}
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={linkButtonClass}
          >
            <Github className="h-4 w-4" aria-hidden="true" />
            <span>{t('contact:support.github')}</span>
            <span className="sr-only">{t('contact:support.external')}</span>
          </a>
          <a
            href={KOFI_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={linkButtonClass}
          >
            <Coffee className="h-4 w-4" aria-hidden="true" />
            <span>{t('contact:support.kofi')}</span>
            <span className="sr-only">{t('contact:support.external')}</span>
          </a>
        </div>
      </section>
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
