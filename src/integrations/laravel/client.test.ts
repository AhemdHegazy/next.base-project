import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LaravelApiError, laravelDelete, laravelPost } from './client';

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

describe('laravelPost validation errors', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps field details from the API envelope on 422', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(
        JSON.stringify({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Validation failed.',
            details: { email: ['The email has already been taken.'] },
          },
        }),
        { status: 422, headers: { 'Content-Type': 'application/json' } },
      )),
    );

    const err = await laravelPost('/admin/users', { email: 'taken@example.com' }).then(
      () => null,
      (e: unknown) => e,
    );

    expect(err).toBeInstanceOf(LaravelApiError);
    const apiErr = err as LaravelApiError;
    expect(apiErr.status).toBe(422);
    expect(apiErr.code).toBe('VALIDATION_ERROR');
    expect(apiErr.details).toEqual({ email: ['The email has already been taken.'] });
  });
});
