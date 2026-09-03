/**
 * Feature flag keys for the Rigid ERP.
 *
 * Keep this union in sync with `FeatureFlagSeeder.php` on the backend.
 * Adding a new module is a two-line change here + a row in the seeder.
 */
export type FeatureKey =
  | 'employees'
  | 'time_tracking'
  | 'attendance'
  | 'leave'
  | 'payroll'
  | 'projects'
  | 'reports'
  | 'accounting'
  | 'invoicing'
  | 'tasks';

/**
 * Lightweight payload returned by the public bootstrap endpoint
 * `GET /api/v1/feature-flags`. Every authenticated user can read this
 * — it tells the React app which sidebar items + routes to render.
 */
export interface FeatureFlagSummary {
  key: FeatureKey;
  is_enabled: boolean;
}

/**
 * Full payload returned by the admin endpoint
 * `GET /api/v1/admin/feature-flags`.
 */
export interface FeatureFlag {
  id: string;
  key: FeatureKey;
  name: string;
  description: string | null;
  is_enabled: boolean;
  is_core: boolean;
  category: string;
  updated_by: string | null;
  updated_at: string | null;
}
