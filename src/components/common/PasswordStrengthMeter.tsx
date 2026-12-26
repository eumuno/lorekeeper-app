// Author: EuMuno (@eumuno)

import { Check, Circle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { evaluatePasswordStrength } from '../../utils/password';

interface PasswordStrengthMeterProps {
  password: string;
}

const BAR_COLORS: Record<number, string> = {
  1: 'bg-danger',
  2: 'bg-warning',
  3: 'bg-accent',
  4: 'bg-success',
};

export function PasswordStrengthMeter({ password }: PasswordStrengthMeterProps) {
  const { t } = useTranslation('auth');
  const { score, level, requirements } = evaluatePasswordStrength(password);

  if (!password) return null;

  const activeColor = BAR_COLORS[score] ?? 'bg-danger';

  const items = [
    { key: 'minLength', met: requirements.minLength, label: t('passwordStrength.reqLength') },
    { key: 'hasLower', met: requirements.hasLower, label: t('passwordStrength.reqLower') },
    { key: 'hasUpper', met: requirements.hasUpper, label: t('passwordStrength.reqUpper') },
    { key: 'hasNumber', met: requirements.hasNumber, label: t('passwordStrength.reqNumber') },
    { key: 'hasSymbol', met: requirements.hasSymbol, label: t('passwordStrength.reqSymbol') },
  ];

  return (
    <div className="mt-2.5 space-y-2 rounded-lg border border-border bg-surface-muted/60 p-3">
      <div className="flex items-center justify-between text-xs">
        <span className="text-ink-muted">{t('passwordStrength.label')}</span>
        <span className="font-medium text-ink">
          {t(`passwordStrength.${level}`)}
        </span>
      </div>

      <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((step) => (
          <div
            key={step}
            className={`h-1.5 rounded-full transition-colors ${
              score >= step ? activeColor : 'bg-border'
            }`}
          />
        ))}
      </div>

      <ul className="grid grid-cols-1 gap-1 pt-1 text-xs sm:grid-cols-2">
        {items.map((item) => (
          <li
            key={item.key}
            className={`flex items-center gap-1.5 ${
              item.met ? 'text-success' : 'text-ink-muted'
            }`}
          >
            {item.met ? (
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Circle className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" />
            )}
            <span>{item.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
