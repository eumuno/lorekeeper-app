// Author: EuMuno (@eumuno)

import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AuthLayout } from '../components/auth/AuthLayout';
import { RecoveryCodeDisplay } from '../components/auth/RecoveryCodeDisplay';
import { PasswordInput } from '../components/common/PasswordInput';
import { PasswordStrengthMeter } from '../components/common/PasswordStrengthMeter';
import { recoverAccount } from '../services/authService';
import type { AppErrorCode } from '../types/auth';
import { mapToErrorCode } from '../utils/errorMapper';
import { PASSWORD_MIN_LENGTH } from '../utils/password';
import { normalizeUsername } from '../utils/username';

export function RecoverAccountPage() {
  const { t } = useTranslation(['auth', 'errors']);
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorCode, setErrorCode] = useState<AppErrorCode | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [rotatedCode, setRotatedCode] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorCode(null);
    setValidationError(null);

    if (!username.trim()) {
      setValidationError(t('auth:validation.usernameRequired'));
      return;
    }

    if (!recoveryCode.trim()) {
      setValidationError(t('auth:validation.recoveryCodeRequired'));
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

    setSubmitting(true);
    try {
      const result = await recoverAccount({
        username,
        recoveryCode,
        newPassword,
      });
      setRotatedCode(result.recoveryCode);
    } catch (error) {
      setErrorCode(mapToErrorCode(error, 'recover'));
    } finally {
      setSubmitting(false);
    }
  }

  if (rotatedCode) {
    return (
      <AuthLayout>
        <RecoveryCodeDisplay
          username={normalizeUsername(username)}
          recoveryCode={rotatedCode}
          mode="recover"
          onConfirm={() => {
            setRotatedCode(null);
            navigate('/login', { replace: true });
          }}
        />
      </AuthLayout>
    );
  }

  const displayError = validationError ?? (errorCode ? t(`errors:${errorCode}`) : null);

  return (
    <AuthLayout>
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-serif text-2xl font-semibold tracking-tight text-ink">
            {t('auth:recover.title')}
          </h1>
          <p className="text-sm text-ink-muted">{t('auth:recover.subtitle')}</p>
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

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <label
              htmlFor="recover-username"
              className="block text-sm font-medium text-ink"
            >
              {t('auth:fields.username')}
            </label>
            <input
              id="recover-username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={t('auth:fields.usernamePlaceholder')}
              className="w-full rounded-lg border border-border bg-paper px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/70 transition-colors focus:border-accent focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="recover-code"
              className="block text-sm font-medium text-ink"
            >
              {t('auth:recover.recoveryCodeLabel')}
            </label>
            <input
              id="recover-code"
              type="text"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              value={recoveryCode}
              onChange={(e) => setRecoveryCode(e.target.value)}
              placeholder={t('auth:recover.recoveryCodePlaceholder')}
              className="w-full rounded-lg border border-border bg-paper px-3.5 py-2.5 font-mono text-sm text-ink placeholder:text-ink-muted/70 transition-colors focus:border-accent focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="recover-new-password"
              className="block text-sm font-medium text-ink"
            >
              {t('auth:recover.newPasswordLabel')}
            </label>
            <PasswordInput
              id="recover-new-password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder={t('auth:fields.passwordPlaceholder')}
            />
            <PasswordStrengthMeter password={newPassword} />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="recover-confirm-password"
              className="block text-sm font-medium text-ink"
            >
              {t('auth:recover.confirmNewPasswordLabel')}
            </label>
            <PasswordInput
              id="recover-confirm-password"
              autoComplete="new-password"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              placeholder={t('auth:fields.confirmPasswordPlaceholder')}
              hasError={Boolean(
                confirmNewPassword && newPassword !== confirmNewPassword
              )}
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            <span>
              {submitting ? t('auth:recover.submitting') : t('auth:recover.submit')}
            </span>
          </button>
        </form>

        <div className="border-t border-border pt-4 text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{t('auth:recover.backToSignIn')}</span>
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}
