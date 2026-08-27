import { describe, expect, it } from 'vitest';
import type { TaskStatus } from '@/types/task';
import {
  requiredRaciRoles,
  resolveTaskStatus,
  unmetTaskStatusRequirements,
} from './taskStatusRequirements';

function status(overrides: Partial<TaskStatus> = {}): TaskStatus {
  return {
    id: 'status-1',
    name: 'In Progress',
    color: '#2563eb',
    order: 2,
    is_default: false,
    is_terminal: false,
    shows_overdue_badge: true,
    requires_responsible: true,
    requires_accountable: false,
    requires_consulted: false,
    requires_informed: false,
    requires_due_date: false,
    ...overrides,
  };
}

describe('taskStatusRequirements', () => {
  it('resolves an explicit status, else the default', () => {
    const todo = status({ id: 'todo', name: 'To Do', is_default: true, requires_responsible: true });
    const doing = status({ id: 'doing', name: 'Doing' });

    expect(resolveTaskStatus([todo, doing], 'doing')?.id).toBe('doing');
    expect(resolveTaskStatus([todo, doing], '')?.id).toBe('todo');
    expect(resolveTaskStatus([todo, doing])?.id).toBe('todo');
  });

  it('lists only the RACI roles the status requires', () => {
    expect(requiredRaciRoles(status())).toEqual(['responsible']);
    expect(
      requiredRaciRoles(
        status({
          requires_responsible: false,
          requires_accountable: true,
          requires_informed: true,
        }),
      ),
    ).toEqual(['accountable', 'informed']);
  });

  it('reports missing RACI people and due date for the target status', () => {
    const strict = status({
      requires_responsible: true,
      requires_accountable: true,
      requires_due_date: true,
    });

    const messages = unmetTaskStatusRequirements(
      {
        due_date: null,
        assignments: [{ id: 'a1', employee_id: 'e1', raci_role: 'responsible' }],
      },
      strict,
    );

    expect(messages).toEqual([
      'At least one Accountable employee is required for this status.',
      'A due date is required for this status.',
    ]);
  });
});
