// Author: EuMuno (@eumuno)

import { Wrench } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AuthLayout } from '../components/auth/AuthLayout';

export function ConfigMissingPage() {
  const { t } = useTranslation('common');

  return (
    <AuthLayout>
      <div className="space-y-4">
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-warning-soft text-warning">
          <Wrench className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="font-serif text-2xl font-semibold text-ink">
          {t('configMissing.title')}
        </h1>
        <p className="text-sm leading-relaxed text-ink-muted">
          {t('configMissing.description')}
        </p>
        <p className="rounded-lg bg-surface-muted px-3.5 py-2.5 text-xs text-ink-muted">
          {t('configMissing.hint')}
        </p>
      </div>
    </AuthLayout>
  );
}
