import { z } from 'zod';
import type { TaskCreatePayload, TaskRaciRole } from '@/types/task';

const raciRoles = ['responsible', 'accountable', 'consulted', 'informed'] as const;

export const taskFormSchema = z.object({
  project_id: z.string().uuid('Select a project.'),
  title: z.string().trim().min(1, 'Title is required.').max(500, 'Max 500 characters.'),
  description: z.string().trim().max(20000).optional().or(z.literal('')),
  task_status_id: z.string().uuid().optional().or(z.literal('')),
  admin_due_date: z.string().optional().or(z.literal('')),
  engineer_due_date: z.string().optional().or(z.literal('')),
  assignments: z
    .array(
      z.object({
        employee_id: z.string().uuid(),
        raci_role: z.enum(raciRoles),
      }),
    )
    .default([]),
});

export type TaskFormValues = z.infer<typeof taskFormSchema>;

export function formValuesToPayload(values: TaskFormValues): TaskCreatePayload {
  return {
    project_id: values.project_id,
    title: values.title.trim(),
    description: values.description?.trim() || null,
    task_status_id: values.task_status_id || null,
    admin_due_date: values.admin_due_date || null,
    engineer_due_date: values.engineer_due_date || null,
    assignments: values.assignments as { employee_id: string; raci_role: TaskRaciRole }[],
  };
}
