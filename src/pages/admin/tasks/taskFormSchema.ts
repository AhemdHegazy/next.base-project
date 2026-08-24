import { z } from 'zod';
import { RACI_ROLE_LABELS, type TaskCreatePayload, type TaskRaciRole, type TaskStatus } from '@/types/task';
import {
  requiredRaciRoles,
  statusRequiresDueDate,
} from '@/utils/taskStatusRequirements';

const raciRoles = ['responsible', 'accountable', 'consulted', 'informed'] as const;

const taskFormShape = z.object({
  client_id: z.string().optional().or(z.literal('')),
  project_id: z.string().uuid('Select a project.'),
  title: z.string().trim().min(1, 'Title is required.').max(500, 'Max 500 characters.'),
  description: z.string().trim().max(20000).optional().or(z.literal('')),
  task_status_id: z.string().uuid().optional().or(z.literal('')),
  due_date: z.string().optional().or(z.literal('')),
  assignments: z
    .array(
      z.object({
        employee_id: z.string().uuid(),
        raci_role: z.enum(raciRoles),
      }),
    )
    .default([]),
});

export type TaskFormValues = z.infer<typeof taskFormShape>;

export function taskFormSchema(
  status?: TaskStatus | null,
  options: { requireClient?: boolean } = {},
) {
  const requireClient = options.requireClient ?? true;
  const requiredRoles = requiredRaciRoles(status);
  const needsDueDate = statusRequiresDueDate(status);

  return taskFormShape.superRefine((values, ctx) => {
    if (requireClient && !values.client_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['client_id'],
        message: 'Client is required.',
      });
    }

    for (const role of requiredRoles) {
      if (!values.assignments.some(assignment => assignment.raci_role === role)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['assignments'],
          message: `At least one ${RACI_ROLE_LABELS[role]} employee is required for this status.`,
        });
      }
    }

    if (needsDueDate && !values.due_date) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['due_date'],
        message: 'A due date is required for this status.',
      });
    }
  });
}

export function formValuesToPayload(
  values: TaskFormValues,
  clientIdOverride?: string,
): TaskCreatePayload {
  return {
    client_id: clientIdOverride ?? values.client_id ?? '',
    project_id: values.project_id,
    title: values.title.trim(),
    description: values.description?.trim() || null,
    task_status_id: values.task_status_id || null,
    due_date: values.due_date || null,
    assignments: values.assignments as { employee_id: string; raci_role: TaskRaciRole }[],
  };
}
