import { describe, expect, it } from 'vitest';
import type { Task, TaskStatus } from '@/types/task';
import { stageChipLabel, viewerStatus, viewerStatusId, waitingOnOthers } from './viewerStatus';

const todo = { id: 'status-todo', name: 'To Do' } as TaskStatus;
const done = { id: 'status-done', name: 'Done' } as TaskStatus;

function task(overrides: Partial<Task> = {}): Task {
  return {
    task_status_id: todo.id,
    status: todo,
    ...overrides,
  } as Task;
}

describe('viewerStatusId', () => {
  it('prefers the viewer status when the API supplied one', () => {
    expect(viewerStatusId(task({ viewer_status_id: done.id }))).toBe(done.id);
  });

  it('falls back to the real status so pre-chain cached payloads still render', () => {
    expect(viewerStatusId(task())).toBe(todo.id);
  });
});

describe('viewerStatus', () => {
  it('returns the viewer status object when present', () => {
    expect(viewerStatus(task({ viewer_status: done }))).toBe(done);
  });

  it('falls back to the real status object', () => {
    expect(viewerStatus(task())).toBe(todo);
  });

  it('does not treat an explicit null viewer status as a value to use', () => {
    // `viewer_status: null` means "the API had nothing to say", not
    // "this task has no status" — the real status must still win.
    expect(viewerStatus(task({ viewer_status: null }))).toBe(todo);
  });
});

describe('stageChipLabel', () => {
  it.each([
    ['active', 'Your turn'],
    ['completed', "You're done"],
    ['pending', 'Upcoming'],
  ] as const)('labels %s as %s', (state, expected) => {
    expect(stageChipLabel(task({ my_stage_state: state }))).toBe(expected);
  });

  it('is null for someone who holds no RACI role', () => {
    expect(stageChipLabel(task({ my_stage_state: null }))).toBeNull();
  });
});

describe('waitingOnOthers', () => {
  it('counts the co-holders still to sign off', () => {
    expect(
      waitingOnOthers(task({ my_stage_state: 'completed', stage_progress: { completed: 1, total: 3 } })),
    ).toBe(2);
  });

  it('is null once the whole stage has signed off', () => {
    expect(
      waitingOnOthers(task({ my_stage_state: 'completed', stage_progress: { completed: 2, total: 2 } })),
    ).toBeNull();
  });

  it('is null while it is still the viewer\'s own move', () => {
    // They haven't finished, so there is nobody they are "waiting on".
    expect(
      waitingOnOthers(task({ my_stage_state: 'active', stage_progress: { completed: 0, total: 2 } })),
    ).toBeNull();
  });

  it('is null on a task with no chain', () => {
    expect(waitingOnOthers(task({ stage_progress: null }))).toBeNull();
  });
});
