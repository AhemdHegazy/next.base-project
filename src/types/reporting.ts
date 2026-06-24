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
