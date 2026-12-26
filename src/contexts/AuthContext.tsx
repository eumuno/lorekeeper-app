// Author: EuMuno (@eumuno)

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import {
  getActiveLanguage,
  setActiveLanguage,
} from '../i18n';
import type { SupportedLanguage } from '../i18n/languages';
import type { AppErrorCode, Profile } from '../types/auth';
import {
  buildFallbackProfileFromUser,
  fetchProfile,
  getFallbackUsernameFromUser,
  signOutAccount,
  updateProfileAvatarPath,
  updateProfileLanguage,
} from '../services/authService';
import { logDevError, mapToErrorCode } from '../utils/errorMapper';

interface PendingRecovery {
  username: string;
  code: string;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  profileAvatarPath: string | null;
  displayUsername: string;
  loading: boolean;
  isSigningUp: boolean;
  pendingRecovery: PendingRecovery | null;
  languageSyncWarning: boolean;
  languageSyncError: AppErrorCode | null;
  beginSignUp: () => void;
  completeSignUp: (profile: Profile, recovery: PendingRecovery) => void;
  cancelSignUp: () => void;
  setPendingRecovery: (data: PendingRecovery | null) => void;
  clearPendingRecovery: () => void;
  changeLanguage: (language: SupportedLanguage) => Promise<void>;
  updateAvatarPath: (avatarPath: string | null) => Promise<void>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
  dismissLanguageSyncWarning: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [avatarPathOverride, setAvatarPathOverride] = useState<
    string | null | undefined
  >(undefined);
  const [loading, setLoading] = useState<boolean>(Boolean(supabase));
  const [isSigningUp, setIsSigningUp] = useState(false);
  const [pendingRecovery, setPendingRecovery] = useState<PendingRecovery | null>(null);
  const [languageSyncWarning, setLanguageSyncWarning] = useState(false);
  const [languageSyncError, setLanguageSyncError] = useState<AppErrorCode | null>(null);

  const loadAndSyncProfile = useCallback(async (user: User) => {
    const fallback = buildFallbackProfileFromUser(user, getActiveLanguage());
    if (fallback) {
      setProfile((prev) => (prev && prev.id === user.id ? prev : fallback));
    }

    try {
      let fetched = await fetchProfile(user.id);
      if (!fetched) {
        // Brief retry in case the auth.users trigger is still committing right after signup
        await new Promise((resolve) => window.setTimeout(resolve, 300));
        fetched = await fetchProfile(user.id);
      }

      if (fetched) {
        setProfile(fetched);
        if (fetched.language !== getActiveLanguage()) {
          await setActiveLanguage(fetched.language);
        }
      } else if (fallback) {
        setProfile(fallback);
      }
    } catch (error) {
      logDevError('AuthContext:loadAndSyncProfile', error);
      // Keep fallback profile so UI never renders an empty "@" username
      if (fallback) {
        setProfile((prev) => (prev && prev.id === user.id ? prev : fallback));
      }
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let isMounted = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!isMounted) return;
      setSession(data.session);
      setLoading(false);
    });

    // Keep onAuthStateChange synchronous (no DB queries inside callback) to avoid
    // Supabase JS v2 auth lock contention during SIGNED_IN / TOKEN_REFRESHED.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession?.user) {
        setProfile(null);
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Load and sync profile whenever the authenticated user changes
  useEffect(() => {
    const currentUser = session?.user;
    if (!currentUser) {
      setProfile(null);
      setAvatarPathOverride(undefined);
      return;
    }

    setAvatarPathOverride(undefined);
    void loadAndSyncProfile(currentUser);
  }, [session?.user, loadAndSyncProfile]);

  const changeLanguage = useCallback(
    async (language: SupportedLanguage) => {
      // Apply locally immediately without reloading or blocking UI
      await setActiveLanguage(language);
      setLanguageSyncWarning(false);
      setLanguageSyncError(null);

      if (session?.user) {
        try {
          const updated = await updateProfileLanguage(session.user.id, language);
          setProfile(updated);
        } catch (error) {
          logDevError('AuthContext:changeLanguage', error);
          // Local switch still succeeds; show non-blocking warning with mapped reason
          setLanguageSyncWarning(true);
          setLanguageSyncError(mapToErrorCode(error, 'profile_update'));
        }
      }
    },
    [session?.user]
  );

  const updateAvatarPath = useCallback(async (nextPath: string | null) => {
    await updateProfileAvatarPath(nextPath);
    setAvatarPathOverride(nextPath);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (session?.user) {
      await loadAndSyncProfile(session.user);
    }
  }, [session?.user, loadAndSyncProfile]);

  const beginSignUp = useCallback(() => {
    setIsSigningUp(true);
  }, []);

  const completeSignUp = useCallback(
    (nextProfile: Profile, recovery: PendingRecovery) => {
      setProfile(nextProfile);
      setPendingRecovery(recovery);
      setIsSigningUp(false);
    },
    []
  );

  const cancelSignUp = useCallback(() => {
    setIsSigningUp(false);
  }, []);

  const signOut = useCallback(async () => {
    setIsSigningUp(false);
    setPendingRecovery(null);
    setLanguageSyncWarning(false);
    setLanguageSyncError(null);
    await signOutAccount();
    setSession(null);
    setProfile(null);
  }, []);

  const clearPendingRecovery = useCallback(() => {
    setPendingRecovery(null);
  }, []);

  const dismissLanguageSyncWarning = useCallback(() => {
    setLanguageSyncWarning(false);
    setLanguageSyncError(null);
  }, []);

  const displayUsername =
    profile?.username || getFallbackUsernameFromUser(session?.user ?? null);

  const metaAvatarPath =
    typeof session?.user?.user_metadata?.avatar_path === 'string' &&
    session.user.user_metadata.avatar_path.trim().length > 0
      ? session.user.user_metadata.avatar_path
      : null;
  const profileAvatarPath =
    avatarPathOverride !== undefined ? avatarPathOverride : metaAvatarPath;

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      profileAvatarPath,
      displayUsername,
      loading,
      isSigningUp,
      pendingRecovery,
      languageSyncWarning,
      languageSyncError,
      beginSignUp,
      completeSignUp,
      cancelSignUp,
      setPendingRecovery,
      clearPendingRecovery,
      changeLanguage,
      updateAvatarPath,
      refreshProfile,
      signOut,
      dismissLanguageSyncWarning,
    }),
    [
      session,
      profile,
      profileAvatarPath,
      displayUsername,
      loading,
      isSigningUp,
      pendingRecovery,
      languageSyncWarning,
      languageSyncError,
      beginSignUp,
      completeSignUp,
      cancelSignUp,
      clearPendingRecovery,
      changeLanguage,
      updateAvatarPath,
      refreshProfile,
      signOut,
      dismissLanguageSyncWarning,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
