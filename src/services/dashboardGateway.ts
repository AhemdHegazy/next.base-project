/**
 * Dashboard Gateway
 *
 * Role-scoped dashboard data that isn't part of the admin-only analytics
 * overview. Components/hooks call these — never the HTTP client directly.
 */

import { laravelGet } from '@/integrations/laravel/client';
import type { ProjectOverEstimate } from '@/types/project';

/**
 * GET /api/v1/dashboard/projects-over-estimate
 *
 * "Projects Exceed Estimated Hours" for the manager dashboard (and
 * usable by admins). Role-scoped server-side: admins see every project,
 * managers see only the projects they lead. Gated by feature:projects +
 * feature:time_tracking.
 *
 * Hours come back as JSON numbers, but coerce at the boundary — Laravel
 * can serialise DECIMAL-derived values as strings, and the render path
 * calls `.toFixed()`.
 */
export async function getProjectsOverEstimate(): Promise<ProjectOverEstimate[]> {
  const raw = await laravelGet<ProjectOverEstimate[]>('/dashboard/projects-over-estimate');
  return raw.map(row => ({
    ...row,
    estimated_hours: Number(row.estimated_hours) || 0,
    actual_hours: Number(row.actual_hours) || 0,
    over_by: Number(row.over_by) || 0,
  }));
}
