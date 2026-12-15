import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { isSupabaseConfigured } from './lib/supabase';
import { AuthLayout } from './components/auth/AuthLayout';
import { RecoveryCodeDisplay } from './components/auth/RecoveryCodeDisplay';
import { ConfigMissingPage } from './pages/ConfigMissingPage';
import { HomePage } from './pages/HomePage';
import { RecoverAccountPage } from './pages/RecoverAccountPage';
import { SettingsPage } from './pages/SettingsPage';
import { SignInPage } from './pages/SignInPage';
import { SignUpPage } from './pages/SignUpPage';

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
      <Route
        path="/"
        element={
          canAccessApp ? (
            <HomePage />
          ) : (
            <Navigate to={isSigningUp ? '/signup' : '/login'} replace />
          )
        }
      />
      <Route
        path="/settings"
        element={
          canAccessApp ? (
            <SettingsPage />
          ) : (
            <Navigate to={isSigningUp ? '/signup' : '/login'} replace />
          )
        }
      />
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
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
