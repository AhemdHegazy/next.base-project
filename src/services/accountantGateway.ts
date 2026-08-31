/**
 * Accountant Gateway
 *
 * Wraps the single batched analytics endpoint that powers the accountant
 * finance dashboard. Components/hooks call this — never the HTTP client
 * directly. Numbers are coerced at the boundary because aggregate columns
 * (SUM/AVG) can arrive as JSON strings.
 */

import { laravelGet } from '@/integrations/laravel/client';
import type { AccountantAnalytics } from '@/types/accountant';

const num = (v: unknown): number => Number(v) || 0;

/**
 * GET /api/v1/accountant/analytics
 *
 * Finance overview scoped server-side to the projects the accountant
 * manages (`project_accountant` pivot). One request feeds every section of
 * the dashboard — no per-project finance-summary calls.
 */
export async function getAccountantAnalytics(): Promise<AccountantAnalytics> {
  const raw = await laravelGet<AccountantAnalytics>('/accountant/analytics');

  return {
    totals: {
      project_count: num(raw.totals.project_count),
      contract_value_piasters: num(raw.totals.contract_value_piasters),
      total_paid_piasters: num(raw.totals.total_paid_piasters),
      total_drafted_piasters: num(raw.totals.total_drafted_piasters),
      remaining_piasters: num(raw.totals.remaining_piasters),
      percent_paid: num(raw.totals.percent_paid),
      payment_count: num(raw.totals.payment_count),
      collected_count: num(raw.totals.collected_count),
      draft_count: num(raw.totals.draft_count),
    },
    payments_over_time: (raw.payments_over_time ?? []).map((p) => ({
      month: p.month,
      label: p.label,
      collected_piasters: num(p.collected_piasters),
    })),
    invoices_by_status: (raw.invoices_by_status ?? []).map((s) => ({
      status: s.status,
      count: num(s.count),
    })),
    invoices_total_by_currency: (raw.invoices_total_by_currency ?? []).map((c) => ({
      currency_code: c.currency_code,
      total_minor_units: num(c.total_minor_units),
      count: num(c.count),
    })),
    next_payment_alerts: (raw.next_payment_alerts ?? []).map((a) => ({
      project_id: a.project_id,
      code: a.code,
      name: a.name,
      next_payment_date: a.next_payment_date,
      next_payment_value_piasters:
        a.next_payment_value_piasters === null ? null : num(a.next_payment_value_piasters),
      days_until: num(a.days_until),
    })),
    over_estimated_price: (raw.over_estimated_price ?? []).map((r) => ({
      project_id: r.project_id,
      code: r.code,
      name: r.name,
      estimated_price_piasters: num(r.estimated_price_piasters),
      actual_price_piasters: num(r.actual_price_piasters),
      over_by_piasters: num(r.over_by_piasters),
    })),
    over_contract_price: (raw.over_contract_price ?? []).map((r) => ({
      project_id: r.project_id,
      code: r.code,
      name: r.name,
      contract_price_piasters: num(r.contract_price_piasters),
      total_paid_piasters: num(r.total_paid_piasters),
      over_by_piasters: num(r.over_by_piasters),
    })),
  };
}
