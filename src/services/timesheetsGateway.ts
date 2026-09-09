/**
 * Timesheets Gateway
 *
 * Wraps the `/timesheets` endpoints with typed methods. Components and
 * hooks should call these — never axios or `laravelGet` directly.
 */

import {
  laravelDelete,
  laravelDownload,
  laravelGet,
  laravelGetPaginated,
  laravelPost,
} from '@/integrations/laravel/client';
import { triggerBlobDownload } from '@/utils/downloadFile';
import type { Project } from '@/types/project';
import type {
  BulkSaveRow,
  MonthlySalaryRow,
  MonthlySummaryRow,
  Timesheet,
  TimesheetListKpis,
  TimesheetListParams,
  TimesheetListResponse,
  TimesheetSalary,
} from '@/types/timesheet';

/**
 * GET /api/v1/timesheets — paginated list, role-scoped server-side.
 *
 * Uses `laravelGetPaginated` so the top-level `meta` from the backend
 * envelope (page / per_page / total / last_page) survives; `laravelGet`
 * would silently drop it.
 */
export async function getTimesheets(
  params: TimesheetListParams = {},
): Promise<TimesheetListResponse> {
  const result = await laravelGetPaginated<Timesheet, { kpis?: TimesheetListKpis }>(
    '/timesheets',
    params as Record<string, string | number | boolean | undefined | null>,
  );

  const kpis = result.meta.kpis;
  if (!kpis) {
    return result;
  }

  return {
    ...result,
    meta: {
      ...result.meta,
      kpis: {
        working_hours: Number(kpis.working_hours) || 0,
        overtime_hours: Number(kpis.overtime_hours) || 0,
        total_hours: Number(kpis.total_hours) || 0,
        submitted: Number(kpis.submitted) || 0,
        approved: Number(kpis.approved) || 0,
        rejected: Number(kpis.rejected) || 0,
        review_total: Number(kpis.review_total) || 0,
        draft_hours: Number(kpis.draft_hours) || 0,
        submitted_hours: Number(kpis.submitted_hours) || 0,
        approved_hours: Number(kpis.approved_hours) || 0,
        rejected_hours: Number(kpis.rejected_hours) || 0,
      },
    },
  };
}

/** GET /api/v1/timesheets/{id} — full timesheet with entries + project info. */
export async function getTimesheet(id: string): Promise<Timesheet> {
  return await laravelGet<Timesheet>(`/timesheets/${id}`);
}

/**
 * POST /api/v1/timesheets — idempotent. Returns the existing
 * timesheet for the (employee, week) pair if one exists, otherwise
 * creates a fresh draft.
 */
export async function createOrGetTimesheet(payload: {
  week_start_date: string;
  employee_id?: string;
}): Promise<Timesheet> {
  return await laravelPost<Timesheet>('/timesheets', payload);
}

/** DELETE /api/v1/timesheets/{id} — only allowed for `draft` timesheets. */
export async function deleteTimesheet(id: string): Promise<void> {
  await laravelDelete(`/timesheets/${id}`);
}

/**
 * POST /api/v1/timesheets/{id}/entries/bulk — wipe-and-replace.
 * The grid sends every row on every save; the server runs the
 * transaction and recomputes parent totals.
 */
export async function bulkSaveEntries(
  timesheetId: string,
  rows: BulkSaveRow[],
): Promise<Timesheet> {
  return await laravelPost<Timesheet>(`/timesheets/${timesheetId}/entries/bulk`, { rows });
}

/**
 * POST /api/v1/timesheets/{id}/submit
 *
 * `throughDate` is the cut-off: days up to and including it lock, days after
 * it stay editable. Omit for the whole week.
 */
export async function submitTimesheet(
  id: string,
  throughDate?: string | null,
): Promise<Timesheet> {
  return await laravelPost<Timesheet>(`/timesheets/${id}/submit`, {
    through_date: throughDate ?? null,
  });
}

/**
 * POST /api/v1/timesheets/{id}/reopen — reviewer walks the lock back.
 *
 * The escape hatch for a mis-picked cut-off. Everything from `fromDate`
 * onward becomes editable again; nothing is deleted.
 */
export async function reopenTimesheet(
  id: string,
  fromDate: string,
  reason: string,
): Promise<Timesheet> {
  return await laravelPost<Timesheet>(`/timesheets/${id}/reopen`, {
    from_date: fromDate,
    reason,
  });
}

export async function approveTimesheet(id: string): Promise<Timesheet> {
  return await laravelPost<Timesheet>(`/timesheets/${id}/approve`);
}

export async function rejectTimesheet(id: string, reason: string): Promise<Timesheet> {
  return await laravelPost<Timesheet>(`/timesheets/${id}/reject`, { reason });
}

/** GET /api/v1/timesheets/my-projects — projects the engineer is assigned to. */
export async function getMyAssignedProjects(): Promise<Project[]> {
  return await laravelGet<Project[]>('/timesheets/my-projects');
}

/** GET /api/v1/timesheets/summary/{year}/{month} — admin/manager only. */
export async function getMonthlySummary(
  year: number,
  month: number,
): Promise<MonthlySummaryRow[]> {
  const raw = await laravelGet<MonthlySummaryRow[]>(`/timesheets/summary/${year}/${month}`);
  // Laravel serializes MySQL DECIMAL columns as JSON strings. The frontend
  // type says `number` (and the render path calls `.toFixed(1)`), so coerce
  // at the boundary — one cast here beats scattering `Number(...)` guards
  // across every consumer and a `string + string` concat producing a
  // surprise `.toFixed is not a function` crash downstream.
  return raw.map(row => ({
    ...row,
    total_hours: Number(row.total_hours) || 0,
    total_overtime: Number(row.total_overtime) || 0,
  }));
}

/**
 * GET /api/v1/timesheets/{id}/salary — weekly salary preview. Visible
 * to whoever can view the timesheet itself (engineer for own, admin
 * / manager for others within their scope).
 */
export async function getTimesheetSalary(id: string): Promise<TimesheetSalary> {
  const raw = await laravelGet<TimesheetSalary>(`/timesheets/${id}/salary`);
  // DECIMAL columns can come back as strings — coerce at the boundary.
  return {
    ...raw,
    regular_hours: Number(raw.regular_hours) || 0,
    overtime_hours: Number(raw.overtime_hours) || 0,
    overtime_multiplier: Number(raw.overtime_multiplier) || 0,
    hourly_rate_piasters: Number(raw.hourly_rate_piasters) || 0,
    regular_pay_piasters: Number(raw.regular_pay_piasters) || 0,
    overtime_pay_piasters: Number(raw.overtime_pay_piasters) || 0,
    total_pay_piasters: Number(raw.total_pay_piasters) || 0,
  };
}

/**
 * GET /api/v1/timesheets/summary/{year}/{month}/salaries — per-employee
 * payroll preview from approved timesheets. Admins / managers only.
 */
export async function getMonthlySalaries(
  year: number,
  month: number,
): Promise<MonthlySalaryRow[]> {
  const raw = await laravelGet<MonthlySalaryRow[]>(
    `/timesheets/summary/${year}/${month}/salaries`,
  );
  return raw.map(row => ({
    ...row,
    regular_hours: Number(row.regular_hours) || 0,
    overtime_hours: Number(row.overtime_hours) || 0,
    overtime_multiplier: Number(row.overtime_multiplier) || 0,
    hourly_rate_piasters: Number(row.hourly_rate_piasters) || 0,
    regular_pay_piasters: Number(row.regular_pay_piasters) || 0,
    overtime_pay_piasters: Number(row.overtime_pay_piasters) || 0,
    total_pay_piasters: Number(row.total_pay_piasters) || 0,
  }));
}

/**
 * Download the monthly summary as Excel. Streams via the standard
 * laravel client (JWT injected automatically) and triggers a browser
 * save with the filename returned by the backend Content-Disposition.
 *
 * Gated server-side by both `time_tracking` and `reports` flags.
 */
export async function downloadMonthlySummaryExcel(year: number, month: number): Promise<void> {
  const { blob, filename } = await laravelDownload(`/timesheets/export/excel/${year}/${month}`);
  triggerBlobDownload(blob, filename);
}

/** Download the same monthly summary as a printable A4 landscape PDF. */
export async function downloadMonthlySummaryPdf(year: number, month: number): Promise<void> {
  const { blob, filename } = await laravelDownload(`/timesheets/export/pdf/${year}/${month}`);
  triggerBlobDownload(blob, filename);
}
