import { Link } from 'react-router-dom';
import { CheckCircle2, Settings, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/layout/AppShell';
import { useAuth } from '../contexts/AuthContext';
import { getActiveLanguage } from '../i18n';
import { SUPPORTED_LANGUAGES } from '../i18n/languages';

function getGreetingKey(hour: number): 'home.greetingMorning' | 'home.greetingAfternoon' | 'home.greetingEvening' {
  if (hour < 12) return 'home.greetingMorning';
  if (hour < 18) return 'home.greetingAfternoon';
  return 'home.greetingEvening';
}

export function HomePage() {
  const { t } = useTranslation('common');
  const { profile, displayUsername } = useAuth();
  const activeLanguage = getActiveLanguage();

  const username = displayUsername;
  const greetingKey = getGreetingKey(new Date().getHours());

  const formattedDate = profile?.created_at
    ? new Intl.DateTimeFormat(activeLanguage, {
        dateStyle: 'medium',
      }).format(new Date(profile.created_at))
    : '';

  const languageEndonym =
    SUPPORTED_LANGUAGES.find((l) => l.code === (profile?.language ?? activeLanguage))
      ?.endonym ?? 'English';

  return (
    <AppShell>
      <div className="space-y-8">
        <section className="space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success-soft px-3 py-1 text-xs font-medium text-success">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('home.statusActive')}</span>
          </div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            {t(greetingKey, { username })}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-ink-muted sm:text-base">
            {t('home.subtitle')}
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <User className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-serif text-lg font-semibold text-ink">
                  {t('home.accountCardTitle')}
                </h2>
                {formattedDate && (
                  <p className="text-xs text-ink-muted">
                    {t('home.memberSince', { date: formattedDate })}
                  </p>
                )}
              </div>
            </div>

            <Link
              to="/settings"
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
              <span>{t('home.manageSettings')}</span>
            </Link>
          </div>

          <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-border pt-5 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-paper/70 p-4">
              <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                {t('home.usernameLabel')}
              </dt>
              <dd className="mt-1 font-mono text-sm font-semibold text-ink">
                {username ? `@${username}` : '—'}
              </dd>
            </div>
            <div className="rounded-xl border border-border bg-paper/70 p-4">
              <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                {t('home.languageLabel')}
              </dt>
              <dd className="mt-1 text-sm font-semibold text-ink">
                {languageEndonym}
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </AppShell>
  );
}
