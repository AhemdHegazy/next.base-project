import {
  RACI_ROLE_LABELS,
  type Task,
  type TaskRaciRole,
  type TaskStatus,
} from '@/types/task';

export const RACI_ROLES: TaskRaciRole[] = [
  'responsible',
  'accountable',
  'consulted',
  'informed',
];

type RequirementFlags = Pick<
  TaskStatus,
  | 'requires_responsible'
  | 'requires_accountable'
  | 'requires_consulted'
  | 'requires_informed'
  | 'requires_due_date'
>;

export function resolveTaskStatus(
  statuses: TaskStatus[] | undefined,
  statusId?: string | null,
): TaskStatus | undefined {
  if (!statuses?.length) return undefined;
  if (statusId) return statuses.find(status => status.id === statusId);
  return statuses.find(status => status.is_default);
}

export function requiredRaciRoles(status?: RequirementFlags | null): TaskRaciRole[] {
  if (!status) return [];
  return RACI_ROLES.filter(role => Boolean(status[`requires_${role}`]));
}

export function statusRequiresDueDate(status?: RequirementFlags | null): boolean {
  return Boolean(status?.requires_due_date);
}

export function unmetTaskStatusRequirements(
  task: Pick<Task, 'assignments' | 'due_date'>,
  status?: RequirementFlags | null,
): string[] {
  const messages: string[] = [];
  const assigned = new Set((task.assignments ?? []).map(assignment => assignment.raci_role));

  for (const role of requiredRaciRoles(status)) {
    if (!assigned.has(role)) {
      messages.push(`At least one ${RACI_ROLE_LABELS[role]} employee is required for this status.`);
    }
  }

  if (statusRequiresDueDate(status) && !task.due_date) {
    messages.push('A due date is required for this status.');
  }

  return messages;
}
