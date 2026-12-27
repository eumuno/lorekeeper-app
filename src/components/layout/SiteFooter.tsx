// Author: EuMuno (@eumuno)

import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

const BASE_YEAR = 2026;

function getCopyrightYears(): string {
  const currentYear = new Date().getFullYear();
  return currentYear > BASE_YEAR ? `${BASE_YEAR}-${currentYear}` : `${BASE_YEAR}`;
}

export function SiteFooter() {
  const { t } = useTranslation('common');
  const years = getCopyrightYears();

  return (
    <footer className="lk-no-print mt-auto border-t border-border/80 bg-paper">
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-ink-muted sm:flex-row sm:px-6">
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="text-[11px] opacity-80">
            ✦
          </span>
          <span>
            {t('footer.copyright', { years })}
          </span>
        </div>

        <nav
          aria-label={t('footer.navAriaLabel')}
          className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2"
        >
          <Link
            to="/terms"
            className="transition-colors hover:text-ink"
          >
            {t('footer.terms')}
          </Link>
          <Link
            to="/privacy"
            className="transition-colors hover:text-ink"
          >
            {t('footer.privacy')}
          </Link>
          <Link
            to="/accessibility"
            className="transition-colors hover:text-ink"
          >
            {t('footer.accessibility')}
          </Link>
          <Link
            to="/guide"
            className="transition-colors hover:text-ink"
          >
            {t('footer.guide')}
          </Link>
          <Link
            to="/updates"
            className="transition-colors hover:text-ink"
          >
            {t('footer.updates')}
          </Link>
          <Link
            to="/contact"
            className="transition-colors hover:text-ink"
          >
            {t('footer.contact')}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
