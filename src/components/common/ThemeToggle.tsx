// Author: EuMuno (@eumuno)

import { Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../contexts/ThemeContext';

export function ThemeToggle() {
  const { t } = useTranslation('common');
  const { theme, setTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <div
      role="group"
      aria-label={t('theme.toggleGroupAriaLabel')}
      className="inline-flex h-9 items-center rounded-full border border-border bg-surface p-0.5"
    >
      <button
        type="button"
        onClick={() => setTheme('light')}
        aria-label={t('theme.switchToLight')}
        aria-pressed={!isDark}
        title={t('theme.light')}
        className={`inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
          !isDark
            ? 'bg-ink text-paper shadow-xs'
            : 'text-ink-muted hover:text-ink'
        }`}
      >
        <Sun className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => setTheme('dark')}
        aria-label={t('theme.switchToDark')}
        aria-pressed={isDark}
        title={t('theme.dark')}
        className={`inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
          isDark
            ? 'bg-accent text-accent-fg shadow-xs'
            : 'text-ink-muted hover:text-ink'
        }`}
      >
        <Moon className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
