// Author: EuMuno (@eumuno)

import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AuthLayout } from '../components/auth/AuthLayout';
import { PasswordInput } from '../components/common/PasswordInput';
import { signInWithUsername } from '../services/authService';
import type { AppErrorCode } from '../types/auth';
import { mapToErrorCode } from '../utils/errorMapper';

export function SignInPage() {
  const { t } = useTranslation(['auth', 'errors']);
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberDevice, setRememberDevice] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorCode, setErrorCode] = useState<AppErrorCode | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorCode(null);
    setValidationError(null);

    if (!username.trim()) {
      setValidationError(t('auth:validation.usernameRequired'));
      return;
    }

    if (!password) {
      setValidationError(t('auth:validation.passwordRequired'));
      return;
    }

    setSubmitting(true);
    try {
      await signInWithUsername({
        username,
        password,
        rememberDevice,
      });
      navigate('/', { replace: true });
    } catch (error) {
      setErrorCode(mapToErrorCode(error, 'signin'));
    } finally {
      setSubmitting(false);
    }
  }

  const displayError = validationError ?? (errorCode ? t(`errors:${errorCode}`) : null);

  return (
    <AuthLayout>
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-serif text-2xl font-semibold tracking-tight text-ink">
            {t('auth:signIn.title')}
          </h1>
          <p className="text-sm text-ink-muted">{t('auth:signIn.subtitle')}</p>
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
              htmlFor="signin-username"
              className="block text-sm font-medium text-ink"
            >
              {t('auth:fields.username')}
            </label>
            <input
              id="signin-username"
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
              htmlFor="signin-password"
              className="block text-sm font-medium text-ink"
            >
              {t('auth:fields.password')}
            </label>
            <PasswordInput
              id="signin-password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t('auth:fields.passwordPlaceholder')}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-muted">
              <input
                type="checkbox"
                checked={rememberDevice}
                onChange={(e) => setRememberDevice(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-accent"
              />
              <span>{t('auth:signIn.rememberDevice')}</span>
            </label>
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
              {submitting ? t('auth:signIn.submitting') : t('auth:signIn.submit')}
            </span>
          </button>
        </form>

        <div className="space-y-3 border-t border-border pt-4 text-center text-sm">
          <div>
            <Link
              to="/recover"
              className="font-medium text-accent underline-offset-4 transition-colors hover:text-accent-hover hover:underline"
            >
              {t('auth:signIn.forgotAccess')}
            </Link>
          </div>
          <p className="text-ink-muted">
            {t('auth:signIn.noAccount')}{' '}
            <Link
              to="/signup"
              className="font-medium text-ink underline-offset-4 transition-colors hover:text-accent hover:underline"
            >
              {t('auth:signIn.createAccountLink')}
            </Link>
          </p>
        </div>
      </div>
    </AuthLayout>
  );
}
