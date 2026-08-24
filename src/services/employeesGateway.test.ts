import { beforeEach, describe, expect, it, vi } from 'vitest';
import { laravelGetPaginated } from '@/integrations/laravel/client';
import { getAllEmployeeOptions, getAllEmployees, getEmployeeOptions } from './employeesGateway';
import type { Employee, EmployeeOption } from '@/types/employee';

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

function employeeStub(id: string, name: string): Employee {
  return { id, display_name: name, full_name_en: name } as Employee;
}

function optionStub(id: string, name: string): EmployeeOption {
  return {
    id,
    employee_code: `RGD-${id}`,
    display_name: name,
    full_name_en: name,
    full_name_ar: name,
    status: 'active',
    role: 'user',
  };
}

describe('employeesGateway.getAllEmployees', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns the first page when the roster fits in one request', async () => {
    vi.mocked(laravelGetPaginated).mockResolvedValue({
      data: [employeeStub('e1', 'Ahmed')],
      meta: { page: 1, per_page: 100, total: 1, last_page: 1 },
    });

    const rows = await getAllEmployees({ sort: 'full_name_en', direction: 'asc' });

    expect(rows.map(e => e.id)).toEqual(['e1']);
    expect(laravelGetPaginated).toHaveBeenCalledTimes(1);
    expect(laravelGetPaginated).toHaveBeenCalledWith('/employees', {
      sort: 'full_name_en',
      direction: 'asc',
      page: 1,
      per_page: 100,
    });
  });

  it('pages through every page so staff past the first 100 are not dropped', async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => employeeStub(`p1-${i}`, `Emp ${i}`));
    const page2 = [employeeStub('manager-1', 'Ziad Manager')];

    vi.mocked(laravelGetPaginated)
      .mockResolvedValueOnce({
        data: page1,
        meta: { page: 1, per_page: 100, total: 101, last_page: 2 },
      })
      .mockResolvedValueOnce({
        data: page2,
        meta: { page: 2, per_page: 100, total: 101, last_page: 2 },
      });

    const rows = await getAllEmployees();

    expect(rows).toHaveLength(101);
    expect(rows.at(-1)?.id).toBe('manager-1');
    expect(laravelGetPaginated).toHaveBeenCalledTimes(2);
    expect(laravelGetPaginated).toHaveBeenNthCalledWith(2, '/employees', {
      page: 2,
      per_page: 100,
    });
  });
});

describe('employeesGateway.getAllEmployeeOptions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('pages through every options page past the 200-row cap', async () => {
    const page1 = Array.from({ length: 200 }, (_, i) => optionStub(`p1-${i}`, `Emp ${i}`));
    const page2 = [optionStub('mgr', 'Ziad Manager')];

    vi.mocked(laravelGetPaginated)
      .mockResolvedValueOnce({
        data: page1,
        meta: { page: 1, per_page: 200, total: 201, last_page: 2 },
      })
      .mockResolvedValueOnce({
        data: page2,
        meta: { page: 2, per_page: 200, total: 201, last_page: 2 },
      });

    const rows = await getAllEmployeeOptions({ roles: ['user', 'manager'] });

    expect(rows).toHaveLength(201);
    expect(rows.at(-1)?.id).toBe('mgr');
    expect(laravelGetPaginated).toHaveBeenNthCalledWith(1, '/employees/options', {
      roles: ['user', 'manager'],
      page: 1,
      per_page: 200,
    });
  });
});
