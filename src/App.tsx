// Author: EuMuno (@eumuno)

import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { LibraryProvider } from './contexts/LibraryContext';
import { NavigationGuardProvider } from './contexts/NavigationGuardContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import { isSupabaseConfigured } from './lib/supabase';
import { AuthLayout } from './components/auth/AuthLayout';
import { RecoveryCodeDisplay } from './components/auth/RecoveryCodeDisplay';
import { AppPage } from './components/layout/AppPage';
import { AppShell } from './components/layout/AppShell';
import { ConfigMissingPage } from './pages/ConfigMissingPage';
import { DashboardPage } from './pages/DashboardPage';
import { RecoverAccountPage } from './pages/RecoverAccountPage';
import { SignInPage } from './pages/SignInPage';
import { SignUpPage } from './pages/SignUpPage';

const DocumentEditorPage = lazy(() =>
  import('./pages/DocumentEditorPage').then((m) => ({
    default: m.DocumentEditorPage,
  }))
);
const DocumentsPage = lazy(() =>
  import('./pages/DocumentsPage').then((m) => ({ default: m.DocumentsPage }))
);
const CharactersPage = lazy(() =>
  import('./pages/CharactersPage').then((m) => ({ default: m.CharactersPage }))
);
const CharacterDetailPage = lazy(() =>
  import('./pages/CharacterDetailPage').then((m) => ({
    default: m.CharacterDetailPage,
  }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const GuidePage = lazy(() =>
  import('./pages/GuidePage').then((m) => ({ default: m.GuidePage }))
);
const UpdatesPage = lazy(() =>
  import('./pages/UpdatesPage').then((m) => ({ default: m.UpdatesPage }))
);
const ContactPage = lazy(() =>
  import('./pages/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const LegalPage = lazy(() =>
  import('./pages/LegalPage').then((m) => ({ default: m.LegalPage }))
);

function FullScreenLoading() {
  const { t } = useTranslation('common');
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper text-ink">
      <div className="flex items-center gap-2.5 text-sm text-ink-muted">
        <Loader2 className="h-5 w-5 animate-spin text-accent" aria-hidden="true" />
        <span>{t('loading')}</span>
      </div>
    </div>
  );
}

function RouteLoadingFallback() {
  const { t } = useTranslation('common');
  return (
    <div className="flex min-h-[45vh] items-center justify-center bg-paper/40 px-4 py-12 text-ink">
      <div className="flex items-center gap-2.5 rounded-xl border border-border/70 bg-surface px-4 py-2.5 text-sm text-ink-muted shadow-2xs">
        <Loader2 className="h-4 w-4 animate-spin text-accent" aria-hidden="true" />
        <span>{t('loading')}</span>
      </div>
    </div>
  );
}

function AppRoutes() {
  const { session, loading, isSigningUp, pendingRecovery, clearPendingRecovery } =
    useAuth();

  if (!isSupabaseConfigured) {
    return <ConfigMissingPage />;
  }

  if (loading) {
    return <FullScreenLoading />;
  }

  // Force one-time recovery code acknowledgement immediately after signup
  if (pendingRecovery) {
    return (
      <AuthLayout>
        <RecoveryCodeDisplay
          username={pendingRecovery.username}
          recoveryCode={pendingRecovery.code}
          mode="signup"
          onConfirm={clearPendingRecovery}
        />
      </AuthLayout>
    );
  }

  const canAccessApp = Boolean(session) && !isSigningUp;
  const fallbackAuthRoute = isSigningUp ? '/signup' : '/login';
  const authRedirect = <Navigate to={fallbackAuthRoute} replace />;

  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <Routes>
        <Route
          path="/login"
          element={canAccessApp ? <Navigate to="/" replace /> : <SignInPage />}
        />
        <Route
          path="/signup"
          element={canAccessApp ? <Navigate to="/" replace /> : <SignUpPage />}
        />
        <Route
          path="/recover"
          element={canAccessApp ? <Navigate to="/" replace /> : <RecoverAccountPage />}
        />
        <Route element={canAccessApp ? <AppShell key={session?.user.id} /> : <Outlet />}>
          <Route
            element={canAccessApp ? (
              <AppPage><Outlet /></AppPage>
            ) : <Outlet />}
          >
            <Route path="/guide" element={<GuidePage />} />
            <Route path="/updates" element={<UpdatesPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/terms" element={<LegalPage kind="terms" />} />
            <Route path="/privacy" element={<LegalPage kind="privacy" />} />
            <Route
              path="/accessibility"
              element={<LegalPage kind="accessibility" />}
            />
            <Route element={canAccessApp ? <Outlet /> : authRedirect}>
              <Route index element={<DashboardPage />} />
              <Route path="/documents" element={<DocumentsPage />} />
              <Route path="/characters" element={<CharactersPage />} />
              <Route path="/characters/new" element={<CharacterDetailPage />} />
              <Route path="/characters/:id" element={<CharacterDetailPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
          </Route>
          <Route
            path="/documents/:id"
            element={canAccessApp ? <DocumentEditorPage /> : authRedirect}
          />
        </Route>
        <Route
          path="*"
          element={
            <Navigate
              to={isSigningUp ? '/signup' : canAccessApp ? '/' : '/login'}
              replace
            />
          }
        />
      </Routes>
    </Suspense>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <LibraryProvider>
            <NavigationGuardProvider>
              <BrowserRouter>
                <AppRoutes />
              </BrowserRouter>
            </NavigationGuardProvider>
          </LibraryProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
