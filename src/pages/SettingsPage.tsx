// Author: EuMuno (@eumuno)

import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Accessibility,
  AlertCircle,
  AlertTriangle,
  Archive,
  Camera,
  CheckCircle2,
  Contrast,
  Download,
  Globe,
  KeyRound,
  Loader2,
  Moon,
  Sun,
  Trash2,
  Type,
  User,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PasswordInput } from '../components/common/PasswordInput';
import { PasswordStrengthMeter } from '../components/common/PasswordStrengthMeter';
import { UserAvatar } from '../components/common/UserAvatar';
import { useAuth } from '../contexts/AuthContext';
import { useTheme, type FontSizeScale } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { getActiveLanguage } from '../i18n';
import { SUPPORTED_LANGUAGES } from '../i18n/languages';
import { changePassword } from '../services/authService';
import {
  exportFullLibraryBackup,
  type BackupProgress,
} from '../services/backupService';
import {
  deleteCharacterAvatar,
  uploadUserAvatar,
} from '../services/storageService';
import type { AppErrorCode } from '../types/auth';
import { mapToErrorCode } from '../utils/errorMapper';
import { formatDateTime } from '../utils/formatters';
import { PASSWORD_MIN_LENGTH } from '../utils/password';

const FONT_SIZE_OPTIONS: FontSizeScale[] = ['sm', 'md', 'lg', 'xl'];

export function SettingsPage() {
  const { t } = useTranslation(['settings', 'common', 'auth', 'export', 'errors']);
  const {
    user,
    session,
    displayUsername,
    profileAvatarPath,
    changeLanguage,
    updateAvatarPath,
  } = useAuth();
  const {
    theme,
    setTheme,
    highContrast,
    toggleHighContrast,
    fontSize,
    setFontSize,
  } = useTheme();
  const { showToast } = useToast();
  const activeLanguage = getActiveLanguage();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [avatarBusy, setAvatarBusy] = useState<'upload' | 'remove' | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorCode, setErrorCode] = useState<AppErrorCode | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const [backupProgress, setBackupProgress] = useState<BackupProgress | null>(
    null
  );
  const [backupErrorCode, setBackupErrorCode] = useState<AppErrorCode | null>(
    null
  );
  const [lastBackup, setLastBackup] = useState<{
    exportedAt: string;
    isPartial: boolean;
    failedImageCount: number;
  } | null>(null);

  async function handleAvatarFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !user || avatarBusy) return;

    const previousPath = profileAvatarPath;
    setAvatarBusy('upload');
    try {
      const nextPath = await uploadUserAvatar(user.id, file);
      await updateAvatarPath(nextPath);
      if (previousPath) {
        await deleteCharacterAvatar(previousPath, { silent: true });
      }
      showToast(t('settings:account.avatarUpdatedToast'));
    } catch (error) {
      const code = mapToErrorCode(error, 'image_upload');
      showToast(t(`errors:${code}`), 'error');
    } finally {
      setAvatarBusy(null);
    }
  }

  async function handleRemoveAvatar() {
    if (!profileAvatarPath || avatarBusy) return;
    const previousPath = profileAvatarPath;
    setAvatarBusy('remove');
    try {
      await updateAvatarPath(null);
      await deleteCharacterAvatar(previousPath, { silent: true });
      showToast(t('settings:account.avatarRemovedToast'));
    } catch (error) {
      const code = mapToErrorCode(error, 'image_delete');
      showToast(t(`errors:${code}`), 'error');
    } finally {
      setAvatarBusy(null);
    }
  }

  async function handleExportBackup() {
    if (!user || backupProgress) return;
    setBackupErrorCode(null);
    setBackupProgress({ stage: 'fetching' });
    try {
      const result = await exportFullLibraryBackup(
        user.id,
        displayUsername,
        (progress) => setBackupProgress(progress)
      );
      setLastBackup({
        exportedAt: new Date().toISOString(),
        isPartial: result.isPartial,
        failedImageCount: result.failedImages.length,
      });

      if (result.isPartial) {
        showToast(
          t('export:backup.partialToast', {
            count: result.failedImages.length,
          }),
          'info'
        );
      } else if (result.documentCount === 0 && result.characterCount === 0) {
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
      setBackupProgress(null);
    }
  }

  function getBackupStageLabel(progress: BackupProgress | null): string {
    if (!progress) return t('export:backup.button');
    switch (progress.stage) {
      case 'fetching':
        return t('export:backup.progressFetching');
      case 'documents':
        return t('export:backup.progressDocuments');
      case 'images':
        if (
          typeof progress.completed === 'number' &&
          typeof progress.total === 'number' &&
          progress.total > 0
        ) {
          return t('export:backup.progressImagesCount', {
            completed: progress.completed,
            total: progress.total,
          });
        }
        return t('export:backup.progressImages');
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
    <>
      <div className="mx-auto max-w-2xl space-y-8">
        <header className="space-y-1.5">
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
            {t('settings:title')}
          </h1>
          <p className="text-sm text-ink-muted">{t('settings:subtitle')}</p>
        </header>

        {/* Appearance & Language */}
        <section className="space-y-5 rounded-2xl border border-border bg-surface p-6 shadow-xs">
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

        {/* Accessibility */}
        <section className="space-y-5 rounded-2xl border border-border bg-surface p-6 shadow-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Accessibility className="h-5 w-5 text-ink" aria-hidden="true" />
              <h2 className="font-serif text-xl font-semibold text-ink">
                {t('settings:accessibility.title')}
              </h2>
            </div>
            <p className="text-sm text-ink-muted">
              {t('settings:accessibility.description')}
            </p>
          </div>

          {/* High Contrast switch */}
          <div className="flex items-start justify-between gap-4 rounded-xl border border-border bg-paper/70 p-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Contrast className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                <span className="text-sm font-medium text-ink">
                  {t('settings:accessibility.highContrastLabel')}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-ink-muted">
                {t('settings:accessibility.highContrastDescription')}
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={highContrast}
              aria-label={t('settings:accessibility.highContrastLabel')}
              onClick={toggleHighContrast}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors ${
                highContrast
                  ? 'border-accent bg-accent'
                  : 'border-border bg-surface-muted'
              }`}
            >
              <span className="sr-only">
                {highContrast
                  ? t('settings:accessibility.highContrastOn')
                  : t('settings:accessibility.highContrastOff')}
              </span>
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute top-1/2 h-5 w-5 -translate-y-1/2 rounded-full transition-[left,background-color] duration-200 ease-[var(--lk-ease-out)] ${
                  highContrast
                    ? 'left-[calc(100%-1.375rem)] bg-accent-fg'
                    : 'left-0.5 bg-ink-muted'
                }`}
              />
            </button>
          </div>

          {/* Font size scale */}
          <div className="space-y-2.5">
            <div className="space-y-0.5">
              <span className="flex items-center gap-2 text-sm font-medium text-ink">
                <Type className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                <span>{t('settings:accessibility.fontSizeLabel')}</span>
              </span>
              <p className="text-xs text-ink-muted">
                {t('settings:accessibility.fontSizeDescription')}
              </p>
            </div>

            <div
              role="group"
              aria-label={t('settings:accessibility.fontSizeLabel')}
              className="grid grid-cols-2 gap-2 sm:grid-cols-4"
            >
              {FONT_SIZE_OPTIONS.map((scale) => {
                const selected = fontSize === scale;
                return (
                  <button
                    key={scale}
                    type="button"
                    onClick={() => setFontSize(scale)}
                    aria-pressed={selected}
                    className={`rounded-xl border px-3 py-2.5 text-center text-sm font-medium transition-colors ${
                      selected
                        ? 'border-accent bg-accent-soft text-ink'
                        : 'border-border bg-paper text-ink-muted hover:bg-surface-muted hover:text-ink'
                    }`}
                  >
                    {t(`settings:accessibility.fontSizes.${scale}`)}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Account details & Profile Avatar */}
        <section className="space-y-4 rounded-2xl border border-border bg-surface p-6 shadow-xs">
          <div className="flex items-center gap-2">
            <User className="h-5 w-5 text-ink" aria-hidden="true" />
            <h2 className="font-serif text-xl font-semibold text-ink">
              {t('settings:account.title')}
            </h2>
          </div>

          {/* Profile Avatar uploader */}
          <div className="flex flex-col gap-4 rounded-xl border border-border bg-paper/70 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <UserAvatar
                avatarPath={profileAvatarPath}
                username={displayUsername}
                size="lg"
                surface="auto"
              />
              <div className="space-y-1">
                <p className="text-sm font-medium text-ink">
                  {t('settings:account.avatarLabel')}
                </p>
                <p className="text-xs text-ink-muted">
                  {t('settings:account.avatarHint')}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => void handleAvatarFileChange(event)}
                className="sr-only"
              />
              <button
                type="button"
                disabled={Boolean(avatarBusy)}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface-muted disabled:opacity-60"
              >
                {avatarBusy === 'upload' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Camera className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                )}
                <span>
                  {avatarBusy === 'upload'
                    ? t('settings:account.avatarUploading')
                    : profileAvatarPath
                      ? t('settings:account.avatarChange')
                      : t('settings:account.avatarUpload')}
                </span>
              </button>

              {profileAvatarPath && (
                <button
                  type="button"
                  disabled={Boolean(avatarBusy)}
                  onClick={() => void handleRemoveAvatar()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-ink-muted transition-colors hover:border-danger/40 hover:bg-danger-soft hover:text-danger disabled:opacity-60"
                >
                  {avatarBusy === 'remove' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {avatarBusy === 'remove'
                      ? t('settings:account.avatarRemoving')
                      : t('settings:account.avatarRemove')}
                  </span>
                </button>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-paper/70 p-4">
            <div className="text-xs font-medium uppercase tracking-wider text-ink-muted">
              {t('settings:account.usernameLabel')}
            </div>
            <div className="mt-1 font-mono text-sm font-semibold text-ink">
              {displayUsername ? `@${displayUsername}` : '…'}
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              {t('settings:account.usernameNote')}
            </p>
          </div>
        </section>

        {/* Library Backup (.zip) */}
        <section className="space-y-4 rounded-2xl border border-border bg-surface p-6 shadow-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Archive className="h-5 w-5 text-ink" aria-hidden="true" />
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
            <p className="mt-3 border-t border-border/70 pt-2.5 leading-relaxed text-ink-muted">
              {t('settings:backup.scopeNote')}
            </p>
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

          {lastBackup?.isPartial && !backupProgress && !backupErrorCode && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-warning/35 bg-warning-soft px-3.5 py-3 text-xs leading-relaxed text-ink sm:text-sm"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <p className="font-semibold text-ink">
                  {t('settings:backup.partialTitle')}
                </p>
                <p className="text-xs text-ink-muted">
                  {t('settings:backup.partialDescription', {
                    count: lastBackup.failedImageCount,
                  })}
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={Boolean(backupProgress)}
              onClick={() => void handleExportBackup()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {backupProgress ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{getBackupStageLabel(backupProgress)}</span>
            </button>

            {lastBackup && !backupProgress && (
              <span className="text-xs text-ink-muted">
                {lastBackup.isPartial
                  ? t('settings:backup.lastExportedPartial', {
                      time: formatDateTime(lastBackup.exportedAt, activeLanguage),
                      count: lastBackup.failedImageCount,
                    })
                  : t('settings:backup.lastExported', {
                      time: formatDateTime(lastBackup.exportedAt, activeLanguage),
                    })}
              </span>
            )}
          </div>
        </section>

        {/* Change password */}
        <section className="space-y-5 rounded-2xl border border-border bg-surface p-6 shadow-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-ink" aria-hidden="true" />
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
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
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
    </>
  );
}
