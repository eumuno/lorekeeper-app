// Author: EuMuno (@eumuno)

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';

export interface NavigationGuardHandler {
  /** Returns true when the active editor/sheet has unsaved changes. */
  isDirty: () => boolean;
  /**
   * Called when the user attempts an internal navigation while dirty.
   * The handler may flush/save or open a confirmation dialog, then invoke
   * `proceed()` if navigation should continue.
   */
  onAttemptLeave: (proceed: () => void) => void;
}

interface NavigationGuardContextValue {
  registerGuard: (handler: NavigationGuardHandler) => () => void;
  isNavigationBlocked: () => boolean;
  requestNavigation: (proceed: () => void) => void;
}

const NavigationGuardContext =
  createContext<NavigationGuardContextValue | null>(null);

export function NavigationGuardProvider({ children }: { children: ReactNode }) {
  const guardRef = useRef<NavigationGuardHandler | null>(null);

  const registerGuard = useCallback((handler: NavigationGuardHandler) => {
    guardRef.current = handler;
    return () => {
      if (guardRef.current === handler) {
        guardRef.current = null;
      }
    };
  }, []);

  const isNavigationBlocked = useCallback(() => {
    return Boolean(guardRef.current?.isDirty());
  }, []);

  const requestNavigation = useCallback((proceed: () => void) => {
    const activeGuard = guardRef.current;
    if (activeGuard && activeGuard.isDirty()) {
      activeGuard.onAttemptLeave(proceed);
      return;
    }
    proceed();
  }, []);

  const value = useMemo<NavigationGuardContextValue>(
    () => ({
      registerGuard,
      isNavigationBlocked,
      requestNavigation,
    }),
    [registerGuard, isNavigationBlocked, requestNavigation]
  );

  return (
    <NavigationGuardContext.Provider value={value}>
      {children}
    </NavigationGuardContext.Provider>
  );
}

export function useNavigationGuard(): NavigationGuardContextValue {
  const ctx = useContext(NavigationGuardContext);
  if (!ctx) {
    throw new Error(
      'useNavigationGuard must be used within NavigationGuardProvider'
    );
  }
  return ctx;
}
