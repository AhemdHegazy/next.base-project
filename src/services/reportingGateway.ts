/**
 * Reporting Gateway
 *
 * Wraps the `/reports/*` endpoints. All endpoints return aggregations,
 * not lists, so we use `laravelGet` (which unwraps `data`) rather than
 * `laravelGetPaginated`.
 */

import { laravelGet } from '@/integrations/laravel/client';
import type {
  InvoicingReportDetails,
  InvoicingReportDetailsFilters,
  InvoicingReport,
  InvoicingReportFilters,
  TimeTrackingReport,
  TimeTrackingReportFilters,
} from '@/types/reporting';

/**
 * Numeric fields can come back as JSON strings when MySQL returns
 * DECIMAL columns. Coerce at the gateway boundary so consumers never
 * hit a `.toFixed is not a function` surprise.
 */
function coerceReport(raw: TimeTrackingReport): TimeTrackingReport {
  return {
    range: raw.range,
    kpis: {
      total_hours: Number(raw.kpis.total_hours) || 0,
      overtime_hours: Number(raw.kpis.overtime_hours) || 0,
      billable_hours: Number(raw.kpis.billable_hours) || 0,
      non_billable_hours: Number(raw.kpis.non_billable_hours) || 0,
      billable_pct: Number(raw.kpis.billable_pct) || 0,
      distinct_projects: Number(raw.kpis.distinct_projects) || 0,
      distinct_employees: Number(raw.kpis.distinct_employees) || 0,
    },
    by_client: raw.by_client.map(r => ({
      ...r,
      hours: Number(r.hours) || 0,
      overtime: Number(r.overtime) || 0,
    })),
    by_project: raw.by_project.map(r => ({
      ...r,
      hours: Number(r.hours) || 0,
      overtime: Number(r.overtime) || 0,
    })),
    by_sector: raw.by_sector.map(r => ({ ...r, hours: Number(r.hours) || 0 })),
    by_service: raw.by_service.map(r => ({ ...r, hours: Number(r.hours) || 0 })),
    overtime_trend: raw.overtime_trend.map(r => ({
      ...r,
      regular: Number(r.regular) || 0,
      overtime: Number(r.overtime) || 0,
    })),
  };
}

export async function getTimeTrackingReport(
  filters: TimeTrackingReportFilters,
): Promise<TimeTrackingReport> {
  // Multi-value filters need to be serialised as `client_ids[]=...` so
  // Laravel parses them as arrays. URLSearchParams handles repeated keys
  // the same way Laravel expects when the key has the `[]` suffix.
  const search = new URLSearchParams();
  search.set('from', filters.from);
  search.set('to', filters.to);

  const arrayFilters: Array<[string, string[] | undefined]> = [
    ['employee_ids', filters.employee_ids],
    ['client_ids', filters.client_ids],
    ['project_ids', filters.project_ids],
    ['project_kind_ids', filters.project_kind_ids],
    ['service_ids', filters.service_ids],
  ];

  for (const [key, values] of arrayFilters) {
    if (values && values.length > 0) {
      values.forEach(v => search.append(`${key}[]`, v));
    }
  }

  // `laravelGet`'s built-in params helper only handles scalar values
  // (string | number | boolean), so multi-value array filters can't go
  // through it. Hand-built query string keeps `client_ids[]=a&client_ids[]=b`
  // formatting intact, which Laravel parses straight back into an array.
  const path = `/reports/time-tracking?${search.toString()}`;
  const raw = await laravelGet<TimeTrackingReport>(path);

  return coerceReport(raw);
}

function coerceInvoicing(raw: InvoicingReport): InvoicingReport {
  return {
    range: raw.range,
    currency: raw.currency
      ? { ...raw.currency, decimals: Number(raw.currency.decimals) || 0 }
      : null,
    kpis: {
      projects_value_total: Number(raw.kpis.projects_value_total) || 0,
      wip_projects_count: Number(raw.kpis.wip_projects_count) || 0,
      wip_clients_count: Number(raw.kpis.wip_clients_count) || 0,
      total_collected: Number(raw.kpis.total_collected) || 0,
      total_remaining: Number(raw.kpis.total_remaining) || 0,
      total_not_collected_drafts: Number(raw.kpis.total_not_collected_drafts) || 0,
      total_invoicing: Number(raw.kpis.total_invoicing) || 0,
    },
    exceeds_margin: (raw.exceeds_margin ?? []).map(r => ({
      ...r,
      threshold_piasters: Number(r.threshold_piasters) || 0,
      actual_cost_piasters: Number(r.actual_cost_piasters) || 0,
      pct: Number(r.pct) || 0,
    })),
    exceeds_contract: (raw.exceeds_contract ?? []).map(r => ({
      ...r,
      threshold_piasters: Number(r.threshold_piasters) || 0,
      actual_cost_piasters: Number(r.actual_cost_piasters) || 0,
      pct: Number(r.pct) || 0,
    })),
  };
}

export async function getInvoicingReport(
  filters: InvoicingReportFilters,
): Promise<InvoicingReport> {
  const search = new URLSearchParams();
  search.set('from', filters.from);
  search.set('to', filters.to);

  if (filters.currency_id) {
    search.set('currency_id', filters.currency_id);
  }

  const arrayFilters: Array<[string, string[] | undefined]> = [
    ['client_ids', filters.client_ids],
    ['project_ids', filters.project_ids],
    ['country_ids', filters.country_ids],
    ['service_ids', filters.service_ids],
    ['project_kind_ids', filters.project_kind_ids],
  ];

  for (const [key, values] of arrayFilters) {
    if (values && values.length > 0) {
      values.forEach(v => search.append(`${key}[]`, v));
    }
  }

  const path = `/reports/invoicing?${search.toString()}`;
  const raw = await laravelGet<InvoicingReport>(path);

  return coerceInvoicing(raw);
}

function appendInvoicingFilters(search: URLSearchParams, filters: InvoicingReportFilters): void {
  search.set('from', filters.from);
  search.set('to', filters.to);

  if (filters.currency_id) {
    search.set('currency_id', filters.currency_id);
  }

  const arrayFilters: Array<[string, string[] | undefined]> = [
    ['client_ids', filters.client_ids],
    ['project_ids', filters.project_ids],
    ['country_ids', filters.country_ids],
    ['service_ids', filters.service_ids],
    ['project_kind_ids', filters.project_kind_ids],
  ];

  for (const [key, values] of arrayFilters) {
    if (values && values.length > 0) {
      values.forEach(v => search.append(`${key}[]`, v));
    }
  }
}

function coerceInvoicingDetails(raw: InvoicingReportDetails): InvoicingReportDetails {
  return {
    ...raw,
    currency: raw.currency
      ? { ...raw.currency, decimals: Number(raw.currency.decimals) || 0 }
      : null,
    summary: {
      total_amount: Number(raw.summary.total_amount) || 0,
      records_count: Number(raw.summary.records_count) || 0,
      unique_clients:
        raw.summary.unique_clients === null || raw.summary.unique_clients === undefined
          ? null
          : Number(raw.summary.unique_clients) || 0,
      project_records:
        raw.summary.project_records === null || raw.summary.project_records === undefined
          ? null
          : Number(raw.summary.project_records) || 0,
    },
    records: (raw.records ?? []).map(record => ({
      ...record,
      invoice: record.invoice
        ? {
            ...record.invoice,
            amount: Number(record.invoice.amount) || 0,
            collected_amount: Number(record.invoice.collected_amount) || 0,
            remaining_amount: Number(record.invoice.remaining_amount) || 0,
          }
        : null,
      amounts: {
        invoice_amount: Number(record.amounts.invoice_amount) || 0,
        collected_amount: Number(record.amounts.collected_amount) || 0,
        remaining_amount: Number(record.amounts.remaining_amount) || 0,
      },
      financials: {
        contract_value: Number(record.financials?.contract_value) || 0,
        total_invoiced: Number(record.financials?.total_invoiced) || 0,
        total_collected: Number(record.financials?.total_collected) || 0,
        total_remaining: Number(record.financials?.total_remaining) || 0,
        draft_invoice_total: Number(record.financials?.draft_invoice_total) || 0,
        invoice_count: Number(record.financials?.invoice_count) || 0,
        payment_count: Number(record.financials?.payment_count) || 0,
      },
    })),
    pagination: {
      current_page: Number(raw.pagination.current_page) || 1,
      last_page: Number(raw.pagination.last_page) || 1,
      per_page: Number(raw.pagination.per_page) || 25,
      total: Number(raw.pagination.total) || 0,
    },
  };
}

export async function getInvoicingReportDetails(
  filters: InvoicingReportDetailsFilters,
): Promise<InvoicingReportDetails> {
  const search = new URLSearchParams();
  appendInvoicingFilters(search, filters);
  search.set('metric', filters.metric);
  search.set('page', String(filters.page ?? 1));
  search.set('per_page', String(filters.per_page ?? 25));

  if (filters.sort_by) {
    search.set('sort_by', filters.sort_by);
  }
  if (filters.sort_direction) {
    search.set('sort_direction', filters.sort_direction);
  }
  if (filters.search?.trim()) {
    search.set('search', filters.search.trim());
  }

  const raw = await laravelGet<InvoicingReportDetails>(
    `/reports/invoicing/details?${search.toString()}`,
  );

  return coerceInvoicingDetails(raw);
}
