import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  deletePayrollPeriod,
  downloadBulkExcel,
  downloadClientsExcel,
  downloadEmployeesExcel,
  downloadProjectsExcel,
  downloadSlipExcel,
  generatePayrollPeriod,
  getBreakdown,
  getClientBreakdown,
  getEmployeeSalaryPreview,
  getPayrollPeriod,
  getPayrollPeriods,
  getSlip,
  getSlips,
  markPeriodPaid,
  markSlipPaid,
  previewPayroll,
} from '@/services/payrollGateway';
import type {
  EmployeeSalaryPreviewParams,
  GeneratePayrollPayload,
  PayrollBreakdownFilters,
  PayrollClientBreakdownFilters,
  PayrollPeriodListParams,
  PayrollScopeFilters,
  PayrollSlipFilters,
} from '@/types/payroll';

const PAYROLL_KEY = ['payroll-periods'] as const;
const periodKey = (id: string) => ['payroll-periods', id] as const;
const slipsKey = (periodId: string, filters: object) =>
  ['payroll-periods', periodId, 'slips', filters] as const;
const slipKey = (periodId: string, slipId: string) =>
  ['payroll-periods', periodId, 'slips', slipId] as const;
const breakdownKey = (periodId: string, filters: object) =>
  ['payroll-periods', periodId, 'breakdown', filters] as const;
const clientBreakdownKey = (periodId: string, filters: object) =>
  ['payroll-periods', periodId, 'client-breakdown', filters] as const;
const previewKey = (start: string, end: string, filters: PayrollScopeFilters) =>
  ['payroll-preview', start, end, filters] as const;

export function usePayrollPeriods(params: PayrollPeriodListParams = {}) {
  return useQuery({
    queryKey: [...PAYROLL_KEY, 'list', params],
    queryFn: () => getPayrollPeriods(params),
    staleTime: 60 * 1000,
    placeholderData: previous => previous,
  });
}

export function usePayrollPeriod(id: string | undefined) {
  return useQuery({
    queryKey: id ? periodKey(id) : ['payroll-periods', 'undefined'],
    queryFn: () => getPayrollPeriod(id!),
    enabled: !!id,
    staleTime: 30 * 1000,
  });
}

/**
 * Read-only "mini payroll" preview for one employee (FEAT-003). Enabled only
 * once a period is chosen (month or a complete date range).
 */
export function useEmployeeSalaryPreview(
  employeeId: string | undefined,
  params: EmployeeSalaryPreviewParams,
) {
  const hasPeriod = !!params.month || (!!params.date_from && !!params.date_to);
  return useQuery({
    queryKey: ['employee-salary-preview', employeeId, params],
    queryFn: () => getEmployeeSalaryPreview(employeeId!, params),
    enabled: !!employeeId && hasPeriod,
    staleTime: 30 * 1000,
    placeholderData: previous => previous,
  });
}

export function usePayrollSlips(
  periodId: string | undefined,
  filters: PayrollSlipFilters = {},
) {
  return useQuery({
    queryKey: periodId
      ? slipsKey(periodId, filters)
      : ['payroll-periods', 'slips', 'undefined'],
    queryFn: () => getSlips(periodId!, filters),
    enabled: !!periodId,
    staleTime: 30 * 1000,
    placeholderData: previous => previous, // smooth pagination / filtering
  });
}

export function usePayrollSlip(periodId: string | undefined, slipId: string | undefined) {
  return useQuery({
    queryKey:
      periodId && slipId
        ? slipKey(periodId, slipId)
        : ['payroll-periods', 'slip', 'undefined'],
    queryFn: () => getSlip(periodId!, slipId!),
    enabled: !!periodId && !!slipId,
    staleTime: 30 * 1000,
  });
}

export function usePayrollBreakdown(
  periodId: string | undefined,
  filters: PayrollBreakdownFilters = {},
) {
  return useQuery({
    queryKey: periodId
      ? breakdownKey(periodId, filters)
      : ['payroll-periods', 'breakdown', 'undefined'],
    queryFn: () => getBreakdown(periodId!, filters),
    enabled: !!periodId,
    staleTime: 30 * 1000,
    placeholderData: previous => previous,
  });
}

export function usePayrollClientBreakdown(
  periodId: string | undefined,
  filters: PayrollClientBreakdownFilters = {},
) {
  return useQuery({
    queryKey: periodId
      ? clientBreakdownKey(periodId, filters)
      : ['payroll-periods', 'client-breakdown', 'undefined'],
    queryFn: () => getClientBreakdown(periodId!, filters),
    enabled: !!periodId,
    staleTime: 30 * 1000,
    placeholderData: previous => previous,
  });
}

export function usePayrollPreview(
  start: string | undefined,
  end: string | undefined,
  filters: PayrollScopeFilters = {},
) {
  return useQuery({
    queryKey:
      start && end ? previewKey(start, end, filters) : ['payroll-preview', 'undefined'],
    queryFn: () =>
      previewPayroll({ period_start: start!, period_end: end!, ...filters }),
    enabled: !!start && !!end,
    staleTime: 60 * 1000,
    placeholderData: previous => previous,
  });
}

export function useGeneratePayroll() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: GeneratePayrollPayload) => generatePayrollPeriod(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PAYROLL_KEY });
      toast.success('Payroll period generated successfully');
    },
    onError: () => {
      toast.error('Failed to generate payroll period');
    },
  });
}

export function useDeletePayrollPeriod() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deletePayrollPeriod(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PAYROLL_KEY });
      toast.success('Payroll period deleted');
    },
    onError: () => {
      toast.error('Failed to delete payroll period');
    },
  });
}

export function useMarkPeriodPaid() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => markPeriodPaid(id),
    onSuccess: (_data, id) => {
      queryClient.invalidateQueries({ queryKey: periodKey(id) });
      queryClient.invalidateQueries({ queryKey: ['payroll-periods', id, 'slips'] });
      queryClient.invalidateQueries({ queryKey: PAYROLL_KEY });
      toast.success('All salaries marked as paid');
    },
    onError: () => {
      toast.error('Failed to mark period as paid');
    },
  });
}

export function useMarkSlipPaid() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ periodId, slipId }: { periodId: string; slipId: string }) =>
      markSlipPaid(periodId, slipId),
    onSuccess: (_data, { periodId, slipId }) => {
      queryClient.invalidateQueries({ queryKey: slipKey(periodId, slipId) });
      queryClient.invalidateQueries({ queryKey: ['payroll-periods', periodId, 'slips'] });
      queryClient.invalidateQueries({ queryKey: periodKey(periodId) });
      toast.success('Salary marked as paid');
    },
    onError: () => {
      toast.error('Failed to mark salary as paid');
    },
  });
}

export function useDownloadBulkExcel() {
  return useMutation({
    mutationFn: ({ periodId, filters = {} }: { periodId: string; filters?: PayrollSlipFilters }) =>
      downloadBulkExcel(periodId, filters),
    onError: () => {
      toast.error('Failed to download Excel file');
    },
  });
}

export function useDownloadEmployeesExcel() {
  return useMutation({
    mutationFn: ({ periodId, filters = {} }: { periodId: string; filters?: PayrollSlipFilters }) =>
      downloadEmployeesExcel(periodId, filters),
    onError: () => {
      toast.error('Failed to download Excel file');
    },
  });
}

export function useDownloadSlipExcel() {
  return useMutation({
    mutationFn: ({ periodId, slipId }: { periodId: string; slipId: string }) =>
      downloadSlipExcel(periodId, slipId),
    onError: () => {
      toast.error('Failed to download Excel file');
    },
  });
}

export function useDownloadProjectsExcel() {
  return useMutation({
    mutationFn: ({ periodId, filters = {} }: { periodId: string; filters?: PayrollBreakdownFilters }) =>
      downloadProjectsExcel(periodId, filters),
    onError: () => {
      toast.error('Failed to download Excel file');
    },
  });
}

export function useDownloadClientsExcel() {
  return useMutation({
    mutationFn: ({ periodId, filters = {} }: { periodId: string; filters?: PayrollClientBreakdownFilters }) =>
      downloadClientsExcel(periodId, filters),
    onError: () => {
      toast.error('Failed to download Excel file');
    },
  });
}
