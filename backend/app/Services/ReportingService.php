<?php

namespace App\Services;

use App\Enums\InvoiceStatus;
use App\Enums\TimesheetStatus;
use App\Models\Currency;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Aggregations powering the Reporting module.
 *
 * Read-only — no mutations, no transactions. Each public method returns
 * a structured array shaped exactly the way the frontend chart wants
 * to consume it, so the controller stays thin and the page can render
 * data straight from the response without post-processing.
 */
class ReportingService
{
    /**
     * Time-tracking aggregation over a date range with optional filters.
     *
     * Filters narrow the underlying entry set; everything inside `kpis`
     * and the `by_*` sections respects them. Only `approved` timesheets
     * count — draft / submitted / rejected hours are not "real" yet.
     *
     * @param  array{
     *     employee_ids?: array<string>,
     *     client_ids?: array<string>,
     *     project_ids?: array<string>,
     *     project_kind_ids?: array<string>,
     *     service_ids?: array<string>,
     * }  $filters
     */
    public function timeTrackingReport(Carbon $from, Carbon $to, array $filters = []): array
    {
        // The reference tables (clients, services, project_kinds) used to
        // be free-text columns on `projects`. They're FKs now, but the
        // schema-hasTable guards keep this report functional against an
        // older snapshot of the DB during migrations.
        $hasClients = Schema::hasTable('clients');
        $hasServices = Schema::hasTable('services');
        $hasProjectKinds = Schema::hasTable('project_kinds');

        $fromDate = $from->copy()->startOfDay()->toDateString();
        $toDate = $to->copy()->endOfDay()->toDateString();

        // Single base query factory — every aggregation below clones it
        // so the joins / where clauses / filter conditions stay in one
        // place and can't drift between sections.
        $base = function () use ($fromDate, $toDate, $filters, $hasClients, $hasServices, $hasProjectKinds) {
            $q = DB::table('timesheet_entries as te')
                ->join('timesheets as t', 't.id', '=', 'te.timesheet_id')
                ->leftJoin('projects as p', 'p.id', '=', 'te.project_id')
                ->where('t.status', TimesheetStatus::Approved->value)
                ->whereBetween('te.work_date', [$fromDate, $toDate]);

            if ($hasClients) {
                $q->leftJoin('clients as c', 'c.id', '=', 'p.client_id');
            }
            if ($hasServices) {
                $q->leftJoin('services as s', 's.id', '=', 'p.service_id');
            }
            if ($hasProjectKinds) {
                $q->leftJoin('project_kinds as pk', 'pk.id', '=', 'p.project_kind_id');
            }

            // Optional dimensional filters. Each one narrows the rowset;
            // empty arrays are skipped so the user can clear a filter
            // without having to remove the key.
            if (! empty($filters['employee_ids'])) {
                $q->whereIn('t.employee_id', $filters['employee_ids']);
            }
            if (! empty($filters['client_ids']) && $hasClients) {
                $q->whereIn('p.client_id', $filters['client_ids']);
            }
            if (! empty($filters['project_ids'])) {
                $q->whereIn('te.project_id', $filters['project_ids']);
            }
            if (! empty($filters['project_kind_ids']) && $hasProjectKinds) {
                $q->whereIn('p.project_kind_id', $filters['project_kind_ids']);
            }
            if (! empty($filters['service_ids']) && $hasServices) {
                $q->whereIn('p.service_id', $filters['service_ids']);
            }

            return $q;
        };

        return [
            'range' => [
                'from' => $fromDate,
                'to' => $toDate,
            ],
            'kpis' => $this->kpis($base),
            'by_client' => $hasClients ? $this->byClient($base) : [],
            'by_project' => $this->byProject($base),
            'by_sector' => $hasProjectKinds ? $this->bySector($base) : [],
            'by_service' => $hasServices ? $this->byService($base) : [],
            'overtime_trend' => $this->overtimeTrend($base),
        ];
    }

    /**
     * Top-line numbers for the KPI cards.
     *
     * `billable_pct` is computed from billable / total hours, capped at
     * 100 and floored at 0 so a row with only overtime doesn't render
     * as NaN%.
     */
    private function kpis(callable $base): array
    {
        $totals = $base()
            ->selectRaw('COALESCE(SUM(te.hours), 0) as total_hours')
            ->selectRaw('COALESCE(SUM(te.overtime_hours), 0) as overtime_hours')
            ->selectRaw('COALESCE(SUM(CASE WHEN te.is_billable = 1 THEN te.hours ELSE 0 END), 0) as billable_hours')
            ->selectRaw('COALESCE(SUM(CASE WHEN te.is_billable = 0 THEN te.hours ELSE 0 END), 0) as non_billable_hours')
            ->selectRaw('COUNT(DISTINCT te.project_id) as distinct_projects')
            ->selectRaw('COUNT(DISTINCT t.employee_id) as distinct_employees')
            ->first();

        $totalHours = (float) ($totals->total_hours ?? 0);
        $billable = (float) ($totals->billable_hours ?? 0);
        $billablePct = $totalHours > 0 ? round(($billable / $totalHours) * 100, 1) : 0.0;

        return [
            'total_hours' => round($totalHours, 2),
            'overtime_hours' => round((float) ($totals->overtime_hours ?? 0), 2),
            'billable_hours' => round($billable, 2),
            'non_billable_hours' => round((float) ($totals->non_billable_hours ?? 0), 2),
            'billable_pct' => $billablePct,
            'distinct_projects' => (int) ($totals->distinct_projects ?? 0),
            'distinct_employees' => (int) ($totals->distinct_employees ?? 0),
        ];
    }

    /**
     * Hours grouped by client. `client_id` may be null for entries on
     * projects without a client — we surface those as "Unassigned" so
     * the chart still adds up to the KPI total.
     */
    private function byClient(callable $base): array
    {
        $rows = $base()
            ->select([
                'c.id as client_id',
                DB::raw("COALESCE(c.name_en, 'Unassigned') as client_name"),
                DB::raw('COALESCE(SUM(te.hours), 0) as hours'),
                DB::raw('COALESCE(SUM(te.overtime_hours), 0) as overtime'),
            ])
            ->groupBy('c.id', 'c.name_en')
            ->orderByDesc(DB::raw('SUM(te.hours)'))
            ->get();

        return $rows->map(fn ($row) => [
            'client_id' => $row->client_id,
            'client_name' => $row->client_name,
            'hours' => round((float) $row->hours, 2),
            'overtime' => round((float) $row->overtime, 2),
        ])->all();
    }

    private function byProject(callable $base): array
    {
        $rows = $base()
            ->select([
                'p.id as project_id',
                'p.code as project_code',
                DB::raw("COALESCE(p.name, 'Non-billable') as project_name"),
                DB::raw('COALESCE(SUM(te.hours), 0) as hours'),
                DB::raw('COALESCE(SUM(te.overtime_hours), 0) as overtime'),
            ])
            ->groupBy('p.id', 'p.code', 'p.name')
            ->orderByDesc(DB::raw('SUM(te.hours)'))
            ->get();

        return $rows->map(fn ($row) => [
            'project_id' => $row->project_id,
            'project_code' => $row->project_code,
            'project_name' => $row->project_name,
            'hours' => round((float) $row->hours, 2),
            'overtime' => round((float) $row->overtime, 2),
        ])->all();
    }

    private function bySector(callable $base): array
    {
        // ProjectKind uses a single `name` column (not the `name_en` /
        // `name_ar` pair Clients and Services use), so we read it
        // directly. `code` already lives on the row too, but the chart
        // shows the human label rather than the short letter.
        $rows = $base()
            ->select([
                'pk.id as project_kind_id',
                DB::raw("COALESCE(pk.name, 'Unassigned') as sector_name"),
                DB::raw('COALESCE(SUM(te.hours), 0) as hours'),
            ])
            ->groupBy('pk.id', 'pk.name')
            ->orderByDesc(DB::raw('SUM(te.hours)'))
            ->get();

        return $rows->map(fn ($row) => [
            'project_kind_id' => $row->project_kind_id,
            'sector_name' => $row->sector_name,
            'hours' => round((float) $row->hours, 2),
        ])->all();
    }

    private function byService(callable $base): array
    {
        $rows = $base()
            ->select([
                's.id as service_id',
                DB::raw("COALESCE(s.name_en, 'Unassigned') as service_name"),
                DB::raw('COALESCE(SUM(te.hours), 0) as hours'),
            ])
            ->groupBy('s.id', 's.name_en')
            ->orderByDesc(DB::raw('SUM(te.hours)'))
            ->get();

        return $rows->map(fn ($row) => [
            'service_id' => $row->service_id,
            'service_name' => $row->service_name,
            'hours' => round((float) $row->hours, 2),
        ])->all();
    }

    /**
     * Invoicing aggregation over a date range with optional filters.
     *
     * Hybrid data source: the `invoices` table powers the gross
     * "total invoicing" / "draft / not collected" numbers (per-status
     * sums of `total_minor_units`), while `project_payments` powers the
     * "collected" and "remaining" math so the report stays consistent
     * with the per-project `FinanceSummaryCard` semantics.
     *
     * Currency filter is required for invoice amounts to be comparable —
     * if the caller doesn't pass one, we default to the system default
     * currency (`is_default = true`) so the response is always single-
     * currency.
     *
     * @param  array{
     *     client_ids?: array<string>,
     *     project_ids?: array<string>,
     *     country_ids?: array<string>,
     *     service_ids?: array<string>,
     *     project_kind_ids?: array<string>,
     *     currency_id?: string|null,
     * }  $filters
     */
    public function invoicingReport(Carbon $from, Carbon $to, array $filters = []): array
    {
        $fromDate = $from->copy()->startOfDay()->toDateString();
        $toDate = $to->copy()->endOfDay()->toDateString();

        $currency = $this->resolveCurrency($filters['currency_id'] ?? null);

        // Filtered project id set — every KPI and exceedance list rolls
        // up over this set so a single filter change reshapes the whole
        // report consistently.
        $projectIds = $this->filteredProjectIds($filters);

        return [
            'range' => [
                'from' => $fromDate,
                'to' => $toDate,
            ],
            'currency' => $currency !== null ? [
                'id' => $currency->id,
                'code' => $currency->code,
                'symbol' => $currency->symbol,
                'decimals' => (int) $currency->decimals,
            ] : null,
            'kpis' => $this->invoicingKpis($projectIds, $currency?->id, $fromDate, $toDate),
            'exceeds_margin' => $this->projectsExceedingMargin($projectIds),
            'exceeds_contract' => $this->projectsExceedingContract($projectIds),
        ];
    }

    /**
     * Resolves the currency for the report. Falls back to the system
     * default when the caller doesn't pass `currency_id` so invoice
     * amounts always carry an explicit currency in the response.
     */
    private function resolveCurrency(?string $currencyId): ?Currency
    {
        if (! Schema::hasTable('currencies')) {
            return null;
        }

        if ($currencyId !== null) {
            return Currency::query()->find($currencyId);
        }

        return Currency::query()->where('is_default', true)->first()
            ?? Currency::query()->where('is_active', true)->orderBy('code')->first();
    }

    /**
     * Returns the project ids that match the filter set. Returning an
     * array (rather than a query) lets the various KPI sub-queries reuse
     * it without re-running joins, and keeps the SQL flat.
     *
     * @return array<string>
     */
    private function filteredProjectIds(array $filters): array
    {
        $q = DB::table('projects')->whereNull('deleted_at');

        if (! empty($filters['client_ids'])) {
            $q->whereIn('client_id', $filters['client_ids']);
        }
        if (! empty($filters['project_ids'])) {
            $q->whereIn('id', $filters['project_ids']);
        }
        if (! empty($filters['country_ids'])) {
            $q->whereIn('country_id', $filters['country_ids']);
        }
        if (! empty($filters['service_ids'])) {
            $q->whereIn('service_id', $filters['service_ids']);
        }
        if (! empty($filters['project_kind_ids'])) {
            $q->whereIn('project_kind_id', $filters['project_kind_ids']);
        }

        return $q->pluck('id')->all();
    }

    /**
     * KPI block for the invoicing report.
     *
     * - Projects value, WIP project + client counts come from `projects`
     *   directly (filter-set scoped).
     * - Collected / Remaining come from `project_payments` (date-bound
     *   on `paid_on`) so the math matches `ProjectPaymentService::summarize()`.
     * - Total invoicing / Draft come from `invoices` filtered by status
     *   and `invoice_date` within the range, scoped to the selected
     *   currency so amounts stay comparable.
     *
     * @param  array<string>  $projectIds
     */
    private function invoicingKpis(array $projectIds, ?string $currencyId, string $fromDate, string $toDate): array
    {
        $hasInvoices = Schema::hasTable('invoices');
        $hasPayments = Schema::hasTable('project_payments');

        // ---- Projects value (sum of contract prices on filtered set) ----
        $projectsValue = empty($projectIds) ? 0 : (int) DB::table('projects')
            ->whereIn('id', $projectIds)
            ->sum('contract_price_piasters');

        // ---- WIP projects + clients (active = non-terminal status) ----
        // "Active" is now expressed as a non-terminal linked status. An empty
        // filtered set means "no projects match" (0), NOT "no filter = all" —
        // consistent with `projectsValue` above; a zero-match filter (e.g. a
        // scoped accountant with no projects, FEAT-011) must report zero, never
        // the whole company.
        $wipProjects = 0;
        $wipClients = 0;
        if (! empty($projectIds)) {
            $wipQuery = DB::table('projects')
                ->join('project_statuses', 'project_statuses.id', '=', 'projects.project_status_id')
                ->where('project_statuses.is_terminal', false)
                ->whereNull('projects.deleted_at')
                ->whereIn('projects.id', $projectIds);
            $wipProjects = (clone $wipQuery)->count();
            $wipClients = (clone $wipQuery)->whereNotNull('projects.client_id')->distinct()->count('projects.client_id');
        }

        // ---- Collected / Remaining via project_payments (matches FinanceSummaryCard) ----
        $totalCollected = 0;
        $totalRemaining = 0;
        if ($hasPayments && ! empty($projectIds)) {
            $totalCollected = (int) DB::table('project_payments')
                ->whereIn('project_id', $projectIds)
                ->where('collected', true)
                ->whereBetween('paid_on', [$fromDate, $toDate])
                ->whereNull('deleted_at')
                ->sum('amount_piasters');

            // Per-project remaining: max(0, contract - lifetime-collected). We use
            // lifetime collected (no date filter) here because "remaining" is a
            // cumulative state, not a window — date-bounding it would falsely
            // inflate remaining for projects collected outside the window.
            $perProjectCollected = DB::table('project_payments')
                ->whereIn('project_id', $projectIds)
                ->where('collected', true)
                ->whereNull('deleted_at')
                ->selectRaw('project_id, COALESCE(SUM(amount_piasters), 0) as paid')
                ->groupBy('project_id')
                ->pluck('paid', 'project_id');

            $contracts = DB::table('projects')
                ->whereIn('id', $projectIds)
                ->pluck('contract_price_piasters', 'id');

            foreach ($contracts as $pid => $contract) {
                $contract = (int) ($contract ?? 0);
                $paid = (int) ($perProjectCollected[$pid] ?? 0);
                $totalRemaining += max(0, $contract - $paid);
            }
        }

        // ---- Invoice totals by status, currency-scoped ----
        $totalInvoicing = 0;
        $draftTotal = 0;
        if ($hasInvoices && $currencyId !== null && ! empty($projectIds)) {
            $invoiceBase = DB::table('invoices')
                ->whereIn('project_id', $projectIds)
                ->where('currency_id', $currencyId)
                ->whereBetween('invoice_date', [$fromDate, $toDate])
                ->whereNull('deleted_at');

            $totalInvoicing = (int) (clone $invoiceBase)
                ->whereIn('status', [
                    InvoiceStatus::Draft->value,
                    InvoiceStatus::Sent->value,
                    InvoiceStatus::Paid->value,
                ])
                ->sum('total_minor_units');

            $draftTotal = (int) (clone $invoiceBase)
                ->where('status', InvoiceStatus::Draft->value)
                ->sum('total_minor_units');
        }

        return [
            'projects_value_total' => $projectsValue,
            'wip_projects_count' => $wipProjects,
            'wip_clients_count' => $wipClients,
            'total_collected' => $totalCollected,
            'total_remaining' => $totalRemaining,
            'total_not_collected_drafts' => $draftTotal,
            'total_invoicing' => $totalInvoicing,
        ];
    }

    /**
     * Projects whose actual cost has reached or passed margin price.
     *
     * Mirrors the cost computation in `ProjectMetricsService::computeForProject()`
     * so both lists agree: regular hours × rate + overtime × rate × multiplier.
     *
     * @param  array<string>  $projectIds
     */
    private function projectsExceedingMargin(array $projectIds): array
    {
        return $this->projectsExceedingThreshold($projectIds, 'margin_price_piasters');
    }

    /**
     * Projects whose actual cost has reached or passed contract price.
     *
     * @param  array<string>  $projectIds
     */
    private function projectsExceedingContract(array $projectIds): array
    {
        return $this->projectsExceedingThreshold($projectIds, 'contract_price_piasters');
    }

    /**
     * Shared driver for both exceedance lists. Returns up to 100 rows
     * sorted by % over descending.
     *
     * @param  array<string>  $projectIds
     */
    private function projectsExceedingThreshold(array $projectIds, string $thresholdColumn): array
    {
        if (empty($projectIds)) {
            return [];
        }

        $multiplier = $this->overtimeMultiplier();

        // Per-project actual cost, computed via per-employee aggregation
        // so each employee's hours hit their own hourly rate. Single
        // grouped query keeps it O(1) regardless of project count.
        $rows = DB::table('timesheet_entries as te')
            ->join('timesheets as t', 't.id', '=', 'te.timesheet_id')
            ->join('employees as e', 'e.id', '=', 't.employee_id')
            ->whereIn('te.project_id', $projectIds)
            ->where('t.status', TimesheetStatus::Approved->value)
            ->select([
                'te.project_id',
                'e.id as employee_id',
                'e.hourly_rate_piasters',
                DB::raw('COALESCE(SUM(te.hours), 0) as regular_hours'),
                DB::raw('COALESCE(SUM(te.overtime_hours), 0) as overtime_hours'),
            ])
            ->groupBy('te.project_id', 'e.id', 'e.hourly_rate_piasters')
            ->get();

        $costs = [];
        foreach ($rows as $row) {
            $rate = (int) ($row->hourly_rate_piasters ?? 0);
            $cost = (int) round((float) $row->regular_hours * $rate);
            $cost += (int) round((float) $row->overtime_hours * $rate * $multiplier);
            $costs[$row->project_id] = ($costs[$row->project_id] ?? 0) + $cost;
        }

        $projects = DB::table('projects')
            ->whereIn('id', $projectIds)
            ->whereNotNull($thresholdColumn)
            ->where($thresholdColumn, '>', 0)
            ->select(['id', 'code', 'name', $thresholdColumn])
            ->get();

        $result = [];
        foreach ($projects as $project) {
            $threshold = (int) $project->{$thresholdColumn};
            $cost = (int) ($costs[$project->id] ?? 0);
            if ($cost < $threshold) {
                continue;
            }
            $pct = round(($cost / $threshold) * 100, 2);
            $result[] = [
                'project_id' => $project->id,
                'code' => $project->code,
                'name' => $project->name,
                'threshold_piasters' => $threshold,
                'actual_cost_piasters' => $cost,
                'pct' => $pct,
            ];
        }

        usort($result, fn ($a, $b) => $b['pct'] <=> $a['pct']);

        return array_slice($result, 0, 100);
    }

    /**
     * Reads the current overtime multiplier from `work_rules`. Falls
     * back to 1.5 (the spec default) if the row is missing — consistent
     * with `WorkRuleService::current()` self-healing behaviour.
     */
    private function overtimeMultiplier(): float
    {
        if (! Schema::hasTable('work_rules')) {
            return 1.5;
        }

        $value = DB::table('work_rules')->value('overtime_multiplier');

        return $value !== null ? (float) $value : 1.5;
    }

    /**
     * Regular vs overtime hours, bucketed by calendar month within the
     * selected range. Returned in chronological order so the line chart
     * renders left-to-right without further sorting on the client.
     */
    private function overtimeTrend(callable $base): array
    {
        $rows = $base()
            ->select([
                DB::raw("DATE_FORMAT(te.work_date, '%Y-%m') as month"),
                DB::raw('COALESCE(SUM(te.hours), 0) as regular'),
                DB::raw('COALESCE(SUM(te.overtime_hours), 0) as overtime'),
            ])
            ->groupBy(DB::raw("DATE_FORMAT(te.work_date, '%Y-%m')"))
            ->orderBy('month')
            ->get();

        return $rows->map(fn ($row) => [
            'month' => $row->month,
            'regular' => round((float) $row->regular, 2),
            'overtime' => round((float) $row->overtime, 2),
        ])->all();
    }
}
