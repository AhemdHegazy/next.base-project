import type { Task, TaskStatus } from '@/types/task';
import { toLocalDateString } from '@/utils/localDate';

export type TaskDueUrgency = 'none' | 'today' | 'overdue';

type DueUrgencyInput = {
  due_date: string | null;
  status?: TaskStatus | null;
};

/**
 * Whether a task should show as due-today or overdue in the UI / reminder
 * bell. Terminal (completed) statuses are never overdue — moving a task to
 * Completed removes it from overdue lists.
 */
export function getTaskDueUrgency(
  task: DueUrgencyInput,
  today: string = toLocalDateString(new Date()),
): TaskDueUrgency {
  if (!task.due_date || task.status?.is_terminal) {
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
