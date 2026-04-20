/**
 * Work Rules Gateway
 *
 * Wraps the admin `/work-rules` endpoints with typed methods. Read by
 * the settings page and the employee form's hourly-rate helper.
 *
 * The table is a singleton — no per-id routes. `GET` returns the
 * current row (creating it with defaults if missing, per the backend
 * service), `PUT` updates it.
 */

import { laravelGet, laravelPut } from '@/integrations/laravel/client';
import type { UpdateWorkRulesPayload, WorkRules } from '@/types/workRules';

/**
 * Admin-only. Fetch the current work rules row.
 *
 * GET /api/v1/admin/work-rules
 */
export async function getWorkRules(): Promise<WorkRules> {
  return await laravelGet<WorkRules>('/admin/work-rules');
}

/**
 * Admin-only. Patch the work rules. Any subset of fields is accepted.
 *
 * PUT /api/v1/admin/work-rules
 */
export async function updateWorkRules(payload: UpdateWorkRulesPayload): Promise<WorkRules> {
  return await laravelPut<WorkRules>('/admin/work-rules', payload);
}
