/**
 * Auth Session Bootstrap
 * 
 * SINGLE SOURCE OF TRUTH for auth status.
 * Fetches ONCE per app session and stores in global state.
 * 
 * NEVER call /auth/me directly.
 * Use this module instead.
 */

import { getCurrentUser } from './authService';

export interface AuthSession {
  user: {
    id: string;
    email: string;
    name?: string;
    role?: 'user' | 'manager' | 'admin' | 'accountant';
    phone?: string | null;
    avatar_url?: string | null;
    employee_id?: string | null;
    is_primary?: boolean;
    permissions?: string[];
  } | null;
  loaded: boolean;
}

let sessionCache: AuthSession = {
  user: null,
  loaded: false,
};

let loadingPromise: Promise<AuthSession> | null = null;

/**
 * Load auth session ONCE per app session.
 * Subsequent calls return cached result.
 * 
 * This is the ONLY place that should call:
 * - /auth/me
 */
export async function loadAuthSession(): Promise<AuthSession> {
  // Return cached result if already loaded
  if (sessionCache.loaded) {
    return sessionCache;
  }

  // Return existing promise if already loading
  if (loadingPromise) {
    return loadingPromise;
  }

  // Start loading
  loadingPromise = (async () => {
    try {
      // Fetch user
      const { user, error } = await getCurrentUser();

      if (error || !user) {
        sessionCache = {
          user: null,
          loaded: true,
        };
        return sessionCache;
      }

      sessionCache = {
        user: user ? {
          id: user.id.toString(),
          email: user.email,
          name: user.name,
          role: user.role,
          phone: user.phone || null,
          avatar_url: user.avatar_url || null,
          employee_id: user.employee_id ?? null,
          is_primary: user.is_primary ?? false,
          permissions: user.permissions ?? [],
        } : null,
        loaded: true,
      };

      return sessionCache;
    } catch (error) {
      console.error('Error loading auth session:', error);
      sessionCache = {
        user: null,
        loaded: true,
      };
      return sessionCache;
    } finally {
      loadingPromise = null;
    }
  })();

  return loadingPromise;
}

/**
 * Get cached session (synchronous).
 * Returns null if not loaded yet.
 */
export function getCachedSession(): AuthSession | null {
  return sessionCache.loaded ? sessionCache : null;
}

/**
 * Clear session cache (on logout).
 */
export function clearAuthSession(): void {
  sessionCache = {
    user: null,
    loaded: false,
  };
  loadingPromise = null;
}

/**
 * Invalidate and reload session (after profile updates).
 */
export async function reloadAuthSession(): Promise<AuthSession> {
  clearAuthSession();
  return loadAuthSession();
}
