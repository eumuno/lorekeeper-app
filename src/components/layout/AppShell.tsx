import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, BookOpen, LogOut, Settings, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { LanguageSwitcher } from '../common/LanguageSwitcher';
import { ThemeToggle } from '../common/ThemeToggle';

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const { t } = useTranslation(['common', 'errors']);
  const {
    displayUsername,
    signOut,
    languageSyncWarning,
    languageSyncError,
    dismissLanguageSyncWarning,
  } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      navigate('/login', { replace: true });
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-4 sm:gap-6">
            <Link to="/" className="flex items-center gap-2.5 shrink-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <BookOpen className="h-5 w-5" aria-hidden="true" />
              </div>
              <span className="font-serif text-xl font-semibold tracking-tight text-ink">
                {t('appName')}
              </span>
            </Link>

            <nav className="flex items-center gap-1" aria-label={t('nav.home')}>
              <Link
                to="/"
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                  location.pathname === '/'
                    ? 'bg-accent-soft text-ink'
                    : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
                }`}
              >
                {t('nav.home')}
              </Link>
              <Link
                to="/settings"
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                  location.pathname === '/settings'
                    ? 'bg-accent-soft text-ink'
                    : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
                }`}
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">{t('nav.settings')}</span>
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {displayUsername && (
              <span className="hidden rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-medium text-ink-muted md:inline-block">
                @{displayUsername}
              </span>
            )}
            <ThemeToggle />
            <LanguageSwitcher />
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              aria-label={t('nav.signOut')}
              title={t('nav.signOut')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-surface-muted disabled:opacity-60"
            >
              <LogOut className="h-4 w-4 text-ink-muted" aria-hidden="true" />
              <span className="hidden sm:inline">
                {signingOut ? t('nav.signingOut') : t('nav.signOut')}
              </span>
            </button>
          </div>
        </div>
      </header>

      {languageSyncWarning && (
        <div className="border-b border-warning/30 bg-warning-soft">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5 text-xs text-ink sm:px-6">
            <div className="flex items-center gap-2">
              <AlertTriangle
                className="h-4 w-4 shrink-0 text-warning"
                aria-hidden="true"
              />
              <span>
                {t('common:language.syncWarning')}
                {languageSyncError ? ` ${t(`errors:${languageSyncError}`)}` : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={dismissLanguageSyncWarning}
              aria-label={t('actions.close')}
              className="rounded p-1 text-ink-muted hover:bg-border/40 hover:text-ink"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
        {children}
      </main>
    </div>
  );
}
