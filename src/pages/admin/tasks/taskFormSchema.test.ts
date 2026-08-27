import { describe, expect, it } from 'vitest';
import type { TaskStatus } from '@/types/task';
import { formValuesToPayload, taskFormSchema, type TaskFormValues } from './taskFormSchema';

const defaultStatus: TaskStatus = {
  id: 'status-todo',
  name: 'To Do',
  color: '#6b7280',
  order: 1,
  is_default: true,
  is_terminal: false,
  shows_overdue_badge: true,
  requires_responsible: true,
  requires_accountable: false,
  requires_consulted: false,
  requires_informed: false,
  requires_due_date: false,
};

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
    const result = taskFormSchema(defaultStatus, { requireClient: true }).safeParse(baseValues);

    expect(result.success).toBe(true);
  });

  it('requires a client and project before save for admin/manager flows', () => {
    const result = taskFormSchema(defaultStatus, { requireClient: true }).safeParse({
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

  it('does not require client when the engineer picks a project only', () => {
    const result = taskFormSchema(defaultStatus, { requireClient: false }).safeParse({
      ...baseValues,
      client_id: '',
    });

    expect(result.success).toBe(true);
  });

  it('requires at least one responsible assignment when the status says so', () => {
    const result = taskFormSchema(defaultStatus).safeParse({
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
      expect(result.error.issues[0]?.message).toBe(
        'At least one Responsible employee is required for this status.',
      );
    }
  });

  it('requires due date and extra RACI roles when the status says so', () => {
    const strict: TaskStatus = {
      ...defaultStatus,
      requires_accountable: true,
      requires_due_date: true,
    };

    const result = taskFormSchema(strict).safeParse(baseValues);

    expect(result.success).toBe(false);
    if (!result.success) {
      const messages = result.error.issues.map(issue => issue.message);
      expect(messages).toContain('At least one Accountable employee is required for this status.');
      expect(messages).toContain('A due date is required for this status.');
    }
  });

  it('allows an empty RACI list when the status requires nobody', () => {
    const open: TaskStatus = { ...defaultStatus, requires_responsible: false };
    const result = taskFormSchema(open).safeParse({ ...baseValues, assignments: [] });

    expect(result.success).toBe(true);
  });

  it('serializes client_id in the API payload', () => {
    expect(formValuesToPayload(baseValues)).toMatchObject({
      client_id: baseValues.client_id,
      project_id: baseValues.project_id,
      assignments: baseValues.assignments,
    });
  });
});
