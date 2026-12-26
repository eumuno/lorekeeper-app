// Author: EuMuno (@eumuno)

import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BrandLogo } from '../common/BrandLogo';
import { LanguageSwitcher } from '../common/LanguageSwitcher';
import { ThemeToggle } from '../common/ThemeToggle';
import { SiteFooter } from '../layout/SiteFooter';

interface AuthLayoutProps {
  children: ReactNode;
}

export function AuthLayout({ children }: AuthLayoutProps) {
  const { t } = useTranslation('common');

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Link
          to="/login"
          className="flex items-center gap-2.5 focus-visible:rounded-lg"
          title={t('appName')}
        >
          <BrandLogo
            variant="icon"
            surface="auto"
            className="h-9 w-9 object-contain"
            alt={t('appName')}
          />
          <span className="font-serif text-xl font-semibold tracking-tight text-ink">
            {t('appName')}
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <LanguageSwitcher />
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6">
        <div className="w-full max-w-md">
          <div className="mb-6 flex flex-col items-center">
            <BrandLogo
              variant="full"
              surface="auto"
              className="h-24 w-auto object-contain"
              alt={t('appName')}
            />
            <div
              className="mt-3 flex w-36 items-center gap-2.5"
              aria-hidden="true"
            >
              <span className="h-px flex-1 bg-border" />
              <span className="text-[11px] leading-none text-ink-muted">✦</span>
              <span className="h-px flex-1 bg-border" />
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8">
            {children}
          </div>

          <p className="mt-6 text-center font-serif text-sm italic text-ink-muted">
            ✦ {t('appTagline')} ✦
          </p>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
