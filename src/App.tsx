// Author: EuMuno (@eumuno)

import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { LibraryProvider } from './contexts/LibraryContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import { isSupabaseConfigured } from './lib/supabase';
import { AuthLayout } from './components/auth/AuthLayout';
import { RecoveryCodeDisplay } from './components/auth/RecoveryCodeDisplay';
import { AppPage } from './components/layout/AppPage';
import { AppShell } from './components/layout/AppShell';
import { CharacterDetailPage } from './pages/CharacterDetailPage';
import { CharactersPage } from './pages/CharactersPage';
import { ContactPage } from './pages/ContactPage';
import { ConfigMissingPage } from './pages/ConfigMissingPage';
import { DashboardPage } from './pages/DashboardPage';
import { DocumentEditorPage } from './pages/DocumentEditorPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { GuidePage } from './pages/GuidePage';
import { LegalPage } from './pages/LegalPage';
import { RecoverAccountPage } from './pages/RecoverAccountPage';
import { SettingsPage } from './pages/SettingsPage';
import { SignInPage } from './pages/SignInPage';
import { SignUpPage } from './pages/SignUpPage';
import { UpdatesPage } from './pages/UpdatesPage';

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
  );
}

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <LibraryProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </LibraryProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
