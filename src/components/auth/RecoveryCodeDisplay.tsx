// Author: EuMuno (@eumuno)

import { useState } from 'react';
import { AlertTriangle, Check, Copy, Download, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface RecoveryCodeDisplayProps {
  username: string;
  recoveryCode: string;
  mode: 'signup' | 'recover';
  onConfirm: () => void;
}

export function RecoveryCodeDisplay({
  username,
  recoveryCode,
  mode,
  onConfirm,
}: RecoveryCodeDisplayProps) {
  const { t } = useTranslation(['auth', 'common']);
  const [copied, setCopied] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(recoveryCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard API may be unavailable in non-secure contexts
    }
  }

  function handleDownload() {
    const lines = [
      t('auth:recoveryCode.downloadHeader'),
      '========================================',
      t('auth:recoveryCode.downloadUsername', { username }),
      t('auth:recoveryCode.downloadCode', { code: recoveryCode }),
      '',
      t('auth:recoveryCode.downloadNotice'),
    ].join('\n');

    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = t('auth:recoveryCode.downloadFilename');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const title =
    mode === 'recover'
      ? t('auth:recover.successTitle')
      : t('auth:recoveryCode.title');
  const subtitle =
    mode === 'recover'
      ? t('auth:recover.successSubtitle')
      : t('auth:recoveryCode.subtitle');
  const continueLabel =
    mode === 'recover'
      ? t('auth:recoveryCode.continueToSignIn')
      : t('auth:recoveryCode.continueToLibrary');

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-success-soft text-success">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="font-serif text-2xl font-semibold tracking-tight text-ink">
          {title}
        </h1>
        <p className="text-sm leading-relaxed text-ink-muted">{subtitle}</p>
      </div>

      <div
        role="alert"
        className="flex gap-3 rounded-xl border border-warning/30 bg-warning-soft p-3.5 text-xs leading-relaxed text-ink"
      >
        <AlertTriangle
          className="mt-0.5 h-4 w-4 shrink-0 text-warning"
          aria-hidden="true"
        />
        <span>{t('auth:recoveryCode.warning')}</span>
      </div>

      <div className="space-y-2">
        <span className="block text-xs font-medium uppercase tracking-wider text-ink-muted">
          {t('auth:recoveryCode.codeLabel')}
        </span>
        <div className="rounded-xl border border-border bg-paper px-4 py-4 text-center font-mono text-base font-semibold tracking-wider text-ink select-all break-all sm:text-lg">
          {recoveryCode}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-surface-muted px-3.5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-border/60"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-success" aria-hidden="true" />
              <span>{t('common:actions.copied')}</span>
            </>
          ) : (
            <>
              <Copy className="h-4 w-4 text-ink-muted" aria-hidden="true" />
              <span>{t('common:actions.copy')}</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-surface-muted px-3.5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-border/60"
        >
          <Download className="h-4 w-4 text-ink-muted" aria-hidden="true" />
          <span>{t('common:actions.download')}</span>
        </button>
      </div>

      <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-paper/60 p-3 text-sm text-ink">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-border accent-accent"
        />
        <span className="leading-snug">
          {t('auth:recoveryCode.confirmCheckbox')}
        </span>
      </label>

      <button
        type="button"
        disabled={!confirmed}
        onClick={onConfirm}
        className="w-full rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
      >
        {continueLabel}
      </button>
    </div>
  );
}
