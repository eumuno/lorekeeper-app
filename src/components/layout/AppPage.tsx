import type { ReactNode } from 'react';
import { SiteFooter } from './SiteFooter';

interface AppPageProps {
  children: ReactNode;
  fullBleed?: boolean;
}

export function AppPage({ children, fullBleed = false }: AppPageProps) {
  return (
    <>
      <main
        className={`mx-auto w-full flex-1 print:max-w-none print:p-0 ${
          fullBleed
            ? 'flex min-h-0 max-w-none flex-col px-0 py-0 sm:px-3 sm:py-2.5'
            : 'max-w-6xl px-3 py-4 sm:px-6 sm:py-8'
        }`}
      >
        {children}
      </main>
      {!fullBleed && <SiteFooter />}
    </>
  );
}
