// Author: EuMuno (@eumuno)

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export type ToastVariant = 'success' | 'error' | 'info';

interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
  closing?: boolean;
}

const TOAST_EXIT_MS = 180;

interface ToastContextValue {
  showToast: (message: string, variant?: ToastVariant) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation('common');
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    // Play the exit animation first, then remove the toast from the list
    setToasts((prev) =>
      prev.map((item) => (item.id === id ? { ...item, closing: true } : item))
    );
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, TOAST_EXIT_MS);
  }, []);

  const showToast = useCallback(
    (message: string, variant: ToastVariant = 'success') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, variant }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, 4200);
    },
    [dismissToast]
  );

  const value = useMemo<ToastContextValue>(
    () => ({ showToast, dismissToast }),
    [showToast, dismissToast]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="lk-no-print pointer-events-none fixed right-4 bottom-4 z-[70] flex w-full max-w-sm flex-col gap-2 pl-8 sm:right-6 sm:bottom-6 sm:pl-0"
      >
        {toasts.map((toast) => {
          const isError = toast.variant === 'error';
          const isInfo = toast.variant === 'info';
          return (
            <div
              key={toast.id}
              role={isError ? 'alert' : 'status'}
              data-closing={toast.closing || undefined}
              className={`lk-toast-anim pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm shadow-lg ${
                isError
                  ? 'border-danger/35 bg-danger-soft text-ink'
                  : isInfo
                    ? 'border-border bg-surface text-ink'
                    : 'border-success/35 bg-success-soft text-ink'
              }`}
            >
              {isError ? (
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-danger"
                  aria-hidden="true"
                />
              ) : isInfo ? (
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0 text-accent"
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-success"
                  aria-hidden="true"
                />
              )}
              <span className="min-w-0 flex-1 break-words text-xs font-medium leading-relaxed sm:text-sm">
                {toast.message}
              </span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label={t('actions.dismissNotification')}
                className="inline-flex shrink-0 items-center justify-center rounded p-0.5 text-ink-muted transition-colors hover:bg-border/40 hover:text-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
