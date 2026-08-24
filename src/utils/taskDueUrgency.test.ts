import { describe, expect, it } from 'vitest';
import { getTaskDueUrgency, isTaskDueUrgent, partitionTasksByDueUrgency } from './taskDueUrgency';

const activeStatus = {
  id: 's1',
  name: 'In Progress',
  color: '#000',
  order: 1,
  is_default: false,
  is_terminal: false,
  requires_responsible: false,
  requires_accountable: false,
  requires_consulted: false,
  requires_informed: false,
  requires_due_date: false,
};

const completedStatus = { ...activeStatus, id: 's2', name: 'Completed', is_terminal: true };

describe('getTaskDueUrgency', () => {
  it('returns none when there is no due date', () => {
    expect(getTaskDueUrgency({ due_date: null, status: activeStatus }, '2026-08-24')).toBe('none');
  });

  it('returns none when the status is terminal', () => {
    expect(
      getTaskDueUrgency({ due_date: '2026-08-01', status: completedStatus }, '2026-08-24'),
    ).toBe('none');
  });

  it('returns overdue when due date is before today', () => {
    expect(getTaskDueUrgency({ due_date: '2026-08-20', status: activeStatus }, '2026-08-24')).toBe(
      'overdue',
    );
  });

  it('returns today when due date is today', () => {
    expect(getTaskDueUrgency({ due_date: '2026-08-24', status: activeStatus }, '2026-08-24')).toBe(
      'today',
    );
  });

  it('returns none when due date is in the future', () => {
    expect(getTaskDueUrgency({ due_date: '2026-08-30', status: activeStatus }, '2026-08-24')).toBe(
      'none',
    );
  });
});

describe('isTaskDueUrgent', () => {
  it('is true for overdue and today tasks', () => {
    expect(isTaskDueUrgent({ due_date: '2026-08-20', status: activeStatus }, '2026-08-24')).toBe(
      true,
    );
    expect(isTaskDueUrgent({ due_date: '2026-08-24', status: activeStatus }, '2026-08-24')).toBe(true);
  });
});

describe('partitionTasksByDueUrgency', () => {
  it('splits past-due and due-today tasks', () => {
    const tasks = [
      { due_date: '2026-08-20', status: activeStatus },
      { due_date: '2026-08-24', status: activeStatus },
      { due_date: '2026-08-30', status: activeStatus },
    ];

    const { overdue, today } = partitionTasksByDueUrgency(tasks, '2026-08-24');
    expect(overdue).toHaveLength(1);
    expect(today).toHaveLength(1);
  });
});
