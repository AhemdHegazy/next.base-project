/**
 * Build-time "coming soon" module switches.
 *
 * These are deploy-time kill switches driven by Vite env vars — distinct
 * from the backend feature flags (DB-driven, toggled at
 * `/admin/settings/modules`). When a module is forced "coming soon" here:
 *   - its sidebar entry renders greyed-out with a "Soon" badge, and
 *   - `FeatureRoute` redirects its pages to the coming-soon screen,
 * regardless of the backend flag.
 *
 * Vite only exposes vars prefixed with `VITE_`. The value defaults to
 * ENABLED when the var is unset/empty — only the literal string `"false"`
 * turns a module off (e.g. `VITE_LEAVE_ENABLED=false`).
 */
import type { FeatureKey } from '@/types/featureFlags';

/** Leave module is available unless `VITE_LEAVE_ENABLED=false`. */
export const LEAVE_ENABLED = import.meta.env.VITE_LEAVE_ENABLED !== 'false';

/**
 * Modules forced into "coming soon" at build time, keyed by their backend
 * feature-flag key. Extend this as other modules gain env kill switches.
 */
const COMING_SOON_MODULES: Partial<Record<FeatureKey, boolean>> = {
  leave: !LEAVE_ENABLED,
};

/** True when `flag`'s module is switched off at build time via env. */
export function isModuleComingSoon(flag: FeatureKey): boolean {
  return COMING_SOON_MODULES[flag] === true;
}
