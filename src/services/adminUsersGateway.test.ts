import { beforeEach, describe, expect, it, vi } from 'vitest';
import { laravelPost } from '@/integrations/laravel/client';
import { resetUserPassword } from './adminUsersGateway';

vi.mock('@/integrations/laravel/client', () => ({
  laravelPost: vi.fn(),
}));

describe('adminUsersGateway.resetUserPassword', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls the admin reset-password endpoint without public reset fields', async () => {
    const response = {
      user: {
        id: '8241732b-80a6-4c6c-9efd-49f2461a0ace',
        name: 'Engineer User',
        email: 'engineer@example.com',
        role: 'user',
        created_at: '2026-07-24T00:00:00.000000Z',
        updated_at: '2026-07-24T00:00:00.000000Z',
      },
      temporary_password: 'Astrong1!temp',
    };

    vi.mocked(laravelPost).mockResolvedValue(response);

    await expect(resetUserPassword(response.user.id)).resolves.toEqual(response);

    expect(laravelPost).toHaveBeenCalledWith(
      '/admin/users/8241732b-80a6-4c6c-9efd-49f2461a0ace/reset-password'
    );
    expect(laravelPost).not.toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        email: expect.anything(),
        otp: expect.anything(),
        password: expect.anything(),
        password_confirmation: expect.anything(),
      })
    );
  });
});
