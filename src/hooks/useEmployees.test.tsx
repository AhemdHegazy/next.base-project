/**
 * Tests for the employee TanStack Query hooks.
 *
 * The valuable assertions here are about **cache invalidation**: every
 * mutation must invalidate both the list query and the affected
 * detail query, so the UI doesn't show stale data after an edit.
 *
 * The gateway is mocked at the module boundary so these tests don't
 * touch the network.
 */

import { ReactNode } from 'react';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import * as gateway from '@/services/employeesGateway';
import {
  useCreateEmployee,
  useDeleteEmployee,
  useEmployee,
  useEmployeeOptions,
  useEmployeesList,
  useManagerCandidates,
  useToggleEmployeeStatus,
  useUpdateEmployee,
} from './useEmployees';
import type { Employee, EmployeeListResponse, EmployeeOptionListResponse } from '@/types/employee';

// Mock the gateway at module level — every test gets a fresh stub.
vi.mock('@/services/employeesGateway');

const mockEmployee: Employee = {
  id: '11111111-1111-1111-1111-111111111111',
  employee_code: 'RGD-0001',
  full_name_en: 'Ahmed Hegazy',
  full_name_ar: 'أحمد حجازي',
  display_name: 'Ahmed Hegazy',
  department: 'Engineering',
  position: 'Structural Engineer',
  employment_type: 'full_time',
  hire_date: '2024-01-15',
  basic_salary_piasters: 1_250_000,
  basic_salary_egp: 12_500,
  phone: null,
  address: null,
  national_id: null,
  status: 'active',
  manager_id: null,
  manager: null,
  user: null,
  years_of_service: 1,
  notes: null,
  created_at: '2024-01-15T00:00:00Z',
  updated_at: '2024-01-15T00:00:00Z',
};

const mockListResponse: EmployeeListResponse = {
  data: [mockEmployee],
  meta: {
    page: 1,
    per_page: 25,
    total: 1,
    last_page: 1,
  },
};

const mockOptionsResponse: EmployeeOptionListResponse = {
  data: [],
  meta: {
    page: 1,
    per_page: 200,
    total: 0,
    last_page: 1,
  },
};

/**
 * Build a fresh QueryClient + wrapper for each test so cached state
 * never leaks between tests. `retry: false` keeps failures fast.
 */
function setup() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });

  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  return { queryClient, wrapper };
}

beforeEach(() => {
  vi.clearAllMocks();
});

// ----------------------------------------------------------------
// Queries
// ----------------------------------------------------------------

describe('useEmployeesList', () => {
  it('passes filter params straight through to the gateway', async () => {
    vi.mocked(gateway.getEmployees).mockResolvedValue(mockListResponse);
    const { wrapper } = setup();

    const params = { search: 'ahmed', department: 'Engineering', page: 2 };
    const { result } = renderHook(() => useEmployeesList(params), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(gateway.getEmployees).toHaveBeenCalledWith(params);
    expect(result.current.data).toEqual(mockListResponse);
  });

  it('uses placeholderData so paging keeps the previous data visible', async () => {
    vi.mocked(gateway.getEmployees).mockResolvedValueOnce(mockListResponse);
    const { wrapper } = setup();

    const { result, rerender } = renderHook(
      ({ page }: { page: number }) => useEmployeesList({ page }),
      { wrapper, initialProps: { page: 1 } },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(mockListResponse);

    // Simulate paging — the new request hangs forever in this test, but
    // placeholderData should keep the old result visible meanwhile.
    vi.mocked(gateway.getEmployees).mockImplementation(() => new Promise(() => {}));
    rerender({ page: 2 });

    // Old data is still there (placeholderData behaviour).
    expect(result.current.data).toEqual(mockListResponse);
  });

  it('does not fetch when enabled is false', () => {
    vi.mocked(gateway.getEmployees).mockResolvedValue(mockListResponse);
    const { wrapper } = setup();

    renderHook(() => useEmployeesList({ page: 1 }, false), { wrapper });
    expect(gateway.getEmployees).not.toHaveBeenCalled();
  });
});

describe('useEmployee', () => {
  it('does not fetch when id is undefined', () => {
    vi.mocked(gateway.getEmployee).mockResolvedValue(mockEmployee);
    const { wrapper } = setup();

    renderHook(() => useEmployee(undefined), { wrapper });
    expect(gateway.getEmployee).not.toHaveBeenCalled();
  });

  it('fetches and returns the employee when id is provided', async () => {
    vi.mocked(gateway.getEmployee).mockResolvedValue(mockEmployee);
    const { wrapper } = setup();

    const { result } = renderHook(() => useEmployee(mockEmployee.id), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(gateway.getEmployee).toHaveBeenCalledWith(mockEmployee.id);
    expect(result.current.data).toEqual(mockEmployee);
  });
});

describe('useEmployeeOptions', () => {
  it('sends a roles array — never role — when given multiple roles', async () => {
    vi.mocked(gateway.getAllEmployeeOptions).mockResolvedValue(mockOptionsResponse.data);
    const { wrapper } = setup();

    const { result } = renderHook(() => useEmployeeOptions(['user', 'manager']), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(gateway.getAllEmployeeOptions).toHaveBeenCalledWith({
      roles: ['user', 'manager'],
      status: 'active',
    });

    const calledWith = vi.mocked(gateway.getAllEmployeeOptions).mock.calls[0][0];
    expect(calledWith).not.toHaveProperty('role');
  });
});

describe('useManagerCandidates', () => {
  it('sends a scalar role — never roles — for the single-role picker', async () => {
    vi.mocked(gateway.getAllEmployeeOptions).mockResolvedValue(mockOptionsResponse.data);
    const { wrapper } = setup();

    // The real live caller of the scalar branch (ProjectForm's PM dropdown).
    const { result } = renderHook(() => useManagerCandidates(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(gateway.getAllEmployeeOptions).toHaveBeenCalledWith({
      role: 'manager',
      status: 'active',
    });

    const calledWith = vi.mocked(gateway.getAllEmployeeOptions).mock.calls[0][0];
    expect(calledWith).not.toHaveProperty('roles');
  });
});

// ----------------------------------------------------------------
// Mutations — the cache invalidation contract
// ----------------------------------------------------------------

describe('useCreateEmployee', () => {
  it('invalidates the employees list on success', async () => {
    vi.mocked(gateway.createEmployee).mockResolvedValue(mockEmployee);
    const { queryClient, wrapper } = setup();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const { result } = renderHook(() => useCreateEmployee(), { wrapper });

    result.current.mutate({
      full_name_en: 'New Hire',
      full_name_ar: 'موظف جديد',
      department: 'Engineering',
      position: 'Junior Engineer',
      employment_type: 'full_time',
      hire_date: '2024-06-01',
      basic_salary: 800_000,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(gateway.createEmployee).toHaveBeenCalled();
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['employees'] });
  });
});

describe('useUpdateEmployee', () => {
  it('invalidates BOTH the list and the specific detail key on success', async () => {
    vi.mocked(gateway.updateEmployee).mockResolvedValue(mockEmployee);
    const { queryClient, wrapper } = setup();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const { result } = renderHook(() => useUpdateEmployee(), { wrapper });

    result.current.mutate({
      id: mockEmployee.id,
      payload: { full_name_en: 'Updated Name' } as never,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(gateway.updateEmployee).toHaveBeenCalledWith(
      mockEmployee.id,
      expect.objectContaining({ full_name_en: 'Updated Name' }),
    );

    // Two separate invalidate calls — one for the list, one for the detail.
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['employees'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['employees', mockEmployee.id] });
  });
});

describe('useDeleteEmployee', () => {
  it('invalidates the employees list on success', async () => {
    vi.mocked(gateway.deleteEmployee).mockResolvedValue(undefined);
    const { queryClient, wrapper } = setup();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const { result } = renderHook(() => useDeleteEmployee(), { wrapper });

    result.current.mutate(mockEmployee.id);

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(gateway.deleteEmployee).toHaveBeenCalledWith(mockEmployee.id);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['employees'] });
  });
});

describe('useToggleEmployeeStatus', () => {
  it('invalidates list + detail on success', async () => {
    vi.mocked(gateway.toggleEmployeeStatus).mockResolvedValue({
      ...mockEmployee,
      status: 'inactive',
    });
    const { queryClient, wrapper } = setup();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const { result } = renderHook(() => useToggleEmployeeStatus(), { wrapper });

    result.current.mutate(mockEmployee.id);

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(gateway.toggleEmployeeStatus).toHaveBeenCalledWith(mockEmployee.id);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['employees'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['employees', mockEmployee.id] });
  });

  it('surfaces gateway errors via the mutation result', async () => {
    const error = new Error('not allowed');
    vi.mocked(gateway.toggleEmployeeStatus).mockRejectedValue(error);
    const { wrapper } = setup();

    const { result } = renderHook(() => useToggleEmployeeStatus(), { wrapper });
    result.current.mutate(mockEmployee.id);

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
  });
});
