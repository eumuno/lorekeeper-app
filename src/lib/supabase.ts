// Author: EuMuno (@eumuno)

import { createClient, type SupabaseClient, type SupportedStorage } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabasePublishableKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY
)?.trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

type PersistenceMode = 'local' | 'session';
const PERSISTENCE_MODE_KEY = 'lorekeeper:auth_persistence';

let currentPersistenceMode: PersistenceMode = (() => {
  try {
    return window.localStorage.getItem(PERSISTENCE_MODE_KEY) === 'session'
      ? 'session'
      : 'local';
  } catch {
    return 'local';
  }
})();

export function setSessionPersistenceMode(mode: PersistenceMode): void {
  currentPersistenceMode = mode;
  try {
    window.localStorage.setItem(PERSISTENCE_MODE_KEY, mode);
  } catch {
    // Ignore storage write errors
  }
}

const adaptiveStorage: SupportedStorage = {
  getItem(key: string): string | null {
    try {
      const fromSession = window.sessionStorage.getItem(key);
      if (fromSession !== null) return fromSession;
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string): void {
    try {
      if (currentPersistenceMode === 'session') {
        window.sessionStorage.setItem(key, value);
        window.localStorage.removeItem(key);
      } else {
        window.localStorage.setItem(key, value);
        window.sessionStorage.removeItem(key);
      }
    } catch {
      // Ignore storage write errors
    }
  },
  removeItem(key: string): void {
    try {
      window.localStorage.removeItem(key);
      window.sessionStorage.removeItem(key);
    } catch {
      // Ignore storage removal errors
    }
  },
};

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabasePublishableKey!, {
      auth: {
        storage: adaptiveStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;
