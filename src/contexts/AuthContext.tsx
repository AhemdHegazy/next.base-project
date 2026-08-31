/**
 * Authentication Context
 * 
 * PR #9: Final cutover - Now uses Laravel JWT authentication.
 * Supabase Auth has been completely replaced.
 * 
 * Features:
 * - JWT access tokens (stored in memory)
 * - Refresh tokens (stored in sessionStorage, httpOnly cookie preferred)
 * - Automatic token refresh on expiry
 * - Graceful handling of expired Supabase tokens
 */

import { createContext, useContext, useEffect, useState, ReactNode, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from '@/hooks/use-toast';
import {
  register as authRegister,
  login as authLogin,
  logout as authLogout,
  getCurrentUser,
  refreshToken,
  isAuthenticated,
  hasRefreshToken,
  forgotPassword as authForgotPassword,
  resetPasswordWithOtp as authResetPasswordWithOtp,
  getImpersonation,
  startImpersonation,
  stopImpersonation as stopImpersonationService,
  type LaravelUser,
} from '@/services/authService';
import { impersonateUser as impersonateUserApi } from '@/services/adminUsersGateway';
import { LaravelApiError } from '@/integrations/laravel/client';

/**
 * Profile interface (matches Laravel User model + profile fields)
 */
export interface Profile {
  id: string;
  user_id: string;
  full_name: string | null;
  avatar_url: string | null;
  phone: string | null;
  onboarding_completed: boolean;
  next_onboarding_step: string | null;
  preferred_areas: string[];
  interests: string[];
  university: string | null;
  graduation_status: 'student' | 'fresh_grad' | 'experienced' | null;
  career: string | null;
  graduation_year: number | null;
}

/**
 * User interface (compatible with existing code).
 * Roles are the four Rigid ERP roles: user (engineer), manager, admin, accountant.
 */
export interface User {
  id: string;
  email: string;
  name?: string;
  role?: 'user' | 'manager' | 'admin' | 'accountant';
  is_primary?: boolean;
  permissions?: string[];
  phone?: string | null;
  avatar_url?: string | null;
  /**
   * Id of the linked Employee record, when one exists. Sourced from
   * `/auth/me` (which eager-loads the relation). Used by the UI to
   * answer "is this row mine?" — e.g. the Tasks "Assigned to me" filter.
   * Undefined until /auth/me has resolved.
   */
  employee_id?: string | null;
}

/**
 * Session interface (for compatibility)
 */
export interface Session {
  access_token: string;
  user: User;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  /** True when an admin is impersonating another user. */
  isImpersonating: boolean;
  /** Name of the admin doing the impersonating (for the banner). */
  impersonatingAdminName: string | null;
  signUp: (email: string, password: string, fullName?: string, phone?: string) => Promise<{ error: Error | null }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null; profileCompletion: { is_complete: boolean; completed_steps: string[]; next_step: string | null } | null }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: Error | null }>;
  resetPasswordWithOtp: (email: string, otp: string, password: string, passwordConfirmation: string) => Promise<{ error: Error | null }>;
  updateProfile: (updates: Partial<Profile>) => Promise<{ error: Error | null }>;
  refreshProfile: () => Promise<void>;
  reloadSession: () => Promise<void>;
  /** Admin impersonation — switch to another user's session. */
  impersonate: (userId: string) => Promise<void>;
  /** Stop impersonating — restore the admin's original session. */
  stopImpersonating: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  // Every server query is scoped to the signed-in account, so the cache
  // has to be dropped whenever the identity changes — see signIn/signOut.
  const queryClient = useQueryClient();

  // Impersonation state
  const impersonationState = getImpersonation();
  const [isImpersonating, setIsImpersonating] = useState(!!impersonationState);
  const [impersonatingAdminName, setImpersonatingAdminName] = useState<string | null>(
    impersonationState?.adminName ?? null,
  );

  /**
   * Convert Laravel user to User interface
   */
  const laravelUserToUser = (laravelUser: LaravelUser): User => {
    return {
      id: laravelUser.id, // already a UUID string in the ERP
      email: laravelUser.email,
      name: laravelUser.name,
      role: laravelUser.role,
      phone: laravelUser.phone || null,
      avatar_url: laravelUser.avatar_url || null,
      employee_id: laravelUser.employee_id ?? null,
    };
  };

  /**
   * Clear all Supabase tokens and session data
   * PR #9: Supabase Auth is completely disabled - all tokens must be cleared
   */
  const clearSupabaseTokens = useCallback(() => {
    try {
      if (typeof window === 'undefined') return;
      
      // Clear localStorage Supabase keys
      if (window.localStorage) {
        const localStorageKeys = Object.keys(localStorage);
        const supabaseLocalKeys = localStorageKeys.filter(key => 
          key.startsWith('sb-') || 
          key.includes('supabase') ||
          key.startsWith('supabase.auth')
        );
        supabaseLocalKeys.forEach(key => {
          try {
            localStorage.removeItem(key);
          } catch (e) {
            console.warn(`Failed to remove localStorage key: ${key}`, e);
          }
        });
      }
      
      // Clear sessionStorage Supabase keys
      if (window.sessionStorage) {
        const sessionStorageKeys = Object.keys(sessionStorage);
        const supabaseSessionKeys = sessionStorageKeys.filter(key => 
          key.startsWith('sb-') || 
          key.includes('supabase') ||
          key.startsWith('supabase.auth')
        );
        supabaseSessionKeys.forEach(key => {
          try {
            sessionStorage.removeItem(key);
          } catch (e) {
            console.warn(`Failed to remove sessionStorage key: ${key}`, e);
          }
        });
      }
      
      // Clear any Supabase cookies
      if (document.cookie) {
        document.cookie.split(';').forEach(cookie => {
          const cookieName = cookie.split('=')[0].trim();
          if (cookieName.startsWith('sb-') || cookieName.includes('supabase')) {
            // Clear cookie by setting it to expire in the past
            document.cookie = `${cookieName}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`;
            document.cookie = `${cookieName}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=${window.location.hostname};`;
          }
        });
      }
    } catch (error) {
      console.warn('Failed to clear Supabase tokens:', error);
    }
  }, []);

  /**
   * Convert Laravel user to Profile interface
   * Note: This is a simplified mapping - profile data may need to come from /auth/me or separate endpoint
   */
  const laravelUserToProfile = (laravelUser: LaravelUser): Profile => {
    return {
      id: laravelUser.id,
      user_id: laravelUser.id,
      full_name: laravelUser.name || null,
      avatar_url: laravelUser.avatar_url || null,
      phone: laravelUser.phone || null,
      onboarding_completed: true, // Always true for template (no onboarding)
      next_onboarding_step: null,
      preferred_areas: [],
      // Legacy field — kept on the Profile type for now to avoid touching
      // every consumer in this pass. Always empty after the
      // drop_legacy_user_columns migration.
      interests: [],
      university: null,
      graduation_status: null,
      career: null,
      graduation_year: null,
    };
  };

  /**
   * Fetch current user and profile
   * PR #9: Only uses Laravel JWT - Supabase tokens are rejected
   */
  const fetchUser = useCallback(async () => {
    try {
      const { user: laravelUser, error } = await getCurrentUser();
      
      if (error || !laravelUser) {
        // PR #9: If error is due to expired/invalid token (including Supabase tokens), try to refresh
        if (error?.message.includes('expired') || error?.message.includes('invalid') || error?.message.includes('TOKEN_INVALID')) {
          // Clear Supabase tokens if present
          clearSupabaseTokens();
          
          const refreshResult = await refreshToken();
          if (refreshResult.accessToken && !refreshResult.error) {
            // Retry after refresh
            const retryResult = await getCurrentUser();
            if (retryResult.user && !retryResult.error) {
              setUser(laravelUserToUser(retryResult.user));
              setProfile(laravelUserToProfile(retryResult.user));
              setSession({
                access_token: refreshResult.accessToken,
                user: laravelUserToUser(retryResult.user),
              });
              return;
            }
          }
        }
        
        // Clear state if we can't get user (including if Supabase token was rejected)
        clearSupabaseTokens();
        setUser(null);
        setSession(null);
        setProfile(null);
        return;
      }

      const userObj = laravelUserToUser(laravelUser);
      const profileObj = laravelUserToProfile(laravelUser);
      
      setUser(userObj);
      setProfile(profileObj);
      
      // Get access token for session
      const { getAccessToken } = await import('@/services/authService');
      const token = getAccessToken();
      if (token) {
        setSession({
          access_token: token,
          user: userObj,
        });
      }
    } catch (error) {
      console.error('Error fetching user:', error);
      // PR #9: Clear Supabase tokens on any error
      clearSupabaseTokens();
      setUser(null);
      setSession(null);
      setProfile(null);
    }
  }, [clearSupabaseTokens]);

  // Track if auth has been initialized to prevent re-initialization
  const hasInitializedRef = useRef(false);

  /**
   * Initialize auth state on mount
   * Uses bootstrap session loader - fetches ONCE per app session
   */
  useEffect(() => {
    // Only initialize once - prevent infinite loops
    if (hasInitializedRef.current) {
      return;
    }

    hasInitializedRef.current = true;

    const initAuth = async () => {
      try {
        setLoading(true);
        
        // PR #9: Always clear Supabase tokens first (they are no longer valid)
        clearSupabaseTokens();
        
        // Use bootstrap session loader - fetches /auth/me ONCE
        const { loadAuthSession } = await import('@/services/authSession');
        const session = await loadAuthSession();
        
        if (session.user) {
          // Convert session user to User interface
          setUser(session.user);
          
          // Build profile from session data
          const profileObj: Profile = {
            id: session.user.id,
            user_id: session.user.id,
            full_name: session.user.name || null,
            avatar_url: session.user.avatar_url || null,
            phone: session.user.phone || null,
            onboarding_completed: true, // Always true for template
            next_onboarding_step: null,
            preferred_areas: [],
            interests: [],
            university: null,
            graduation_status: null,
            career: null,
            graduation_year: null,
          };
          setProfile(profileObj);
          
          // Get access token for session
          const { getAccessToken } = await import('@/services/authService');
          const token = getAccessToken();
          if (token) {
            setSession({
              access_token: token,
              user: session.user,
            });
          }
        } else {
          // No user - clear state
          setUser(null);
          setSession(null);
          setProfile(null);
        }
      } catch (error) {
        console.error('Error initializing auth:', error);
        // Ensure state is clear on error
        setUser(null);
        setSession(null);
        setProfile(null);
        hasInitializedRef.current = false; // Reset on error to allow retry
      } finally {
        setLoading(false);
      }
    };

    initAuth();

    // Set up periodic token refresh (every 30 minutes)
    // NOTE: This only refreshes tokens, does NOT fetch user/onboarding status
    const refreshInterval = setInterval(async () => {
      if (isAuthenticated()) {
        try {
          await refreshToken();
        } catch (error) {
          console.error('Background token refresh failed:', error);
        }
      }
    }, 30 * 60 * 1000); // 30 minutes

    return () => clearInterval(refreshInterval);
  }, [clearSupabaseTokens]); // Removed fetchUser dependency - using bootstrap loader instead

  /**
   * Register new user
   */
  const signUp = async (email: string, password: string, fullName?: string, phone?: string) => {
    try {
      const { user: laravelUser, error } = await authRegister(
        fullName || email.split('@')[0], // Use email prefix if no name
        email,
        password,
        password,
        phone // Pass phone number to register function
      );

      if (error || !laravelUser) {
        return { error: error || new Error('Registration failed') };
      }

      // Update user with phone if provided (may need separate API call)
      // For now, phone will be set via profile update
      
      const userObj = laravelUserToUser(laravelUser);
      const profileObj = laravelUserToProfile(laravelUser);
      
      if (phone) {
        profileObj.phone = phone;
      }
      
      setUser(userObj);
      setProfile(profileObj);
      
      const { getAccessToken } = await import('@/services/authService');
      const token = getAccessToken();
      if (token) {
        setSession({
          access_token: token,
          user: userObj,
        });
      }

      // Reload session to get updated onboarding status
      // After registration, user will go through OTP verification, then onboarding
      await reloadSession();

      return { error: null };
    } catch (error) {
      return { error: error instanceof Error ? error : new Error('Registration failed') };
    }
  };

  /**
   * Sign in user
   */
  const signIn = async (email: string, password: string) => {
    try {
      const { user: laravelUser, profileCompletion, error } = await authLogin(email, password);

      if (error || !laravelUser) {
        return { error: error || new Error('Login failed'), profileCompletion: null };
      }

      const userObj = laravelUserToUser(laravelUser);
      const profileObj = laravelUserToProfile(laravelUser);

      // Drop every cached query from the previous session before the new
      // user's pages mount. Sign-out is a client-side navigation, not a
      // reload, so without this the incoming account renders the outgoing
      // account's rows until each query refetches — that's how an admin's
      // full project list showed up under a manager's Projects page.
      queryClient.clear();

      setUser(userObj);
      setProfile(profileObj);

      // Fresh login starts with all collapsible sidebar groups collapsed
      // (for every role). The rail restores expand state from this key on
      // load, so clearing it here gives a clean, fully-collapsed nav; the
      // "auto-open the active group" effect still opens a group only once
      // the user navigates into one.
      try {
        localStorage.removeItem('regd:nav:groupsExpanded');
      } catch {
        // localStorage unavailable — ignore; nav still works.
      }

      const { getAccessToken } = await import('@/services/authService');
      const token = getAccessToken();
      if (token) {
        setSession({
          access_token: token,
          user: userObj,
        });
      }

      // Reload session to get updated onboarding status
      await reloadSession();

      return { error: null, profileCompletion: profileCompletion || null };
    } catch (error) {
      // PR #9: Handle Supabase token rejection gracefully
      if (error instanceof LaravelApiError) {
        if (error.code === 'TOKEN_INVALID' || error.code === 'UNAUTHENTICATED') {
          // Clear any remaining Supabase tokens
          clearSupabaseTokens();
          toast({
            title: 'Session Expired',
            description: 'Your previous session has expired. Please login again.',
            variant: 'destructive',
          });
        }
      }
      
      return { error: error instanceof Error ? error : new Error('Login failed'), profileCompletion: null };
    }
  };

  /**
   * Sign out user
   */
  const signOut = async () => {
    try {
      await authLogout();
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      // Always clear state and tokens, even if logout request fails
      setUser(null);
      setSession(null);
      setProfile(null);
      
      // Clear session cache
      const { clearAuthSession } = await import('@/services/authSession');
      clearAuthSession();
      
      // Clear tokens
      const { clearAccessToken } = await import('@/services/authService');
      clearAccessToken();

      // Drop cached server data so it can't be rendered to the next
      // account that signs in from this tab.
      queryClient.clear();

      navigate('/auth');
    }
  };

  /**
   * Request password reset OTP
   */
  const resetPassword = async (email: string) => {
    try {
      const { error } = await authForgotPassword(email);
      return { error };
    } catch (error) {
      return { error: error instanceof Error ? error : new Error('Failed to request password reset') };
    }
  };

  /**
   * Reset password with OTP
   */
  const resetPasswordWithOtp = async (email: string, otp: string, password: string, passwordConfirmation: string) => {
    try {
      const { error } = await authResetPasswordWithOtp(email, otp, password, passwordConfirmation);
      return { error };
    } catch (error) {
      return { error: error instanceof Error ? error : new Error('Failed to reset password') };
    }
  };

  /**
   * Update profile
   */
  const updateProfile = async (updates: Partial<Profile>) => {
    if (!user) return { error: new Error('Not authenticated') };

    // TODO: Implement profile update via Laravel API
    // For now, update local state optimistically
    if (profile) {
      setProfile({ ...profile, ...updates });
    }

    return { error: null };
  };

  /**
   * Refresh profile data
   */
  const refreshProfile = async () => {
    await fetchUser();
  };

  /**
   * Reload auth session (after profile updates)
   */
  const reloadSession = useCallback(async () => {
    const { reloadAuthSession } = await import('@/services/authSession');
    const session = await reloadAuthSession();
    
    if (session.user) {
      setUser(session.user);
      // Build profile from session
      const profileObj: Profile = {
        id: session.user.id,
        user_id: session.user.id,
        full_name: session.user.name || null,
        avatar_url: session.user.avatar_url || null,
        phone: session.user.phone || null,
        onboarding_completed: true,
        next_onboarding_step: null,
        preferred_areas: [],
        interests: [],
        university: null,
        graduation_status: null,
        career: null,
        graduation_year: null,
      };
      setProfile(profileObj);
    } else {
      setUser(null);
      setProfile(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // State setters are stable and don't need to be in deps

  // ---------------------------------------------------------------
  // Impersonation
  // ---------------------------------------------------------------

  const impersonate = useCallback(async (userId: string) => {
    const adminName = user?.name ?? 'Admin';
    const result = await impersonateUserApi(userId);

    // Save admin token, swap in the target user's token.
    startImpersonation(result.token, result.expires_in, adminName);
    setIsImpersonating(true);
    setImpersonatingAdminName(adminName);

    // Reload session to pick up the new user.
    window.location.href = '/';
  }, [user?.name]);

  const stopImpersonatingFn = useCallback(() => {
    stopImpersonationService();
    setIsImpersonating(false);
    setImpersonatingAdminName(null);

    // Full reload to re-init as the admin.
    window.location.href = '/admin';
  }, []);

  return (
    <AuthContext.Provider value={{
      user,
      session,
      profile,
      loading,
      isImpersonating,
      impersonatingAdminName,
      signUp,
      signIn,
      signOut,
      resetPassword,
      resetPasswordWithOtp,
      updateProfile,
      refreshProfile,
      reloadSession,
      impersonate,
      stopImpersonating: stopImpersonatingFn,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
