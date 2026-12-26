import { AlertCircle, CheckCircle2, Circle, Loader2, RefreshCw, WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export type SaveState = 'saved' | 'unsaved' | 'saving' | 'error';

const statuses = {
  saved: { icon: CheckCircle2, colors: 'bg-success-soft text-success' },
  unsaved: { icon: Circle, colors: 'bg-warning-soft text-warning' },
  saving: { icon: Loader2, colors: 'bg-surface-muted text-ink-muted' },
  error: { icon: AlertCircle, colors: 'bg-danger-soft text-danger' },
  offline: { icon: WifiOff, colors: 'bg-warning-soft text-warning' },
} as const;

interface SaveStatusProps {
  state: SaveState;
  isOnline: boolean;
  onRetry: () => void;
  hint?: string;
}

export function SaveStatus({ state, isOnline, onRetry, hint }: SaveStatusProps) {
  const { t } = useTranslation('editor');
  const status = isOnline ? state : 'offline';
  const { icon: Icon, colors } = statuses[status];
  const label = t(`status.${status}`);

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <span
        role="status"
        title={hint ? `${label} · ${hint}` : label}
        className={`inline-flex max-w-[min(15rem,47vw)] shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${colors}`}
      >
        <Icon className={`size-3.5 shrink-0 ${status === 'saving' ? 'animate-spin' : ''}`} aria-hidden="true" />
        <span className="grid min-w-0 grid-cols-[minmax(0,1fr)]">
          {(Object.keys(statuses) as Array<keyof typeof statuses>).map((key) => (
            <span key={key} aria-hidden="true" className="invisible col-start-1 row-start-1 whitespace-nowrap">
              {t(`status.${key}`)}
            </span>
          ))}
          <span className="col-start-1 row-start-1 truncate">{label}</span>
        </span>
      </span>

      {state === 'error' && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-danger/35 bg-danger-soft px-2.5 py-1 text-xs font-medium text-danger hover:opacity-85"
        >
          <RefreshCw className="size-3" aria-hidden="true" />
          <span>{t('status.retry')}</span>
        </button>
      )}
    </div>
  );
}

export function SaveActionLabel({ idleLabel, savingLabel, saving }: {
  idleLabel: string;
  savingLabel: string;
  saving: boolean;
}) {
  return (
    <span className="grid whitespace-nowrap">
      <span aria-hidden="true" className="invisible col-start-1 row-start-1">{idleLabel}</span>
      <span aria-hidden="true" className="invisible col-start-1 row-start-1">{savingLabel}</span>
      <span className="col-start-1 row-start-1">{saving ? savingLabel : idleLabel}</span>
    </span>
  );
}
