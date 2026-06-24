/**
 * Shared utilities for timesheet entry manipulation.
 *
 * Used by both the QuickAddHoursDialog (to merge a new entry into
 * an existing set) and potentially by the grid for payload building.
 */

import type { BulkSaveRow, TimesheetEntry, NonBillableCategory } from '@/types/timesheet';

/**
 * Convert backend TimesheetEntry[] to BulkSaveRow[] for re-submission
 * via the wipe-and-replace bulk save endpoint.
 */
export function entriesToBulkRows(entries: TimesheetEntry[]): BulkSaveRow[] {
  return entries
    .filter(e => e.hours > 0 || e.overtime_hours > 0 || e.notes)
    .map(e => ({
      project_id: e.project_id ?? undefined,
      non_billable_category: e.non_billable_category ?? undefined,
      work_date: e.work_date,
      hours: e.hours,
      overtime_hours: e.overtime_hours,
      notes: e.notes ?? undefined,
    }));
}

/**
 * Merge a new entry into an existing BulkSaveRow[].
 *
 * If an entry already exists for the same (project/category + date),
 * the hours are summed and the notes are replaced with the new note
 * (if provided). Otherwise a new row is appended.
 */
export function mergeNewEntry(
  existing: BulkSaveRow[],
  newRow: {
    project_id?: string | null;
    non_billable_category?: NonBillableCategory | null;
    work_date: string;
    hours: number;
    notes?: string | null;
  },
): BulkSaveRow[] {
  const rows = [...existing];

  const matchIndex = rows.findIndex(r => {
    const sameDate = r.work_date === newRow.work_date;
    if (newRow.project_id) {
      return sameDate && r.project_id === newRow.project_id;
    }
    if (newRow.non_billable_category) {
      return sameDate && r.non_billable_category === newRow.non_billable_category;
    }
    return false;
  });

  if (matchIndex >= 0) {
    // Merge: add hours, replace notes if new note provided.
    const merged = { ...rows[matchIndex] };
    merged.hours = (merged.hours || 0) + newRow.hours;
    if (newRow.notes) {
      merged.notes = newRow.notes;
    }
    rows[matchIndex] = merged;
  } else {
    rows.push({
      project_id: newRow.project_id ?? undefined,
      non_billable_category: newRow.non_billable_category ?? undefined,
      work_date: newRow.work_date,
      hours: newRow.hours,
      notes: newRow.notes ?? undefined,
    });
  }

  return rows;
}
