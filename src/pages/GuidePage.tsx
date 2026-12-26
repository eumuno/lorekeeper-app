// Author: EuMuno (@eumuno)

import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BrandLogo } from '../components/common/BrandLogo';
import { LanguageSwitcher } from '../components/common/LanguageSwitcher';
import { ThemeToggle } from '../components/common/ThemeToggle';
import { MarkdownPreview } from '../components/editor/MarkdownPreview';
import { AppShell } from '../components/layout/AppShell';
import { SiteFooter } from '../components/layout/SiteFooter';
import { useAuth } from '../contexts/AuthContext';

const SECTION_IDS = [
  'headings',
  'emphasis',
  'paragraphs',
  'lists',
  'tasks',
  'links',
  'images',
  'quotes',
  'code',
  'tables',
  'rules',
  'escaping',
  'htmlInline',
  'htmlDetails',
  'htmlBlocks',
  'htmlTables',
  'notAllowed',
] as const;

// Sections whose preview would need remote content or only show removed output
const SOURCE_ONLY_SECTIONS: ReadonlySet<string> = new Set(['images']);

export function GuidePage() {
  const { t } = useTranslation(['guide', 'common']);
  const { session, isSigningUp } = useAuth();
  const isAuthenticated = Boolean(session) && !isSigningUp;

  const pageBody = (
    <article className="mx-auto w-full max-w-4xl space-y-8">
      <div className="space-y-3">
        <Link
          to={isAuthenticated ? '/' : '/login'}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {isAuthenticated ? t('guide:page.backToApp') : t('guide:page.backToSignIn')}
          </span>
        </Link>
        <div className="space-y-2">
          <p aria-hidden="true" className="text-xs font-medium text-ink-muted">
            ✦
          </p>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            {t('guide:page.title')}
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted">
            {t('guide:page.subtitle')}
          </p>
        </div>
      </div>

      <nav
        aria-label={t('guide:page.toc')}
        className="rounded-2xl border border-border bg-surface/70 p-5"
      >
        <p className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
          {t('guide:page.toc')}
        </p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {SECTION_IDS.map((id) => (
            <li key={id}>
              <a
                href={`#guide-${id}`}
                className="inline-block rounded-full border border-border bg-surface px-3 py-1 text-xs text-ink transition-colors hover:bg-surface-muted"
              >
                {t(`guide:sections.${id}.title`)}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="space-y-5">
        {SECTION_IDS.map((id) => {
          const example = t(`guide:sections.${id}.example`);
          return (
            <section
              key={id}
              id={`guide-${id}`}
              className="scroll-mt-24 rounded-2xl border border-border bg-surface p-5 sm:p-6"
            >
              <h2 className="font-serif text-xl font-semibold text-ink">
                {t(`guide:sections.${id}.title`)}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                {t(`guide:sections.${id}.description`)}
              </p>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div className="min-w-0">
                  <p className="mb-1.5 text-xs font-semibold tracking-wide text-ink-muted uppercase">
                    {t('guide:page.youType')}
                  </p>
                  <pre className="overflow-x-auto rounded-xl border border-border bg-paper p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-ink">
                    {example}
                  </pre>
                </div>
                <div className="min-w-0">
                  <p className="mb-1.5 text-xs font-semibold tracking-wide text-ink-muted uppercase">
                    {t('guide:page.youGet')}
                  </p>
                  {SOURCE_ONLY_SECTIONS.has(id) ? (
                    <p className="rounded-xl border border-dashed border-border bg-paper/40 p-3 text-xs text-ink-muted">
                      {t('guide:page.noPreview')}
                    </p>
                  ) : (
                    <div className="rounded-xl border border-border bg-paper p-3">
                      <MarkdownPreview content={example} />
                    </div>
                  )}
                </div>
              </div>
            </section>
          );
        })}
      </div>

      <p className="rounded-2xl border border-border bg-surface/70 px-5 py-4 text-sm text-ink-muted">
        {t('guide:page.footerTip')}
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
