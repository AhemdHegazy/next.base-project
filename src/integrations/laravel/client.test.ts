import { beforeEach, describe, expect, it, vi } from 'vitest';

import { laravelDelete } from './client';

vi.mock('@/services/authService', () => ({
  getAccessToken: vi.fn(() => 'token'),
}));

describe('laravelDelete', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('treats 204 No Content as success without parsing JSON', async () => {
    const json = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 204,
        headers: new Headers(),
        json,
        text: vi.fn(),
      })),
    );

    await expect(laravelDelete('/tasks/task-1')).resolves.toBeUndefined();
    expect(json).not.toHaveBeenCalled();
  });

  it('still unwraps JSON delete responses when an endpoint returns a body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(
        JSON.stringify({ success: true, data: { id: 'task-1' } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )),
    );

    await expect(laravelDelete<{ id: string }>('/tasks/task-1')).resolves.toEqual({ id: 'task-1' });
  });
});
