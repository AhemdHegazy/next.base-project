import { describe, expect, it } from 'vitest';
import { formValuesToPayload, taskFormSchema, type TaskFormValues } from './taskFormSchema';

const baseValues: TaskFormValues = {
  client_id: '11111111-1111-4111-8111-111111111111',
  project_id: '22222222-2222-4222-8222-222222222222',
  title: 'Review drawings',
  description: '',
  task_status_id: '',
  due_date: '',
  assignments: [
    {
      employee_id: '33333333-3333-4333-8333-333333333333',
      raci_role: 'responsible',
    },
  ],
};

describe('taskFormSchema', () => {
  it('accepts a client, project, and responsible assignment', () => {
    const result = taskFormSchema.safeParse(baseValues);

    expect(result.success).toBe(true);
  });

  it('requires a client and project before save', () => {
    const result = taskFormSchema.safeParse({
      ...baseValues,
      client_id: '',
      project_id: '',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map(issue => issue.path[0]);
      expect(paths).toContain('client_id');
      expect(paths).toContain('project_id');
    }
  });

  it('requires at least one responsible assignment', () => {
    const result = taskFormSchema.safeParse({
      ...baseValues,
      assignments: [
        {
          employee_id: '33333333-3333-4333-8333-333333333333',
          raci_role: 'consulted',
        },
      ],
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe('At least one Responsible employee is required.');
    }
  });

  it('serializes client_id in the API payload', () => {
    expect(formValuesToPayload(baseValues)).toMatchObject({
      client_id: baseValues.client_id,
      project_id: baseValues.project_id,
      assignments: baseValues.assignments,
    });
  });
});
