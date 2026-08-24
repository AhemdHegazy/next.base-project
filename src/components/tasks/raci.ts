import type { Task, TaskAssignment, TaskRaciRole } from '@/types/task';
import { RACI_ROLE_LABELS } from '@/types/task';
import { unmetTaskStatusRequirements } from '@/utils/taskStatusRequirements';

export function employeeDisplayName(
  employee?: { display_name?: string | null; name?: string | null; employee_code?: string | null } | null,
): string {
  const name = employee?.display_name ?? employee?.name;
  if (!name) return 'Unknown employee';
  return employee?.employee_code ? `${name} (${employee.employee_code})` : name;
}

export function compactPeople(names: string[], limit = 2): { shown: string[]; extra: number; label: string } {
  const unique = Array.from(new Set(names.filter(Boolean)));
  const shown = unique.slice(0, limit);
  const extra = Math.max(0, unique.length - limit);
  return {
    shown,
    extra,
    label: `${shown.join(', ')}${extra > 0 ? ` +${extra} more` : ''}`,
  };
}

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

/**
 * Distinct assignee display names for a task, capped to `limit` with a
 * "+N more" overflow count. Display-only (FEAT-004) — a person holding more
 * than one RACI role is listed once.
 */
export function assigneeNames(
  task: Pick<Task, 'assignments'>,
  limit = 2,
): { shown: string[]; extra: number } {
  const seen = new Map<string, string>();
  for (const a of task.assignments ?? []) {
    const id = a.employee?.id ?? a.employee_id;
    const name = a.employee ? employeeDisplayName(a.employee) : null;
    if (id && name && !seen.has(id)) seen.set(id, name);
  }
  const all = Array.from(seen.values());
  return { shown: all.slice(0, limit), extra: Math.max(0, all.length - limit) };
}

export function roleNames(task: Pick<Task, 'assignments'>, role: TaskRaciRole, limit = 2) {
  const names = (task.assignments ?? [])
    .filter(assignment => assignment.raci_role === role)
    .map(assignment => employeeDisplayName(assignment.employee));

  return compactPeople(names, limit);
}

export function responsibleNames(task: Pick<Task, 'assignments'>, limit = 2) {
  return roleNames(task, 'responsible', limit);
}

export function projectManagerNames(task: Pick<Task, 'project'>, limit = 2) {
  const managers = task.project?.managers?.length
    ? task.project.managers
    : task.project?.project_manager
      ? [task.project.project_manager]
      : [];

  return compactPeople(managers.map(manager => employeeDisplayName(manager)), limit);
}

export function hasIncompleteTaskData(
  task: Pick<Task, 'project' | 'assignments' | 'status' | 'due_date'>,
): boolean {
  if (!task.project || !task.project.client) return true;
  return unmetTaskStatusRequirements(task, task.status).length > 0;
}
