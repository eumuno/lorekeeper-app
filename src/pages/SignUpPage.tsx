// Author: EuMuno (@eumuno)

import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, XCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AuthLayout } from '../components/auth/AuthLayout';
import { PasswordInput } from '../components/common/PasswordInput';
import { PasswordStrengthMeter } from '../components/common/PasswordStrengthMeter';
import { useAuth } from '../contexts/AuthContext';
import { getActiveLanguage } from '../i18n';
import {
  checkUsernameAvailability,
  setupInitialRecoveryCode,
  signUpWithUsername,
} from '../services/authService';
import type { AppErrorCode, Profile } from '../types/auth';
import { mapToErrorCode } from '../utils/errorMapper';
import { PASSWORD_MIN_LENGTH } from '../utils/password';
import { isValidUsername, normalizeUsername } from '../utils/username';

type UsernameCheckState = 'idle' | 'invalid' | 'checking' | 'available' | 'taken';

export function SignUpPage() {
  const { t } = useTranslation(['auth', 'errors', 'common']);
  const { beginSignUp, completeSignUp, cancelSignUp, signOut } = useAuth();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [usernameState, setUsernameState] = useState<UsernameCheckState>('idle');
  const [submitting, setSubmitting] = useState(false);
  const [retryingRecovery, setRetryingRecovery] = useState(false);
  const [pendingSetupProfile, setPendingSetupProfile] = useState<Profile | null>(
    null
  );
  const [errorCode, setErrorCode] = useState<AppErrorCode | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    const normalized = normalizeUsername(username);
    if (!normalized) {
      setUsernameState('idle');
      return;
    }

    if (!isValidUsername(normalized)) {
      setUsernameState('invalid');
      return;
    }

    setUsernameState('checking');
    let cancelled = false;

    const timer = window.setTimeout(async () => {
      try {
        const available = await checkUsernameAvailability(normalized);
        if (!cancelled) {
          setUsernameState(available ? 'available' : 'taken');
        }
      } catch {
        if (!cancelled) {
          setUsernameState('idle');
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorCode(null);
    setValidationError(null);

    const normalized = normalizeUsername(username);
    if (!normalized) {
      setValidationError(t('auth:validation.usernameRequired'));
      return;
    }

    if (!isValidUsername(normalized)) {
      setValidationError(t('auth:validation.usernameInvalid'));
      return;
    }

    if (usernameState === 'taken') {
      setValidationError(t('auth:validation.usernameUnavailable'));
      return;
    }

    if (!password) {
      setValidationError(t('auth:validation.passwordRequired'));
      return;
    }

    if (password.length < PASSWORD_MIN_LENGTH) {
      setValidationError(t('auth:validation.passwordTooShort'));
      return;
    }

    if (password !== confirmPassword) {
      setValidationError(t('auth:validation.passwordMismatch'));
      return;
    }

    setSubmitting(true);
    beginSignUp();
    try {
      const { profile, recoveryCode, recoverySetupFailed } =
        await signUpWithUsername({
          username: normalized,
          password,
          language: getActiveLanguage(),
        });

      if (recoverySetupFailed || !recoveryCode) {
        // Keep isSigningUp active so the user can retry persisting their recovery code
        // without ever viewing an unpersisted code or entering the app without one.
        setPendingSetupProfile(profile);
        setErrorCode('recovery_setup_failed');
        return;
      }

      // Hold the verified, persisted one-time recovery code in memory until acknowledged
      completeSignUp(profile, {
        username: profile.username,
        code: recoveryCode,
      });
    } catch (error) {
      cancelSignUp();
      setErrorCode(mapToErrorCode(error, 'signup'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRetryRecoverySetup() {
    if (!pendingSetupProfile || retryingRecovery) return;
    setRetryingRecovery(true);
    setErrorCode(null);
    try {
      const recoveryCode = await setupInitialRecoveryCode();
      const targetProfile = pendingSetupProfile;
      setPendingSetupProfile(null);
      completeSignUp(targetProfile, {
        username: targetProfile.username,
        code: recoveryCode,
      });
    } catch (error) {
      setErrorCode(mapToErrorCode(error, 'general'));
    } finally {
      setRetryingRecovery(false);
    }
  }

  async function handleSignOutAfterSetupFailure() {
    setRetryingRecovery(true);
    try {
      setPendingSetupProfile(null);
      setErrorCode(null);
      await signOut();
    } finally {
      setRetryingRecovery(false);
    }
  }

  if (pendingSetupProfile) {
    return (
      <AuthLayout>
        <div className="space-y-6">
          <div className="space-y-1.5">
            <h1 className="font-serif text-2xl font-semibold tracking-tight text-ink">
              {t('auth:signUp.recoveryRetryTitle')}
            </h1>
            <p className="text-sm text-ink-muted">
              {t('auth:signUp.recoveryRetrySubtitle', {
                username: pendingSetupProfile.username,
              })}
            </p>
          </div>

          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-3 text-sm text-danger"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t(`errors:${errorCode ?? 'recovery_setup_failed'}`)}</span>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={retryingRecovery}
              onClick={() => void handleRetryRecoverySetup()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {retryingRecovery ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {retryingRecovery
                  ? t('auth:signUp.recoveryRetrying')
                  : t('auth:signUp.recoveryRetryAction')}
              </span>
            </button>

            <button
              type="button"
              disabled={retryingRecovery}
              onClick={() => void handleSignOutAfterSetupFailure()}
              className="inline-flex w-full items-center justify-center rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface-muted disabled:opacity-60"
            >
              {t('common:nav.signOut')}
            </button>
          </div>
        </div>
      </AuthLayout>
    );
  }

  const displayError = validationError ?? (errorCode ? t(`errors:${errorCode}`) : null);

  return (
    <AuthLayout>
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-serif text-2xl font-semibold tracking-tight text-ink">
            {t('auth:signUp.title')}
          </h1>
          <p className="text-sm text-ink-muted">{t('auth:signUp.subtitle')}</p>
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
              htmlFor="signup-username"
              className="block text-sm font-medium text-ink"
            >
              {t('auth:fields.username')}
            </label>
            <input
              id="signup-username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={24}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={t('auth:fields.usernamePlaceholder')}
              aria-describedby="signup-username-status"
              className={`w-full rounded-lg border bg-paper px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/70 transition-colors focus:border-accent focus:outline-none ${
                usernameState === 'taken' || usernameState === 'invalid'
                  ? 'border-danger'
                  : usernameState === 'available'
                  ? 'border-success'
                  : 'border-border'
              }`}
            />

            <div
              id="signup-username-status"
              className="flex items-center gap-1.5 text-xs"
            >
              {usernameState === 'idle' && (
                <span className="text-ink-muted">{t('auth:fields.usernameHint')}</span>
              )}
              {usernameState === 'checking' && (
                <>
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin text-ink-muted"
                    aria-hidden="true"
                  />
                  <span className="text-ink-muted">
                    {t('auth:usernameStatus.checking')}
                  </span>
                </>
              )}
              {usernameState === 'available' && (
                <>
                  <CheckCircle2
                    className="h-3.5 w-3.5 text-success"
                    aria-hidden="true"
                  />
                  <span className="text-success">
                    {t('auth:usernameStatus.available')}
                  </span>
                </>
              )}
              {usernameState === 'taken' && (
                <>
                  <XCircle className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
                  <span className="text-danger">{t('auth:usernameStatus.taken')}</span>
                </>
              )}
              {usernameState === 'invalid' && (
                <>
                  <XCircle className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
                  <span className="text-danger">{t('auth:usernameStatus.invalid')}</span>
                </>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="signup-password"
              className="block text-sm font-medium text-ink"
            >
              {t('auth:fields.password')}
            </label>
            <PasswordInput
              id="signup-password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t('auth:fields.passwordPlaceholder')}
            />
            <PasswordStrengthMeter password={password} />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="signup-confirm-password"
              className="block text-sm font-medium text-ink"
            >
              {t('auth:fields.confirmPassword')}
            </label>
            <PasswordInput
              id="signup-confirm-password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder={t('auth:fields.confirmPasswordPlaceholder')}
              hasError={Boolean(confirmPassword && password !== confirmPassword)}
            />
          </div>

          <p className="rounded-lg bg-surface-muted/70 px-3 py-2.5 text-xs leading-relaxed text-ink-muted">
            {t('auth:signUp.privacyNote')}
          </p>

          <button
            type="submit"
            disabled={submitting || usernameState === 'checking'}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            <span>
              {submitting ? t('auth:signUp.submitting') : t('auth:signUp.submit')}
            </span>
          </button>
        </form>

        <p className="border-t border-border pt-4 text-center text-sm text-ink-muted">
          {t('auth:signUp.hasAccount')}{' '}
          <Link
            to="/login"
            className="font-medium text-ink underline-offset-4 transition-colors hover:text-accent hover:underline"
          >
            {t('auth:signUp.signInLink')}
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
