/**
 * Work Rules Gateway
 *
 * Wraps the work-rules endpoints with typed methods. Read by the
 * timesheet grid, the settings page, and the employee form's
 * hourly-rate helper.
 *
 * The table is a singleton — no per-id routes. `GET` returns the
 * current row (creating it with defaults if missing, per the backend
 * service), `PUT` updates it.
 *
 * Reads are open to every authenticated user (the timesheet grid needs
 * weekend days + standard hours). Writes stay admin-only.
 */

import { laravelGet, laravelPut } from '@/integrations/laravel/client';
import type { UpdateWorkRulesPayload, WorkingMonth, WorkRules } from '@/types/workRules';

/**
 * Fetch the current work rules row. Available to every authenticated user.
 *
 * GET /api/v1/work-rules
 */
export async function getWorkRules(): Promise<WorkRules> {
  return await laravelGet<WorkRules>('/work-rules');
}

/**
 * Admin-only. Patch the work rules. Any subset of fields is accepted.
 *
 * PUT /api/v1/admin/work-rules
 */
export async function updateWorkRules(payload: UpdateWorkRulesPayload): Promise<WorkRules> {
  return await laravelPut<WorkRules>('/admin/work-rules', payload);
}

/**
 * Every calendar month of `year` as a payroll period.
 *
 * Always twelve rows, so it deliberately does not paginate.
 *
 * GET /api/v1/work-rules/months?year=YYYY
 */
export async function getWorkingMonths(year: number): Promise<WorkingMonth[]> {
  return await laravelGet<WorkingMonth[]>('/work-rules/months', { year });
}
