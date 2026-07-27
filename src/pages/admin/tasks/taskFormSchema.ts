import { z } from 'zod';
import type { TaskCreatePayload, TaskRaciRole } from '@/types/task';

const raciRoles = ['responsible', 'accountable', 'consulted', 'informed'] as const;

export const taskFormSchema = z.object({
  client_id: z.string().uuid('Client is required.'),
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
    .default([])
    .refine(values => values.some(assignment => assignment.raci_role === 'responsible'), {
      message: 'At least one Responsible employee is required.',
    }),
});

export type TaskFormValues = z.infer<typeof taskFormSchema>;

export function formValuesToPayload(values: TaskFormValues): TaskCreatePayload {
  return {
    client_id: values.client_id,
    project_id: values.project_id,
    title: values.title.trim(),
    description: values.description?.trim() || null,
    task_status_id: values.task_status_id || null,
    due_date: values.due_date || null,
    assignments: values.assignments as { employee_id: string; raci_role: TaskRaciRole }[],
  };
}
