/**
 * Feature Flags Configuration
 * 
 * Controls gradual migration from Supabase to Laravel backend.
 * Flags can be toggled via environment variables for instant rollback.
 * 
 * Environment Variables:
 * - VITE_USE_LARAVEL_LISTINGS: Enable Laravel listings endpoints (default: false)
 * - VITE_USE_LARAVEL_AUTH: Enable Laravel authentication (default: false)
 * - VITE_USE_LARAVEL_PROVIDERS: Enable Laravel providers endpoints (default: false)
 * - VITE_USE_LARAVEL_REVIEWS: Enable Laravel reviews endpoints (default: false)
 * - VITE_USE_LARAVEL_BOOKINGS: Enable Laravel bookings endpoints (default: false)
 * - VITE_USE_LARAVEL_PROVIDER_DASHBOARD: Enable Laravel provider dashboard (default: false)
 * - VITE_USE_LARAVEL_ADMIN: Enable Laravel admin endpoints (default: false)
 * - VITE_USE_LARAVEL_SEARCH: Enable Laravel search endpoint (default: false)
 * - VITE_USE_LARAVEL_SAVED_ITEMS: Enable Laravel saved items endpoints (default: false)
 * 
 * Usage:
 * ```typescript
 * import { getFeatureFlags, isFeatureEnabled } from '@/config/featureFlags';
 * 
 * const flags = getFeatureFlags();
 * if (flags.useLaravelListings) {
 *   // Use Laravel API
 * } else {
 *   // Use Supabase
 * }
 * 
 * // Or use helper
 * if (isFeatureEnabled('useLaravelListings')) {
 *   // Use Laravel API
 * }
 * ```
 */

export interface FeatureFlags {
  // Auth module
  useLaravelAuth: boolean;
  
  // Data modules (read operations)
  /** Enable Laravel listings endpoints (GET /api/v1/listings, etc.) */
  useLaravelListings: boolean;
  useLaravelProviders: boolean;
  useLaravelReviews: boolean;
  
  // Write operations
  useLaravelBookings: boolean;
  
  // Provider features
  useLaravelProviderDashboard: boolean;
  
  // Admin features
  useLaravelAdmin: boolean;
  
  // Advanced features
  useLaravelSearch: boolean;
  useLaravelSavedItems: boolean;
}

/**
 * Feature flags object (for convenience).
 * Use getFeatureFlags() to get current values from environment.
 */
export const FEATURE_FLAGS = {
  useLaravelAuth: false,
  useLaravelListings: true, // PR #9: Final cutover - Laravel is now default
  useLaravelProviders: false,
  useLaravelReviews: false,
  useLaravelBookings: false,
  useLaravelProviderDashboard: false,
  useLaravelAdmin: false,
  useLaravelSearch: false,
  useLaravelSavedItems: false,
} as const satisfies FeatureFlags;

/**
 * Get current feature flags from environment variables.
 * 
 * Defaults to false (use Supabase) for safe gradual migration.
 */
export const getFeatureFlags = (): FeatureFlags => {
  return {
    useLaravelAuth: import.meta.env.VITE_USE_LARAVEL_AUTH === 'true',
    useLaravelListings: import.meta.env.VITE_USE_LARAVEL_LISTINGS === 'true',
    useLaravelProviders: import.meta.env.VITE_USE_LARAVEL_PROVIDERS === 'true',
    useLaravelReviews: import.meta.env.VITE_USE_LARAVEL_REVIEWS === 'true',
    useLaravelBookings: import.meta.env.VITE_USE_LARAVEL_BOOKINGS === 'true',
    useLaravelProviderDashboard: import.meta.env.VITE_USE_LARAVEL_PROVIDER_DASHBOARD === 'true',
    useLaravelAdmin: import.meta.env.VITE_USE_LARAVEL_ADMIN === 'true',
    useLaravelSearch: import.meta.env.VITE_USE_LARAVEL_SEARCH === 'true',
    useLaravelSavedItems: import.meta.env.VITE_USE_LARAVEL_SAVED_ITEMS === 'true',
  };
};

/**
 * Check if a specific feature flag is enabled.
 */
export const isFeatureEnabled = (flag: keyof FeatureFlags): boolean => {
  const flags = getFeatureFlags();
  return flags[flag] === true;
};

/**
 * Get API base URL for Laravel backend.
 */
export const getLaravelApiUrl = (): string => {
  return import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';
};

