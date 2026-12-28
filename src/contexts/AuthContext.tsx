// Author: EuMuno (@eumuno)

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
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
import {
  clearSignedUrlCache,
  setSignedUrlCacheUser,
} from '../services/storageService';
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
      setSignedUrlCacheUser(data.session?.user?.id ?? null);
      setSession(data.session);
      setLoading(false);
    });

    // Keep onAuthStateChange synchronous (no DB queries inside callback) to avoid
    // Supabase JS v2 auth lock contention during SIGNED_IN / TOKEN_REFRESHED.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSignedUrlCacheUser(nextSession?.user?.id ?? null);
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

  // Supabase emits a fresh `session.user` object on every tab focus (SIGNED_IN /
  // TOKEN_REFRESHED) even though nothing changed. Keep the same `user` reference
  // while the identity and metadata version are unchanged, so effects that depend
  // on `user` never re-run (and pages never reload) when switching browser tabs.
  const stableUserRef = useRef<User | null>(null);
  const sessionUser = session?.user ?? null;
  const stableUser = useMemo<User | null>(() => {
    const previous = stableUserRef.current;
    if (
      sessionUser &&
      previous &&
      previous.id === sessionUser.id &&
      previous.updated_at === sessionUser.updated_at &&
      previous.last_sign_in_at === sessionUser.last_sign_in_at
    ) {
      return previous;
    }
    stableUserRef.current = sessionUser;
    return sessionUser;
  }, [sessionUser]);

  // Load and sync profile whenever the authenticated user changes
  useEffect(() => {
    setSignedUrlCacheUser(stableUser?.id ?? null);
    if (!stableUser) {
      setProfile(null);
      setAvatarPathOverride(undefined);
      return;
    }

    setAvatarPathOverride(undefined);
    void loadAndSyncProfile(stableUser);
  }, [stableUser, loadAndSyncProfile]);

  const languageSyncSeqRef = useRef(0);
  const languageSyncInFlightRef = useRef(false);
  const queuedLanguageSyncRef = useRef<{
    userId: string;
    language: SupportedLanguage;
    seq: number;
  } | null>(null);

  const flushLanguageSync = useCallback(async () => {
    if (languageSyncInFlightRef.current) return;

    languageSyncInFlightRef.current = true;
    try {
      while (queuedLanguageSyncRef.current) {
        const next = queuedLanguageSyncRef.current;
        queuedLanguageSyncRef.current = null;

        // Skip if user changed or signed out before this queued write started
        if (stableUserRef.current?.id !== next.userId) {
          continue;
        }

        try {
          const updated = await updateProfileLanguage(next.userId, next.language);
          if (
            next.seq === languageSyncSeqRef.current &&
            stableUserRef.current?.id === next.userId
          ) {
            setProfile(updated);
            setLanguageSyncWarning(false);
            setLanguageSyncError(null);
          }
        } catch (error) {
          logDevError('AuthContext:changeLanguage', error);
          if (
            next.seq === languageSyncSeqRef.current &&
            stableUserRef.current?.id === next.userId
          ) {
            // Local switch still succeeds; show non-blocking warning with mapped reason
            setLanguageSyncWarning(true);
            setLanguageSyncError(mapToErrorCode(error, 'profile_update'));
          }
        }
      }
    } finally {
      languageSyncInFlightRef.current = false;
    }
  }, []);

  const changeLanguage = useCallback(
    async (language: SupportedLanguage) => {
      const seq = ++languageSyncSeqRef.current;
      // Apply locally immediately without reloading or blocking UI
      await setActiveLanguage(language);

      if (seq !== languageSyncSeqRef.current) {
        return;
      }

      setLanguageSyncWarning(false);
      setLanguageSyncError(null);

      if (stableUser) {
        queuedLanguageSyncRef.current = {
          userId: stableUser.id,
          language,
          seq,
        };
        await flushLanguageSync();
      }
    },
    [stableUser, flushLanguageSync]
  );

  const updateAvatarPath = useCallback(async (nextPath: string | null) => {
    await updateProfileAvatarPath(nextPath);
    setAvatarPathOverride(nextPath);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (stableUser) {
      await loadAndSyncProfile(stableUser);
    }
  }, [stableUser, loadAndSyncProfile]);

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
    clearSignedUrlCache();
    setSignedUrlCacheUser(null);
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
    profile?.username || getFallbackUsernameFromUser(stableUser);

  const metaAvatarPath =
    typeof stableUser?.user_metadata?.avatar_path === 'string' &&
    stableUser.user_metadata.avatar_path.trim().length > 0
      ? stableUser.user_metadata.avatar_path
      : null;
  const profileAvatarPath =
    avatarPathOverride !== undefined ? avatarPathOverride : metaAvatarPath;

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: stableUser,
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
      stableUser,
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
