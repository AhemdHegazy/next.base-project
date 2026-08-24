import type { Task } from '@/types/task';

/** Default task-list sort: soonest due date first. */
export const DEFAULT_TASK_SORT = 'due_date' as const;
export const DEFAULT_TASK_SORT_DIRECTION = 'asc' as const;

type DueDateSortable = Pick<Task, 'due_date'> & {
  order?: number;
  id?: string;
};

/**
 * Soonest due date first; tasks with no due date sink to the bottom.
 * `order` then `id` break ties so a kanban drag (which rewrites `order`)
 * still sticks when two cards share a date.
 */
export function compareTasksByDueDate(a: DueDateSortable, b: DueDateSortable): number {
  if (a.due_date !== b.due_date) {
    if (a.due_date === null) return 1;
    if (b.due_date === null) return -1;
    return a.due_date < b.due_date ? -1 : 1;
  }

  const orderDiff = (a.order ?? 0) - (b.order ?? 0);
  if (orderDiff !== 0) return orderDiff;

  return (a.id ?? '').localeCompare(b.id ?? '');
}

export function sortTasksByDueDate<T extends DueDateSortable>(tasks: T[]): T[] {
  return [...tasks].sort(compareTasksByDueDate);
}
