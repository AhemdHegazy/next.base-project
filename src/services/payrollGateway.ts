import {
  laravelDelete,
  laravelDownload,
  laravelGet,
  laravelGetPaginated,
  laravelPost,
} from '@/integrations/laravel/client';
import { triggerBlobDownload } from '@/utils/downloadFile';
import type {
  EmployeeSalaryPreview,
  EmployeeSalaryPreviewParams,
  GeneratePayrollPayload,
  PayrollBreakdownFilters,
  PayrollBreakdownRow,
  PayrollClientBreakdownFilters,
  PayrollClientBreakdownRow,
  PayrollPeriod,
  PayrollPeriodListParams,
  PayrollPeriodListResponse,
  PayrollPreviewEmployee,
  PayrollSlipFilters,
  PayrollSlipsResponse,
  PayrollSlipTotals,
  SalarySlip,
} from '@/types/payroll';

/** Query-param shape accepted by the Laravel client. */
type QueryParams = Record<string, string | number | boolean | undefined | null>;

/** Drop undefined/empty values so we never send empty query keys. */
function toQuery(filters: object): QueryParams {
  const out: QueryParams = {};
  for (const [key, value] of Object.entries(filters as Record<string, unknown>)) {
    if (value === undefined || value === null || value === '') continue;
    out[key] = value as string | number | boolean;
  }
  return out;
}

export async function getPayrollPeriods(
  params: PayrollPeriodListParams = {},
): Promise<PayrollPeriodListResponse> {
  return laravelGetPaginated<PayrollPeriod>(
    '/admin/payroll/periods',
    params as Record<string, string | number | boolean | undefined | null>,
  );
}

export async function getPayrollPeriod(id: string): Promise<PayrollPeriod> {
  return laravelGet<PayrollPeriod>(`/admin/payroll/periods/${id}`);
}

export async function generatePayrollPeriod(
  payload: GeneratePayrollPayload,
): Promise<PayrollPeriod> {
  return laravelPost<PayrollPeriod>('/admin/payroll/periods', payload);
}

export async function deletePayrollPeriod(id: string): Promise<void> {
  return laravelDelete(`/admin/payroll/periods/${id}`);
}

export async function markPeriodPaid(id: string): Promise<PayrollPeriod> {
  return laravelPost<PayrollPeriod>(`/admin/payroll/periods/${id}/mark-paid`);
}

export async function getSlips(
  periodId: string,
  filters: PayrollSlipFilters = {},
): Promise<PayrollSlipsResponse> {
  const { data, meta } = await laravelGetPaginated<SalarySlip, { totals: PayrollSlipTotals }>(
    `/admin/payroll/periods/${periodId}/slips`,
    toQuery(filters),
  );
  return { data, meta };
}

export async function getSlip(periodId: string, slipId: string): Promise<SalarySlip> {
  return laravelGet<SalarySlip>(`/admin/payroll/periods/${periodId}/slips/${slipId}`);
}

export async function markSlipPaid(periodId: string, slipId: string): Promise<SalarySlip> {
  return laravelPost<SalarySlip>(
    `/admin/payroll/periods/${periodId}/slips/${slipId}/mark-paid`,
  );
}

export async function getBreakdown(
  periodId: string,
  filters: PayrollBreakdownFilters = {},
): Promise<PayrollBreakdownRow[]> {
  return laravelGet<PayrollBreakdownRow[]>(
    `/admin/payroll/periods/${periodId}/breakdown`,
    toQuery(filters),
  );
}

export async function getClientBreakdown(
  periodId: string,
  filters: PayrollClientBreakdownFilters = {},
): Promise<PayrollClientBreakdownRow[]> {
  return laravelGet<PayrollClientBreakdownRow[]>(
    `/admin/payroll/periods/${periodId}/breakdown/clients`,
    toQuery(filters),
  );
}

export async function previewPayroll(
  payload: GeneratePayrollPayload,
): Promise<PayrollPreviewEmployee[]> {
  return laravelGet<PayrollPreviewEmployee[]>('/admin/payroll/preview', payload);
}

/**
 * Read-only "mini payroll" preview for one employee (FEAT-003). Returns a
 * single aggregate object (not a paginated list), so it uses `laravelGet`.
 */
export async function getEmployeeSalaryPreview(
  employeeId: string,
  params: EmployeeSalaryPreviewParams,
): Promise<EmployeeSalaryPreview> {
  return laravelGet<EmployeeSalaryPreview>(
    `/admin/payroll/employees/${employeeId}/salary-preview`,
    toQuery(params),
  );
}

export async function downloadBulkExcel(
  periodId: string,
  filters: PayrollSlipFilters = {},
): Promise<void> {
  const { blob, filename } = await laravelDownload(
    `/admin/payroll/periods/${periodId}/export/bulk`,
    toQuery(filters),
  );
  triggerBlobDownload(blob, filename ?? `payroll-bulk-${periodId}.xlsx`);
}

export async function downloadEmployeesExcel(
  periodId: string,
  filters: PayrollSlipFilters = {},
): Promise<void> {
  const { blob, filename } = await laravelDownload(
    `/admin/payroll/periods/${periodId}/export/employees`,
    toQuery(filters),
  );
  triggerBlobDownload(blob, filename ?? `payroll-employees-${periodId}.xlsx`);
}

export async function downloadSlipExcel(periodId: string, slipId: string): Promise<void> {
  const { blob, filename } = await laravelDownload(
    `/admin/payroll/periods/${periodId}/export/individual/${slipId}`,
  );
  triggerBlobDownload(blob, filename ?? `payroll-slip-${slipId}.xlsx`);
}

export async function downloadProjectsExcel(
  periodId: string,
  filters: PayrollBreakdownFilters = {},
): Promise<void> {
  const { blob, filename } = await laravelDownload(
    `/admin/payroll/periods/${periodId}/export/projects`,
    toQuery(filters),
  );
  triggerBlobDownload(blob, filename ?? `payroll-projects-${periodId}.xlsx`);
}

export async function downloadClientsExcel(
  periodId: string,
  filters: PayrollClientBreakdownFilters = {},
): Promise<void> {
  const { blob, filename } = await laravelDownload(
    `/admin/payroll/periods/${periodId}/export/clients`,
    toQuery(filters),
  );
  triggerBlobDownload(blob, filename ?? `payroll-clients-${periodId}.xlsx`);
}
