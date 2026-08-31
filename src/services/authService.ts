/**
 * Laravel JWT Authentication Service
 * 
 * PR #9: Final cutover - All authentication now uses Laravel JWT exclusively.
 * Supabase Auth has been completely removed and disabled.
 * 
 * IMPORTANT: This service ONLY works with Laravel JWT tokens.
 * Supabase JWT tokens are automatically rejected by the Laravel backend.
 * 
 * Token Storage (per .cursorrules):
 * - Access Token: Stored in memory (not localStorage)
 * - Refresh Token: Stored in httpOnly cookie (preferred) or secure storage
 * 
 * Migration Note: Users with existing Supabase sessions will need to log in again
 * after this cutover. Old Supabase tokens are automatically cleared on app load.
 */

import { laravelPost, laravelGet, LaravelApiError } from '@/integrations/laravel/client';

const REFRESH_TOKEN_COOKIE_NAME = 'refresh_token';
const REFRESH_TOKEN_STORAGE_KEY = 'laravel_refresh_token'; // Fallback if cookies not available
const ACCESS_TOKEN_STORAGE_KEY = 'laravel_access_token'; // Store access token persistently
const TOKEN_EXPIRY_STORAGE_KEY = 'laravel_token_expiry'; // Store token expiry

/**
 * Laravel User type (matches the Rigid ERP backend User model).
 *
 * Roles are the four Rigid ERP roles: user (engineer), manager, admin,
 * accountant. The legacy `provider` role and the marketplace-era
 * `interests`/`area`/`is_student` columns were removed alongside the
 * `drop_legacy_user_columns` migration.
 */
export interface LaravelUser {
  id: string; // UUID
  name: string;
  email: string;
  role: 'user' | 'manager' | 'admin' | 'accountant';
  phone?: string | null;
  avatar_url?: string | null;
  /**
   * Id of the Employee record linked to this user, when one exists.
   * Only present on the `/auth/me` payload (which eager-loads the
   * relation) — login/register responses omit it. Used by the UI to
   * answer "is this row mine?" (e.g. the Tasks "Assigned to me" filter).
   */
  employee_id?: string | null;
  is_primary?: boolean;
  permissions?: string[];
  employee?: {
    id: string;
    employee_code: string;
    display_name: string;
  } | null;
  created_at: string;
  updated_at: string;
}

/**
 * Auth tokens response
 */
export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

/**
 * Profile completion status
 */
export interface ProfileCompletion {
  is_complete: boolean;
  completed_steps: string[];
  next_step: string | null;
}

/**
 * Auth response with user and tokens
 */
export interface AuthResponse {
  user: LaravelUser;
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  profile_completion?: ProfileCompletion;
}

/**
 * Access token storage (persisted in sessionStorage for persistence across page refreshes)
 * Per .cursorrules: Access token stored in memory preferred, but we need persistence for page refreshes
 * Using sessionStorage as a compromise (cleared on browser close, but persists on refresh)
 */
let accessToken: string | null = null;
let tokenExpiry: number | null = null;

/**
 * Initialize token from storage on module load
 * This restores tokens after page refresh
 */
function initTokenFromStorage(): void {
  try {
    const storedToken = sessionStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
    const storedExpiry = sessionStorage.getItem(TOKEN_EXPIRY_STORAGE_KEY);
    
    if (storedToken && storedExpiry) {
      const expiryTime = parseInt(storedExpiry, 10);
      // Check if token is expired
      if (Date.now() < expiryTime) {
        accessToken = storedToken;
        tokenExpiry = expiryTime;
      } else {
        // Token expired - clear storage
        sessionStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
        sessionStorage.removeItem(TOKEN_EXPIRY_STORAGE_KEY);
      }
    }
  } catch (error) {
    // Storage unavailable - ignore
    console.warn('Failed to restore token from storage:', error);
  }
}

// Initialize on module load
initTokenFromStorage();

/**
 * Get access token (from memory or storage)
 * Exported for use in other modules
 */
export function getAccessToken(): string | null {
  // If memory token exists and is valid, use it
  if (tokenExpiry && Date.now() < tokenExpiry && accessToken) {
    return accessToken;
  }
  
  // Try to restore from storage if memory is empty
  if (!accessToken) {
    initTokenFromStorage();
  }
  
  // Check if restored token is expired
  if (tokenExpiry && Date.now() >= tokenExpiry) {
    accessToken = null;
    tokenExpiry = null;
    try {
      sessionStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
      sessionStorage.removeItem(TOKEN_EXPIRY_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    return null;
  }
  
  return accessToken;
}

/**
 * Set access token (in memory and storage)
 */
export function setAccessToken(token: string, expiresIn: number): void {
  accessToken = token;
  // Set expiry 30 seconds before actual expiry for safety
  tokenExpiry = Date.now() + (expiresIn - 30) * 1000;
  
  // Persist to storage
  try {
    sessionStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, token);
    sessionStorage.setItem(TOKEN_EXPIRY_STORAGE_KEY, tokenExpiry.toString());
  } catch (error) {
    console.warn('Failed to persist access token to storage:', error);
  }
}

/**
 * Clear access token (from memory and storage)
 */
export function clearAccessToken(): void {
  accessToken = null;
  tokenExpiry = null;
  
  try {
    sessionStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
    sessionStorage.removeItem(TOKEN_EXPIRY_STORAGE_KEY);
  } catch (error) {
    console.warn('Failed to clear access token from storage:', error);
  }
}

/**
 * Get refresh token from httpOnly cookie or fallback storage
 * Exported for use in other modules
 */
export function getRefreshToken(): string | null {
  // Try to get from cookie first (if available via document.cookie)
  // Note: httpOnly cookies are not accessible via JavaScript, so we use a fallback
  // In production, refresh token should be set as httpOnly cookie by backend
  const cookieValue = document.cookie
    .split('; ')
    .find(row => row.startsWith(`${REFRESH_TOKEN_COOKIE_NAME}=`))
    ?.split('=')[1];
  
  if (cookieValue) {
    return decodeURIComponent(cookieValue);
  }
  
  // Fallback to sessionStorage (more secure than localStorage per .cursorrules)
  // This is a temporary solution - in production, backend should set httpOnly cookie
  try {
    return sessionStorage.getItem(REFRESH_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * Set refresh token in storage
 */
function setRefreshToken(token: string): void {
  // Try to set in sessionStorage (fallback)
  // In production, backend should set httpOnly cookie via Set-Cookie header
  try {
    sessionStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, token);
  } catch (error) {
    console.error('Failed to store refresh token:', error);
  }
}

/**
 * Clear refresh token from storage
 */
function clearRefreshToken(): void {
  try {
    sessionStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
  } catch (error) {
    console.error('Failed to clear refresh token:', error);
  }
  
  // Clear cookie if it exists (for non-httpOnly cookies)
  document.cookie = `${REFRESH_TOKEN_COOKIE_NAME}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`;
}

/**
 * Register a new user
 */
export async function register(
  name: string,
  email: string,
  password: string,
  passwordConfirmation: string,
  phone?: string
): Promise<{ user: LaravelUser | null; error: Error | null }> {
  try {
    const requestBody: Record<string, string> = {
      name,
      email,
      password,
      password_confirmation: passwordConfirmation,
    };
    
    // Add phone if provided (must be in E.164 format: +201XXXXXXXXX)
    if (phone) {
      requestBody.phone = phone;
    }
    
    const response = await laravelPost<AuthResponse & { otp?: string }>('/auth/register', requestBody);

    const { user, access_token, refresh_token, expires_in, otp } = response;
    
    // Store tokens
    setAccessToken(access_token, expires_in);
    setRefreshToken(refresh_token);

    // In local environment, save OTP and email for demo mode
    if (import.meta.env.DEV && otp && user?.email) {
      sessionStorage.setItem('pending_otp', otp);
      sessionStorage.setItem('pending_verification_email', user.email);
    }

    return { user, error: null };
  } catch (error) {
    if (error instanceof LaravelApiError) {
      // Preserve validation errors
      if (error.code === 'VALIDATION_ERROR' && error.details) {
        const { ValidationError } = await import('@/utils/ValidationError');
        const { extractValidationErrors } = await import('@/utils/validation');
        const validationErrors = extractValidationErrors(error);
        return { user: null, error: new ValidationError(error.message, validationErrors) };
      }
      return { user: null, error: new Error(error.message) };
    }
    return { user: null, error: error instanceof Error ? error : new Error('Registration failed') };
  }
}

/**
 * Login user
 */
export async function login(
  email: string,
  password: string
): Promise<{ user: LaravelUser | null; profileCompletion: ProfileCompletion | null; error: Error | null }> {
  try {
    const response = await laravelPost<AuthResponse>('/auth/login', {
      email,
      password,
    });

    const { user, access_token, refresh_token, expires_in, profile_completion } = response;
    
    // Store tokens
    setAccessToken(access_token, expires_in);
    setRefreshToken(refresh_token);

    return { 
      user, 
      profileCompletion: profile_completion || null,
      error: null 
    };
  } catch (error) {
    if (error instanceof LaravelApiError) {
      // Preserve validation errors
      if (error.code === 'VALIDATION_ERROR' && error.details) {
        const { ValidationError } = await import('@/utils/ValidationError');
        const { extractValidationErrors } = await import('@/utils/validation');
        const validationErrors = extractValidationErrors(error);
        return { user: null, profileCompletion: null, error: new ValidationError(error.message, validationErrors) };
      }
      return { user: null, profileCompletion: null, error: new Error(error.message) };
    }
    return { user: null, profileCompletion: null, error: error instanceof Error ? error : new Error('Login failed') };
  }
}

/**
 * Refresh access token using refresh token
 */
export async function refreshToken(): Promise<{ accessToken: string | null; error: Error | null }> {
  const refreshTokenValue = getRefreshToken();
  
  if (!refreshTokenValue) {
    return { accessToken: null, error: new Error('No refresh token available') };
  }

  try {
    const response = await laravelPost<AuthTokens>('/auth/refresh', {
      refresh_token: refreshTokenValue,
    });

    const { access_token, refresh_token, expires_in } = response;
    
    // Update tokens
    setAccessToken(access_token, expires_in);
    setRefreshToken(refresh_token);

    return { accessToken: access_token, error: null };
  } catch (error) {
    // If refresh fails, clear all tokens
    clearAccessToken();
    clearRefreshToken();
    
    if (error instanceof LaravelApiError) {
      return { accessToken: null, error: new Error(error.message) };
    }
    return { accessToken: null, error: error instanceof Error ? error : new Error('Token refresh failed') };
  }
}

/**
 * Logout user
 */
export async function logout(): Promise<{ error: Error | null }> {
  const accessTokenValue = getAccessToken();
  const refreshTokenValue = getRefreshToken();

  // Clear tokens immediately (optimistic)
  clearAccessToken();
  clearRefreshToken();

  // Try to invalidate tokens on server (best effort)
  if (accessTokenValue) {
    try {
      await laravelPost('/auth/logout', {
        refresh_token: refreshTokenValue || undefined,
      }, {
        headers: {
          'Authorization': `Bearer ${accessTokenValue}`,
        },
      });
    } catch (error) {
      // Ignore errors - tokens are already cleared locally
      console.warn('Logout request failed, but tokens cleared locally:', error);
    }
  }

  return { error: null };
}

/**
 * Get current authenticated user
 */
export async function getCurrentUser(): Promise<{ 
  user: LaravelUser | null; 
  error: Error | null;
  profileCompletion?: ProfileCompletion;
}> {
  let accessTokenValue = getAccessToken();
  
  // If no access token but refresh token exists, try to refresh first
  if (!accessTokenValue) {
    const refreshTokenValue = getRefreshToken();
    if (refreshTokenValue) {
      // Try to refresh the access token
      const refreshResult = await refreshToken();
      if (refreshResult.accessToken && !refreshResult.error) {
        accessTokenValue = refreshResult.accessToken;
      }
    }
  }
  
  if (!accessTokenValue) {
    return { user: null, error: new Error('No access token available') };
  }

  try {
    const response = await laravelGet<{ 
      user: LaravelUser;
      profile_completion?: ProfileCompletion;
    }>('/auth/me', {}, {
      headers: {
        'Authorization': `Bearer ${accessTokenValue}`,
      },
    });

    return { 
      user: response.user, 
      error: null, 
      profileCompletion: response.profile_completion || undefined,
    };
  } catch (error) {
    // If token is expired or invalid, try to refresh
    if (error instanceof LaravelApiError && 
        (error.code === 'TOKEN_EXPIRED' || error.code === 'TOKEN_INVALID' || error.code === 'UNAUTHENTICATED')) {
      
      // Try to refresh token
      const refreshResult = await refreshToken();
      
      if (refreshResult.accessToken && !refreshResult.error) {
        // Retry with new token
        try {
          const retryResponse = await laravelGet<{ user: LaravelUser }>('/auth/me', {}, {
            headers: {
              'Authorization': `Bearer ${refreshResult.accessToken}`,
            },
          });
          return { 
            user: retryResponse.user, 
            error: null,
          };
        } catch (retryError) {
          return { user: null, error: retryError instanceof Error ? retryError : new Error('Failed to get user') };
        }
      }
      
      // Refresh failed - return original error
      return { user: null, error: new Error('Session expired. Please login again.') };
    }
    
    if (error instanceof LaravelApiError) {
      return { user: null, error: new Error(error.message) };
    }
    return { user: null, error: error instanceof Error ? error : new Error('Failed to get user') };
  }
}

// ---------------------------------------------------------------------------
// Impersonation — admin logs in as another user
// ---------------------------------------------------------------------------

const IMPERSONATION_KEY = 'regd-impersonation';

export interface ImpersonationState {
  /** The admin's original JWT token so we can switch back. */
  adminToken: string;
  adminTokenExpiry: number;
  /** Name + role of the admin for the banner display. */
  adminName: string;
}

/** Whether the current session is an impersonation. */
export function getImpersonation(): ImpersonationState | null {
  try {
    const raw = sessionStorage.getItem(IMPERSONATION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Start impersonating — store the admin's current token, then swap
 * in the target user's token.
 */
export function startImpersonation(
  targetToken: string,
  targetExpiresIn: number,
  adminName: string,
): void {
  const currentToken = getAccessToken();
  const currentExpiry = tokenExpiry;
  if (!currentToken || !currentExpiry) {
    throw new Error('No active admin session to save.');
  }

  // Save admin's token so we can restore it later.
  try {
    sessionStorage.setItem(
      IMPERSONATION_KEY,
      JSON.stringify({
        adminToken: currentToken,
        adminTokenExpiry: currentExpiry,
        adminName,
      } satisfies ImpersonationState),
    );
  } catch {
    throw new Error('Failed to save admin session.');
  }

  // Swap in the target user's token.
  setAccessToken(targetToken, targetExpiresIn);
}

/**
 * Stop impersonating — restore the admin's original token.
 * Returns true if successful, false if there was no impersonation.
 */
export function stopImpersonation(): boolean {
  const state = getImpersonation();
  if (!state) return false;

  // Restore admin token.
  setAccessToken(state.adminToken, Math.max(0, (state.adminTokenExpiry - Date.now()) / 1000));

  // Clean up.
  try {
    sessionStorage.removeItem(IMPERSONATION_KEY);
  } catch {
    // Non-critical.
  }

  return true;
}

/**
 * Check if user is authenticated (has access token)
 */
export function isAuthenticated(): boolean {
  return getAccessToken() !== null;
}

/**
 * Check if a refresh token is available (can restore session)
 */
export function hasRefreshToken(): boolean {
  return getRefreshToken() !== null;
}

/**
 * Get authorization header for API requests
 */
export function getAuthHeader(): { Authorization: string } | {} {
  const token = getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/**
 * Handle API error and refresh token if needed
 * This should be called when an API request returns 401
 */
export async function handleAuthError(error: LaravelApiError): Promise<boolean> {
  if (error.code === 'TOKEN_EXPIRED' || error.code === 'TOKEN_INVALID' || error.code === 'UNAUTHENTICATED') {
    // Try to refresh token
    const refreshResult = await refreshToken();
    return refreshResult.accessToken !== null && refreshResult.error === null;
  }
  return false;
}

/**
 * Request password reset OTP
 * 
 * POST /api/v1/auth/forgot-password
 */
export async function forgotPassword(email: string): Promise<{ error: Error | null }> {
  try {
    await laravelPost('/auth/forgot-password', {
      email,
    });

    return { error: null };
  } catch (error) {
    if (error instanceof LaravelApiError) {
      // Preserve validation errors
      if (error.code === 'VALIDATION_ERROR' && error.details) {
        const { ValidationError } = await import('@/utils/ValidationError');
        const { extractValidationErrors } = await import('@/utils/validation');
        const validationErrors = extractValidationErrors(error);
        return { error: new ValidationError(error.message, validationErrors) };
      }
      return { error: new Error(error.message) };
    }
    return { error: error instanceof Error ? error : new Error('Failed to request password reset') };
  }
}

/**
 * Reset password with OTP
 * 
 * POST /api/v1/auth/reset-password
 */
export async function resetPasswordWithOtp(
  email: string,
  otp: string,
  password: string,
  passwordConfirmation: string
): Promise<{ error: Error | null }> {
  try {
    await laravelPost('/auth/reset-password', {
      email,
      otp,
      password,
      password_confirmation: passwordConfirmation,
    });

    return { error: null };
  } catch (error) {
    if (error instanceof LaravelApiError) {
      // Preserve validation errors
      if (error.code === 'VALIDATION_ERROR' && error.details) {
        const { ValidationError } = await import('@/utils/ValidationError');
        const { extractValidationErrors } = await import('@/utils/validation');
        const validationErrors = extractValidationErrors(error);
        return { error: new ValidationError(error.message, validationErrors) };
      }
      return { error: new Error(error.message) };
    }
    return { error: error instanceof Error ? error : new Error('Failed to reset password') };
  }
}
