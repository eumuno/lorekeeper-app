import { useTranslation } from 'react-i18next';
import type { DocumentViewMode } from '../../types/library';

export function LibrarySkeleton({ viewMode }: { viewMode: DocumentViewMode }) {
  const { t } = useTranslation('common');
  const isGrid = viewMode === 'grid';

  return (
    <div>
      <span role="status" className="sr-only">{t('loading')}</span>
      <div
        aria-hidden="true"
        className={isGrid ? 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3' : 'space-y-2'}
      >
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            className={`animate-pulse rounded-2xl border border-border bg-surface/60 ${isGrid ? 'h-44' : 'h-16'}`}
          />
        ))}
      </div>
    </div>
  );
}
