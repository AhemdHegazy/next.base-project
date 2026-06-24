/**
 * Types for the accountant finance dashboard.
 *
 * Mirrors the payload from `GET /api/v1/accountant/analytics`
 * (`AccountantAnalyticsService::overview`). Every figure is scoped
 * server-side to the projects the accountant manages.
 *
 * Money units:
 *   - `*_piasters` are integer EGP piasters (safe to sum / format with
 *     `formatEgp`).
 *   - Invoice `*_minor_units` are in the invoice's OWN currency and must
 *     NEVER be cross-summed — they are grouped by `currency_code`.
 */

export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'cancelled';

export interface AccountantTotals {
  project_count: number;
  contract_value_piasters: number;
  total_paid_piasters: number;
  total_drafted_piasters: number;
  remaining_piasters: number;
  percent_paid: number;
  payment_count: number;
  collected_count: number;
  draft_count: number;
}

export interface PaymentsOverTimePoint {
  /** `YYYY-MM`. */
  month: string;
  /** Human label, e.g. `Jun 2026`. */
  label: string;
  collected_piasters: number;
}

export interface InvoiceStatusCount {
  status: InvoiceStatus;
  count: number;
}

export interface InvoiceCurrencyTotal {
  currency_code: string;
  /** Minor units of THIS currency — never cross-summed with others. */
  total_minor_units: number;
  count: number;
}

export interface NextPaymentAlert {
  project_id: string;
  code: string;
  name: string;
  /** `YYYY-MM-DD`. */
  next_payment_date: string;
  next_payment_value_piasters: number | null;
  /** Signed whole days from today — negative means overdue. */
  days_until: number;
}

export interface OverEstimatedPriceRow {
  project_id: string;
  code: string;
  name: string;
  estimated_price_piasters: number;
  /** Actual labour cost from approved timesheets. */
  actual_price_piasters: number;
  over_by_piasters: number;
}

export interface OverContractPriceRow {
  project_id: string;
  code: string;
  name: string;
  contract_price_piasters: number;
  total_paid_piasters: number;
  over_by_piasters: number;
}

export interface AccountantAnalytics {
  totals: AccountantTotals;
  payments_over_time: PaymentsOverTimePoint[];
  invoices_by_status: InvoiceStatusCount[];
  invoices_total_by_currency: InvoiceCurrencyTotal[];
  next_payment_alerts: NextPaymentAlert[];
  over_estimated_price: OverEstimatedPriceRow[];
  over_contract_price: OverContractPriceRow[];
}
