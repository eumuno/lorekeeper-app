import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Download,
  Globe,
  KeyRound,
  Loader2,
  Moon,
  Sun,
  User,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/layout/AppShell';
import { PasswordInput } from '../components/common/PasswordInput';
import { PasswordStrengthMeter } from '../components/common/PasswordStrengthMeter';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { getActiveLanguage } from '../i18n';
import { SUPPORTED_LANGUAGES } from '../i18n/languages';
import { changePassword } from '../services/authService';
import {
  exportFullLibraryBackup,
  type BackupProgressStage,
} from '../services/backupService';
import type { AppErrorCode } from '../types/auth';
import { mapToErrorCode } from '../utils/errorMapper';
import { formatDateTime } from '../utils/formatters';
import { PASSWORD_MIN_LENGTH } from '../utils/password';

export function SettingsPage() {
  const { t } = useTranslation(['settings', 'common', 'auth', 'export', 'errors']);
  const { user, session, displayUsername, changeLanguage } = useAuth();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();
  const activeLanguage = getActiveLanguage();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorCode, setErrorCode] = useState<AppErrorCode | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const [backupStage, setBackupStage] = useState<BackupProgressStage | null>(null);
  const [backupErrorCode, setBackupErrorCode] = useState<AppErrorCode | null>(null);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);

  async function handleExportBackup() {
    if (!user || backupStage) return;
    setBackupErrorCode(null);
    setBackupStage('fetching');
    try {
      const result = await exportFullLibraryBackup(
        user.id,
        displayUsername,
        (stage) => setBackupStage(stage)
      );
      setLastBackupAt(new Date().toISOString());
      if (result.documentCount === 0 && result.characterCount === 0) {
        showToast(t('export:backup.emptyLibrary'));
      } else {
        showToast(
          t('export:backup.successToast', {
            documents: result.documentCount,
            characters: result.characterCount,
          })
        );
      }
    } catch (error) {
      const code = mapToErrorCode(error, 'backup_export');
      setBackupErrorCode(code);
      showToast(t(`errors:${code}`), 'error');
    } finally {
      setBackupStage(null);
    }
  }

  function getBackupStageLabel(stage: BackupProgressStage | null): string {
    switch (stage) {
      case 'fetching':
        return t('export:backup.progressFetching');
      case 'documents':
        return t('export:backup.progressDocuments');
      case 'characters':
        return t('export:backup.progressCharacters');
      case 'compressing':
        return t('export:backup.progressCompressing');
      default:
        return t('export:backup.button');
    }
  }

  async function handlePasswordSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorCode(null);
    setValidationError(null);
    setSuccess(false);

    if (!currentPassword) {
      setValidationError(t('auth:validation.currentPasswordRequired'));
      return;
    }

    if (newPassword.length < PASSWORD_MIN_LENGTH) {
      setValidationError(t('auth:validation.passwordTooShort'));
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setValidationError(t('auth:validation.passwordMismatch'));
      return;
    }

    if (!session) {
      setErrorCode('session_expired');
      return;
    }

    setSubmitting(true);
    try {
      await changePassword({
        username: displayUsername,
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setSuccess(true);
    } catch (error) {
      setErrorCode(mapToErrorCode(error, 'password_change'));
    } finally {
      setSubmitting(false);
    }
  }

  const displayError =
    validationError ?? (errorCode ? t(`errors:${errorCode}`) : null);

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl space-y-8">
        <header className="space-y-1.5">
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
            {t('settings:title')}
          </h1>
          <p className="text-sm text-ink-muted">{t('settings:subtitle')}</p>
        </header>

        {/* Appearance & Language */}
        <section className="rounded-2xl border border-border bg-surface p-6 shadow-sm space-y-5">
          <div className="space-y-1">
            <h2 className="font-serif text-xl font-semibold text-ink">
              {t('settings:appearance.title')}
            </h2>
            <p className="text-sm text-ink-muted">
              {t('settings:appearance.description')}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div className="space-y-2.5">
              <span className="block text-sm font-medium text-ink">
                {t('settings:appearance.themeLabel')}
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  aria-pressed={theme === 'light'}
                  className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                    theme === 'light'
                      ? 'border-accent bg-accent-soft text-ink'
                      : 'border-border bg-paper text-ink-muted hover:bg-surface-muted hover:text-ink'
                  }`}
                >
                  <Sun className="h-4 w-4" aria-hidden="true" />
                  <span>{t('common:theme.light')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  aria-pressed={theme === 'dark'}
                  className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                    theme === 'dark'
                      ? 'border-accent bg-accent-soft text-ink'
                      : 'border-border bg-paper text-ink-muted hover:bg-surface-muted hover:text-ink'
                  }`}
                >
                  <Moon className="h-4 w-4" aria-hidden="true" />
                  <span>{t('common:theme.dark')}</span>
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              <span className="flex items-center gap-1.5 text-sm font-medium text-ink">
                <Globe className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                <span>{t('settings:appearance.languageLabel')}</span>
              </span>
              <div className="grid grid-cols-1 gap-2">
                {SUPPORTED_LANGUAGES.map((option) => {
                  const selected = option.code === activeLanguage;
                  return (
                    <button
                      key={option.code}
                      type="button"
                      onClick={() => void changeLanguage(option.code)}
                      aria-pressed={selected}
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors ${
                        selected
                          ? 'border-accent bg-accent-soft text-ink'
                          : 'border-border bg-paper text-ink-muted hover:bg-surface-muted hover:text-ink'
                      }`}
                    >
                      <span>{option.endonym}</span>
                      <span className="text-xs opacity-75">{option.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Account details */}
        <section className="rounded-2xl border border-border bg-surface p-6 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <User className="h-5 w-5 text-accent" aria-hidden="true" />
            <h2 className="font-serif text-xl font-semibold text-ink">
              {t('settings:account.title')}
            </h2>
          </div>
          <div className="rounded-xl border border-border bg-paper/70 p-4">
            <div className="text-xs font-medium uppercase tracking-wider text-ink-muted">
              {t('settings:account.usernameLabel')}
            </div>
            <div className="mt-1 font-mono text-sm font-semibold text-ink">
              {displayUsername ? `@${displayUsername}` : '—'}
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              {t('settings:account.usernameNote')}
            </p>
          </div>
        </section>

        {/* Library Backup (.zip) */}
        <section className="space-y-4 rounded-2xl border border-border bg-surface p-6 shadow-sm">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Archive className="h-5 w-5 text-accent" aria-hidden="true" />
              <h2 className="font-serif text-xl font-semibold text-ink">
                {t('settings:backup.title')}
              </h2>
            </div>
            <p className="text-sm leading-relaxed text-ink-muted">
              {t('settings:backup.description')}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-paper/70 p-4 text-xs text-ink-muted">
            <p className="font-medium text-ink">
              {t('settings:backup.includesLabel')}
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-4">
              <li>{t('settings:backup.includesDocuments')}</li>
              <li>{t('settings:backup.includesCharacters')}</li>
              <li>{t('settings:backup.includesMetadata')}</li>
            </ul>
          </div>

          {backupErrorCode && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-3 text-sm text-danger"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{t(`errors:${backupErrorCode}`)}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={Boolean(backupStage)}
              onClick={() => void handleExportBackup()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {backupStage ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{getBackupStageLabel(backupStage)}</span>
            </button>

            {lastBackupAt && !backupStage && (
              <span className="text-xs text-ink-muted">
                {t('settings:backup.lastExported', {
                  time: formatDateTime(lastBackupAt, activeLanguage),
                })}
              </span>
            )}
          </div>
        </section>

        {/* Change password */}
        <section className="rounded-2xl border border-border bg-surface p-6 shadow-sm space-y-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-accent" aria-hidden="true" />
              <h2 className="font-serif text-xl font-semibold text-ink">
                {t('settings:security.title')}
              </h2>
            </div>
            <p className="text-sm text-ink-muted">
              {t('settings:security.description')}
            </p>
          </div>

          {displayError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-3 text-sm text-danger"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{displayError}</span>
            </div>
          )}

          {success && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-success/30 bg-success-soft px-3.5 py-3 text-sm text-success"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t('settings:security.success')}</span>
            </div>
          )}

          <form
            onSubmit={(e) => void handlePasswordSubmit(e)}
            className="space-y-4"
            noValidate
          >
            <div className="space-y-1.5">
              <label
                htmlFor="settings-current-password"
                className="block text-sm font-medium text-ink"
              >
                {t('settings:security.currentPassword')}
              </label>
              <PasswordInput
                id="settings-current-password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder={t('settings:security.currentPasswordPlaceholder')}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="settings-new-password"
                className="block text-sm font-medium text-ink"
              >
                {t('settings:security.newPassword')}
              </label>
              <PasswordInput
                id="settings-new-password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={t('settings:security.newPasswordPlaceholder')}
              />
              <PasswordStrengthMeter password={newPassword} />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="settings-confirm-new-password"
                className="block text-sm font-medium text-ink"
              >
                {t('settings:security.confirmNewPassword')}
              </label>
              <PasswordInput
                id="settings-confirm-new-password"
                autoComplete="new-password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder={t('settings:security.confirmNewPasswordPlaceholder')}
                hasError={Boolean(
                  confirmNewPassword && newPassword !== confirmNewPassword
                )}
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              <span>
                {submitting
                  ? t('settings:security.submitting')
                  : t('settings:security.submit')}
              </span>
            </button>
          </form>
        </section>
      </div>
    </AppShell>
  );
}
