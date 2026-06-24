import type { Task, TaskAssignment, TaskRaciRole } from '@/types/task';
import { RACI_ROLE_LABELS } from '@/types/task';

/**
 * Shared "is this task mine?" detection for the RACI needs-action
 * highlight. A task counts as needing the current user's attention when
 * they hold *any* RACI role on it (Responsible / Accountable / Consulted
 * / Informed). The comparison is by the user's linked employee id, which
 * `/auth/me` supplies on `user.employee_id`.
 */
export function myAssignments(
  task: Pick<Task, 'assignments'>,
  employeeId?: string | null,
): TaskAssignment[] {
  if (!employeeId || !task.assignments) return [];
  return task.assignments.filter(
    (a) => a.employee?.id === employeeId || a.employee_id === employeeId,
  );
}

export function isAssignedToMe(
  task: Pick<Task, 'assignments'>,
  employeeId?: string | null,
): boolean {
  return myAssignments(task, employeeId).length > 0;
}

/**
 * Human label for the RACI role(s) the current user holds on a task,
 * e.g. "Responsible" or "Responsible, Consulted". Empty string when none.
 */
export function myRaciLabel(
  task: Pick<Task, 'assignments'>,
  employeeId?: string | null,
): string {
  const roles = new Set<TaskRaciRole>(
    myAssignments(task, employeeId).map((a) => a.raci_role),
  );
  return Array.from(roles)
    .map((r) => RACI_ROLE_LABELS[r])
    .join(', ');
}
