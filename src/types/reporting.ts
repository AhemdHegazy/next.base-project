/**
 * Type definitions for the Reporting module.
 *
 * Mirrors the response shape of `GET /reports/time-tracking` exactly.
 * Numbers come back already coerced to JS `number` from the gateway,
 * so consumers can call `.toFixed(...)` without guards.
 */

export interface TimeTrackingReportFilters {
  from: string;          // 'YYYY-MM-DD'
  to: string;            // 'YYYY-MM-DD'
  employee_ids?: string[];
  client_ids?: string[];
  project_ids?: string[];
  project_kind_ids?: string[];
  service_ids?: string[];
}

export interface TimeTrackingKpis {
  total_hours: number;
  overtime_hours: number;
  billable_hours: number;
  non_billable_hours: number;
  billable_pct: number;
  distinct_projects: number;
  distinct_employees: number;
}

export interface ByClientRow {
  client_id: string | null;
  client_name: string;
  hours: number;
  overtime: number;
}

export interface ByProjectRow {
  project_id: string | null;
  project_code: string | null;
  project_name: string;
  hours: number;
  overtime: number;
}

export interface BySectorRow {
  project_kind_id: string | null;
  sector_name: string;
  hours: number;
}

export interface ByServiceRow {
  service_id: string | null;
  service_name: string;
  hours: number;
}

export interface OvertimeTrendRow {
  month: string;         // 'YYYY-MM'
  regular: number;
  overtime: number;
}

export interface TimeTrackingReport {
  range: { from: string; to: string };
  kpis: TimeTrackingKpis;
  by_client: ByClientRow[];
  by_project: ByProjectRow[];
  by_sector: BySectorRow[];
  by_service: ByServiceRow[];
  overtime_trend: OvertimeTrendRow[];
}

// ---------- Invoicing report ----------

export interface InvoicingReportFilters {
  from: string;
  to: string;
  client_ids?: string[];
  project_ids?: string[];
  country_ids?: string[];
  service_ids?: string[];
  project_kind_ids?: string[];
  currency_id?: string | null;
}

export interface InvoicingKpis {
  projects_value_total: number;
  wip_projects_count: number;
  wip_clients_count: number;
  total_collected: number;
  total_remaining: number;
  total_not_collected_drafts: number;
  total_invoicing: number;
}

export interface InvoicingProjectExceedRow {
  project_id: string;
  code: string | null;
  name: string;
  threshold_piasters: number;
  actual_cost_piasters: number;
  pct: number;
}

export interface InvoicingReportCurrency {
  id: string;
  code: string;
  symbol: string;
  decimals: number;
}

export interface InvoicingReport {
  range: { from: string; to: string };
  currency: InvoicingReportCurrency | null;
  kpis: InvoicingKpis;
  exceeds_margin: InvoicingProjectExceedRow[];
  exceeds_contract: InvoicingProjectExceedRow[];
}

export type InvoicingMetricKey =
  | 'projects_value'
  | 'wip_projects'
  | 'wip_clients'
  | 'total_collected'
  | 'total_remaining'
  | 'drafts_not_collected'
  | 'total_invoicing';

export interface InvoicingReportDetailsFilters extends InvoicingReportFilters {
  metric: InvoicingMetricKey;
  page?: number;
  per_page?: number;
  sort_by?:
    | 'invoice_date'
    | 'invoice_number'
    | 'client_name'
    | 'project_name'
    | 'invoice_amount'
    | 'collected_amount'
    | 'remaining_amount'
    | 'status';
  sort_direction?: 'asc' | 'desc';
  search?: string;
}

export interface InvoicingReportDetailRecord {
  record_type: 'invoice' | 'payment' | 'project' | 'client';
  invoice: {
    id: string;
    uuid: string;
    number: string | null;
    subject: string | null;
    status: string | null;
    invoice_date: string | null;
    amount: number;
    collected_amount: number;
    remaining_amount: number;
    currency_id: string | null;
  } | null;
  client: {
    id: string | null;
    name: string | null;
  };
  project: {
    id: string;
    uuid: string;
    name: string;
    code: string | null;
    status: string | null;
  } | null;
  sector: {
    id: string;
    name: string;
  } | null;
  financials: {
    contract_value: number;
    total_invoiced: number;
    total_collected: number;
    total_remaining: number;
    draft_invoice_total: number;
    invoice_count: number;
    payment_count: number;
  };
  invoice_state: 'no_invoices' | 'has_invoices';
  amounts: {
    invoice_amount: number;
    collected_amount: number;
    remaining_amount: number;
  };
}

export interface InvoicingReportDetails {
  metric: InvoicingMetricKey;
  label: string;
  currency: InvoicingReportCurrency | null;
  summary: {
    total_amount: number;
    records_count: number;
    // WIP clients only: the card total is a DISTINCT client count while the
    // rows are projects, so both are surfaced. Null for every other metric,
    // where row count and card total share the same grain.
    unique_clients: number | null;
    project_records: number | null;
  };
  records: InvoicingReportDetailRecord[];
  pagination: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}
