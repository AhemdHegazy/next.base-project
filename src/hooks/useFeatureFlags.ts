/**
 * Feature flag hooks.
 *
 * `useFeatureFlags()` does the actual network fetch (once per session,
 * cached for 5 minutes). Every other consumer should use `useFeature(key)`
 * which derives a single boolean from the cached map.
 *
 * Both fail-closed: an unknown key (typo, not yet seeded) returns
 * `false` so the UI hides rather than silently shows.
 */

import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import {
  getAdminFeatureFlags,
  getFeatureFlags,
  toggleFeatureFlag,
} from '@/services/featureFlagsGateway';
import type { FeatureKey } from '@/types/featureFlags';

const FLAGS_QUERY_KEY = ['feature-flags'] as const;
const ADMIN_FLAGS_QUERY_KEY = ['admin', 'feature-flags'] as const;

/**
 * Bootstrap query — fetches the on/off map for the current user.
 * Disabled until the user is authenticated (the endpoint is behind
 * `auth:api`). Components don't need to call this directly; they
 * should consume `useFeature(key)` instead.
 */
export function useFeatureFlags() {
  const { user } = useAuth();

  return useQuery({
    queryKey: FLAGS_QUERY_KEY,
    queryFn: getFeatureFlags,
    enabled: !!user,
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 30 * 60 * 1000,
  });
}

/**
 * Returns `true` if the named flag is enabled. Returns `false` while
 * the bootstrap query is loading or for unknown keys — never throws.
 *
 * ```tsx
 * const employeesEnabled = useFeature('employees');
 * if (!employeesEnabled) return null;
 * ```
 */
export function useFeature(key: FeatureKey): boolean {
  const { data } = useFeatureFlags();
  if (!data) {
    return false;
  }
  return data.find(flag => flag.key === key)?.is_enabled ?? false;
}

/**
 * Admin-only: fetch the full feature flag list with metadata for the
 * Modules settings page.
 */
export function useAdminFeatureFlags() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ADMIN_FLAGS_QUERY_KEY,
    queryFn: getAdminFeatureFlags,
    enabled: user?.role === 'admin',
    staleTime: 60 * 1000, // settings UI should reflect server quickly
  });
}

/**
 * Admin-only: toggle a flag and invalidate both the bootstrap and the
 * admin caches so the rest of the UI reacts within one navigation.
 */
export function useToggleFeatureFlag() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ key, isEnabled }: { key: string; isEnabled: boolean }) =>
      toggleFeatureFlag(key, isEnabled),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: FLAGS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ADMIN_FLAGS_QUERY_KEY });
    },
  });
}
