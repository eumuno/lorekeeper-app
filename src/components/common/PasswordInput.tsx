// Author: EuMuno (@eumuno)

import { useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface PasswordInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  id: string;
  hasError?: boolean;
}

export function PasswordInput({
  id,
  hasError = false,
  className = '',
  ...props
}: PasswordInputProps) {
  const { t } = useTranslation('auth');
  const [visible, setVisible] = useState(false);

  const toggleLabel = visible
    ? t('fields.hidePassword')
    : t('fields.showPassword');

  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        className={`w-full rounded-lg border bg-paper px-3.5 py-2.5 pr-11 text-sm text-ink placeholder:text-ink-muted/70 transition-colors focus:border-accent focus:outline-none ${
          hasError ? 'border-danger' : 'border-border'
        } ${className}`}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={toggleLabel}
        title={toggleLabel}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-ink-muted transition-colors hover:text-ink"
      >
        {visible ? (
          <EyeOff className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Eye className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
