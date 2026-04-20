/**
 * Feature Flags Gateway
 *
 * Wraps the `/feature-flags` and `/admin/feature-flags` endpoints with
 * typed methods. Components and hooks should call these — never axios
 * or `laravelGet` directly.
 */

import { laravelGet, laravelPut } from '@/integrations/laravel/client';
import type { FeatureFlag, FeatureFlagSummary } from '@/types/featureFlags';

/**
 * Fetch the lightweight on/off map. Used by the bootstrap query that
 * every authenticated page reads from.
 *
 * GET /api/v1/feature-flags
 */
export async function getFeatureFlags(): Promise<FeatureFlagSummary[]> {
  return await laravelGet<FeatureFlagSummary[]>('/feature-flags');
}

/**
 * Admin-only: full feature flag list with descriptions, core status,
 * and audit metadata. Used by the Modules settings page.
 *
 * GET /api/v1/admin/feature-flags
 */
export async function getAdminFeatureFlags(): Promise<FeatureFlag[]> {
  return await laravelGet<FeatureFlag[]>('/admin/feature-flags');
}

/**
 * Admin-only: toggle a flag on or off. Returns the updated flag.
 * Throws `LaravelApiError` with code `CORE_FLAG_LOCKED` (status 422)
 * if the caller tries to disable a core flag.
 *
 * PUT /api/v1/admin/feature-flags/{key}
 */
export async function toggleFeatureFlag(
  key: string,
  isEnabled: boolean,
): Promise<Pick<FeatureFlag, 'id' | 'key' | 'name' | 'is_enabled' | 'is_core'>> {
  return await laravelPut(`/admin/feature-flags/${key}`, {
    is_enabled: isEnabled,
  });
}
