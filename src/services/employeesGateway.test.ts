import { beforeEach, describe, expect, it, vi } from 'vitest';
import { laravelGetPaginated } from '@/integrations/laravel/client';
import { getEmployeeOptions } from './employeesGateway';

vi.mock('@/integrations/laravel/client', () => ({
  laravelDelete: vi.fn(),
  laravelGet: vi.fn(),
  laravelGetPaginated: vi.fn(),
  laravelPost: vi.fn(),
  laravelPut: vi.fn(),
  laravelUpload: vi.fn(),
}));

describe('employeesGateway.getEmployeeOptions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(laravelGetPaginated).mockResolvedValue({
      data: [],
      meta: { page: 1, per_page: 200, total: 0, last_page: 1 },
    });
  });

  it('forwards a multi-role filter as a roles array', async () => {
    await getEmployeeOptions({ roles: ['user', 'manager'], status: 'active', per_page: 200 });

    expect(laravelGetPaginated).toHaveBeenCalledWith('/employees/options', {
      roles: ['user', 'manager'],
      status: 'active',
      per_page: 200,
    });
  });

  it('still forwards the single-role filter unchanged', async () => {
    await getEmployeeOptions({ role: 'manager', status: 'active', per_page: 200 });

    expect(laravelGetPaginated).toHaveBeenCalledWith('/employees/options', {
      role: 'manager',
      status: 'active',
      per_page: 200,
    });
  });
});
