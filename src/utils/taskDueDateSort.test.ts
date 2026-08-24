import { describe, expect, it } from 'vitest';
import { compareTasksByDueDate, sortTasksByDueDate } from './taskDueDateSort';

function task(overrides: { id: string; due_date: string | null; order?: number }) {
  return { order: 0, ...overrides };
}

describe('compareTasksByDueDate', () => {
  it('orders soonest due date first and leaves undated tasks last', () => {
    const late = task({ id: 'late', due_date: '2026-08-20' });
    const early = task({ id: 'early', due_date: '2026-08-01' });
    const none = task({ id: 'none', due_date: null });

    expect(sortTasksByDueDate([none, late, early]).map(t => t.id)).toEqual([
      'early',
      'late',
      'none',
    ]);
  });

  it('breaks a shared due date with kanban order, then id', () => {
    const second = task({ id: 'b', due_date: '2026-08-10', order: 2 });
    const first = task({ id: 'a', due_date: '2026-08-10', order: 1 });

    expect(compareTasksByDueDate(second, first)).toBeGreaterThan(0);
    expect(sortTasksByDueDate([second, first]).map(t => t.id)).toEqual(['a', 'b']);
  });
});
