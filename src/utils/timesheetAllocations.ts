/**
 * Cell ↔ task-allocation math for the timesheet grid.
 *
 * Once a day-cell carries task allocations its total IS the sum of them
 * — the backend rejects a save where `sum(task_allocations) !== hours`.
 * These helpers are the single place that keeps the grid input and the
 * per-task hours in step, so picking a task never silently rewrites the
 * hours the engineer already typed.
 */

/** Round to the grid's 0.01h precision — kills float noise (0.1 + 0.2). */
const round2 = (n: number): number => Math.round(n * 100) / 100;

/** Read a grid cell's raw string value as hours. Empty / garbage → 0. */
export function parseCellHours(value: string | number | null | undefined): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const parsed = parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Hours already claimed by a cell's task allocations. */
export function allocationSum(allocations: readonly { hours: number }[]): number {
  return round2(allocations.reduce((sum, a) => sum + (Number(a.hours) || 0), 0));
}

/**
 * Hours to seed a newly-picked task with: the part of the cell's total
 * no other task has claimed yet. Picking the first task on a cell that
 * already reads 8h hands those 8h straight to that task, instead of
 * adding a 0h split that drags the whole cell down to zero.
 */
export function unallocatedHours(
  cellValue: string | number | null | undefined,
  allocations: readonly { hours: number }[],
): number {
  return Math.max(0, round2(parseCellHours(cellValue) - allocationSum(allocations)));
}

/**
 * The cell value to display after its allocations changed. Allocations
 * own the total while any exist; removing the last one leaves whatever
 * the cell already read so the hours survive the round trip.
 */
export function cellValueFromAllocations(
  prevValue: string,
  allocations: readonly { hours: number }[],
): string {
  if (allocations.length === 0) return prevValue;
  const sum = allocationSum(allocations);
  return sum > 0 ? String(sum) : '';
}
