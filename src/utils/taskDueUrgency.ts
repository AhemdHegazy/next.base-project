import type { TaskStatus } from '@/types/task';
import { toLocalDateString } from '@/utils/localDate';

export type TaskDueUrgency = 'none' | 'today' | 'overdue';

type DueUrgencyStatus = Pick<TaskStatus, 'is_terminal'> & {
  shows_overdue_badge?: boolean;
};

type DueUrgencyInput = {
  due_date: string | null;
  status?: DueUrgencyStatus | null;
};

/**
 * Overdue / Today badges follow the status's `shows_overdue_badge` flag
 * (Task Statuses → "View overdue badge when overdue"). Missing the field
 * (older payloads) falls back to hiding the badge on terminal statuses.
 */
function statusShowsOverdueBadge(status?: DueUrgencyStatus | null): boolean {
  if (!status) return true;
  if (typeof status.shows_overdue_badge === 'boolean') {
    return status.shows_overdue_badge;
  }
  return !status.is_terminal;
}

export function getTaskDueUrgency(
  task: DueUrgencyInput,
  today: string = toLocalDateString(new Date()),
): TaskDueUrgency {
  if (!task.due_date || !statusShowsOverdueBadge(task.status)) {
    return 'none';
  }

  const due = task.due_date.slice(0, 10);
  if (due > today) return 'none';
  if (due === today) return 'today';
  return 'overdue';
}

export function isTaskDueUrgent(task: DueUrgencyInput, today?: string): boolean {
  return getTaskDueUrgency(task, today) !== 'none';
}

export function partitionTasksByDueUrgency<T extends DueUrgencyInput>(
  tasks: T[],
  today?: string,
): { overdue: T[]; today: T[] } {
  const overdue: T[] = [];
  const todayDue: T[] = [];

  for (const task of tasks) {
    const urgency = getTaskDueUrgency(task, today);
    if (urgency === 'overdue') overdue.push(task);
    else if (urgency === 'today') todayDue.push(task);
  }

  return { overdue, today: todayDue };
}
