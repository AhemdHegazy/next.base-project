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
    public function __construct(
        private readonly MonthlyCompensationService $compensation,
    ) {
    }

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
                ->whereColumn('te.work_date', '<=', 't.approved_through')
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
                $serviceIds = $filters['service_ids'];
                $q->where(function ($inner) use ($serviceIds): void {
                    $inner->whereIn('p.service_id', $serviceIds)
                        ->orWhereExists(function ($exists) use ($serviceIds): void {
                            $exists->selectRaw('1')
                                ->from('project_service as ps')
                                ->whereColumn('ps.project_id', 'p.id')
                                ->whereIn('ps.service_id', $serviceIds);
                        });
                });
            }

            return $q;
        };

        return [
            'range' => [
                'from' => $fromDate,
                'to' => $toDate,
            ],
            'kpis' => $this->kpis($base, $from, $to),
            'active_projects' => $this->activeProjects($base),
            'active_employees' => $this->activeEmployees($base),
            'by_client' => $hasClients ? $this->byClient($base, $from, $to) : [],
            'by_project' => $this->byProject($base, $from, $to),
            'by_sector' => $hasProjectKinds ? $this->bySector($base) : [],
            'by_service' => $hasServices ? $this->byService($base) : [],
            'overtime_trend' => $this->overtimeTrend($base, $from, $to),
        ];
    }

    private function classifiedSplits(callable $base, Carbon $from, Carbon $to): array
    {
        $entryIds = $base()->pluck('te.id')->all();

        return $this->compensation->classifiedSplitsForEntryIds(
            $from->copy()->startOfDay(),
            $to->copy()->endOfDay(),
            $entryIds,
        );
    }

    /**
     * Top-line numbers for the KPI cards.
     *
     * `billable_pct` is computed from billable / total hours, capped at
     * 100 and floored at 0 so a row with only overtime doesn't render
     * as NaN%.
     */
    private function kpis(callable $base, Carbon $from, Carbon $to): array
    {
        $splits = $this->classifiedSplits($base, $from, $to);

        $totalHours = 0.0;
        $overtimeHours = 0.0;
        $billable = 0.0;
        $nonBillable = 0.0;

        foreach ($splits as $split) {
            $totalHours += $split['total_hours'];
            $overtimeHours += $split['overtime_hours'];
            if ($split['is_billable']) {
                $billable += $split['total_hours'];
            } else {
                $nonBillable += $split['total_hours'];
            }
        }

        $totals = $base()
            ->selectRaw('COUNT(DISTINCT te.project_id) as distinct_projects')
            ->selectRaw('COUNT(DISTINCT t.employee_id) as distinct_employees')
            ->first();

        $billablePct = $totalHours > 0 ? round(($billable / $totalHours) * 100, 1) : 0.0;

        return [
            'total_hours' => round($totalHours, 2),
            'overtime_hours' => round($overtimeHours, 2),
            'billable_hours' => round($billable, 2),
            'non_billable_hours' => round($nonBillable, 2),
            'billable_pct' => $billablePct,
            'distinct_projects' => (int) ($totals->distinct_projects ?? 0),
            'distinct_employees' => (int) ($totals->distinct_employees ?? 0),
        ];
    }

    /**
     * Projects that contributed approved hours in the current filter
     * set. Same grain as `kpis.distinct_projects` (null `project_id`
     * non-billable rows are excluded).
     *
     * @return list<array{id: string, label: string}>
     */
    private function activeProjects(callable $base): array
    {
        $rows = $base()
            ->whereNotNull('te.project_id')
            ->select([
                'p.id as project_id',
                'p.code as project_code',
                'p.name as project_name',
            ])
            ->groupBy('p.id', 'p.code', 'p.name')
            ->orderBy('p.name')
            ->get();

        return $rows->map(fn ($row) => [
            'id' => $row->project_id,
            'label' => $row->project_code
                ? "{$row->project_code} — {$row->project_name}"
                : (string) $row->project_name,
        ])->all();
    }

    /**
     * Employees who have an approved timesheet entry in the current
     * filter set. Same grain as `kpis.distinct_employees`.
     *
     * @return list<array{id: string, label: string}>
     */
    private function activeEmployees(callable $base): array
    {
        $rows = $base()
            ->join('employees as e', 'e.id', '=', 't.employee_id')
            ->select([
                'e.id as employee_id',
                'e.full_name_en as employee_name',
            ])
            ->groupBy('e.id', 'e.full_name_en')
            ->orderBy('e.full_name_en')
            ->get();

        return $rows->map(fn ($row) => [
            'id' => $row->employee_id,
            'label' => (string) $row->employee_name,
        ])->all();
    }

    /**
     * Hours grouped by client. `client_id` may be null for entries on
     * projects without a client — we surface those as "Unassigned" so
     * the chart still adds up to the KPI total.
     */
    private function byClient(callable $base, Carbon $from, Carbon $to): array
    {
        $splits = $this->classifiedSplits($base, $from, $to);
        $grouped = [];

        foreach ($splits as $split) {
            $key = $split['client_id'] ?? '__none__';
            if (! isset($grouped[$key])) {
                $grouped[$key] = [
                    'client_id' => $split['client_id'],
                    'client_name' => $split['client_id'] ? null : 'Unassigned',
                    'hours' => 0.0,
                    'overtime' => 0.0,
                ];
            }
            $grouped[$key]['hours'] += $split['total_hours'];
            $grouped[$key]['overtime'] += $split['overtime_hours'];
        }

        if ($grouped !== []) {
            $clientIds = array_filter(array_keys($grouped), fn ($k) => $k !== '__none__');
            if ($clientIds !== []) {
                $names = DB::table('clients')->whereIn('id', $clientIds)->pluck('name_en', 'id');
                foreach ($grouped as $key => &$row) {
                    if ($key !== '__none__' && isset($names[$key])) {
                        $row['client_name'] = $names[$key];
                    }
                }
                unset($row);
            }
        }

        $rows = collect($grouped)
            ->sortByDesc('hours')
            ->values();

        return $rows->map(fn ($row) => [
            'client_id' => $row['client_id'],
            'client_name' => $row['client_name'] ?? 'Unassigned',
            'hours' => round((float) $row['hours'], 2),
            'overtime' => round((float) $row['overtime'], 2),
        ])->all();
    }

    private function byProject(callable $base, Carbon $from, Carbon $to): array
    {
        $splits = $this->classifiedSplits($base, $from, $to);
        $grouped = [];

        foreach ($splits as $split) {
            $key = $split['project_id'] ?? '__none__';
            if (! isset($grouped[$key])) {
                $grouped[$key] = [
                    'project_id' => $split['project_id'],
                    'project_code' => null,
                    'project_name' => $split['project_id'] ? null : 'Non-billable',
                    'hours' => 0.0,
                    'overtime' => 0.0,
                ];
            }
            $grouped[$key]['hours'] += $split['total_hours'];
            $grouped[$key]['overtime'] += $split['overtime_hours'];
        }

        if ($grouped !== []) {
            $projectIds = array_filter(array_keys($grouped), fn ($k) => $k !== '__none__');
            if ($projectIds !== []) {
                $projects = DB::table('projects')->whereIn('id', $projectIds)->get(['id', 'code', 'name']);
                foreach ($projects as $project) {
                    if (isset($grouped[$project->id])) {
                        $grouped[$project->id]['project_code'] = $project->code;
                        $grouped[$project->id]['project_name'] = $project->name;
                    }
                }
            }
        }

        return collect($grouped)
            ->sortByDesc('hours')
            ->values()
            ->map(fn ($row) => [
                'project_id' => $row['project_id'],
                'project_code' => $row['project_code'],
                'project_name' => $row['project_name'] ?? 'Non-billable',
                'hours' => round((float) $row['hours'], 2),
                'overtime' => round((float) $row['overtime'], 2),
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
     * Paginated drill-down records for one invoicing KPI.
     *
     * The same filtered project id set and KPI calculator used by
     * `invoicingReport()` are reused here so card totals and detail rows
     * cannot drift when filters change.
     */
    public function invoicingReportDetails(
        Carbon $from,
        Carbon $to,
        array $filters,
        string $metric,
        int $perPage = 25,
        int $page = 1,
        ?string $search = null,
        ?string $sortBy = null,
        string $sortDirection = 'desc',
    ): array {
        $fromDate = $from->copy()->startOfDay()->toDateString();
        $toDate = $to->copy()->endOfDay()->toDateString();
        $currency = $this->resolveCurrency($filters['currency_id'] ?? null);
        $projectIds = $this->filteredProjectIds($filters);
        $kpis = $this->invoicingKpis($projectIds, $currency?->id, $fromDate, $toDate);

        $query = $this->invoicingMetricDetailsQuery($metric, $projectIds, $currency?->id, $fromDate, $toDate);
        if ($search !== null && trim($search) !== '') {
            $this->applyInvoicingDetailsSearch($query, $metric, trim($search));
        }
        $this->applyInvoicingDetailsSort($query, $metric, $sortBy, $sortDirection);

        $paginator = $query->paginate($perPage, ['*'], 'page', $page);

        return [
            'metric' => $metric,
            'label' => $this->invoicingMetricLabel($metric),
            'currency' => $currency !== null ? [
                'id' => $currency->id,
                'code' => $currency->code,
                'symbol' => $currency->symbol,
                'decimals' => (int) $currency->decimals,
            ] : null,
            'summary' => [
                'total_amount' => $this->invoicingMetricTotal($metric, $kpis),
                'records_count' => $paginator->total(),
                // WIP clients has a client-grained card total but project-grained
                // rows, so surface both counts explicitly. The modal shows
                // "Selected clients" vs "Matching projects" so the row count is
                // never mislabelled as the client count. Null for other metrics
                // where row count and card total share the same grain.
                'unique_clients' => $metric === 'wip_clients' ? (int) $kpis['wip_clients_count'] : null,
                'project_records' => $metric === 'wip_clients' ? $paginator->total() : null,
            ],
            'records' => collect($paginator->items())
                ->map(fn ($row) => $this->shapeInvoicingDetailRecord($row))
                ->values()
                ->all(),
            'pagination' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ];
    }

    /**
     * @param  array<string>  $projectIds
     */
    private function invoicingMetricDetailsQuery(
        string $metric,
        array $projectIds,
        ?string $currencyId,
        string $fromDate,
        string $toDate,
    ) {
        return match ($metric) {
            'projects_value' => $this->projectFinancialDetailsQuery($projectIds, $currencyId, $fromDate, $toDate, false),
            'wip_projects' => $this->projectFinancialDetailsQuery($projectIds, $currencyId, $fromDate, $toDate, true),
            'wip_clients' => $this->wipClientDetailsQuery($projectIds, $currencyId, $fromDate, $toDate),
            'total_collected' => $this->projectFinancialDetailsQuery($projectIds, $currencyId, $fromDate, $toDate, false)
                ->whereRaw('GREATEST(COALESCE(pay.period_collected, 0), COALESCE(period_paid_inv.paid_invoice_total, 0)) > 0'),
            'total_remaining' => $this->projectFinancialDetailsQuery($projectIds, $currencyId, $fromDate, $toDate, false)
                ->whereRaw(
                    'GREATEST(COALESCE(p.contract_price_piasters, 0) - GREATEST(COALESCE(pay.lifetime_collected, 0), COALESCE(inv.paid_invoice_total, 0)), 0) > 0'
                ),
            'drafts_not_collected' => $this->invoiceMetricDetailsQuery(
                $projectIds,
                $currencyId,
                $fromDate,
                $toDate,
                [InvoiceStatus::Draft->value],
            ),
            'total_invoicing' => $this->invoiceMetricDetailsQuery(
                $projectIds,
                $currencyId,
                $fromDate,
                $toDate,
                [InvoiceStatus::Draft->value, InvoiceStatus::Sent->value, InvoiceStatus::Paid->value],
            ),
        };
    }

    /**
     * @param  array<string>  $projectIds
     * @param  array<string>  $statuses
     */
    private function invoiceMetricDetailsQuery(
        array $projectIds,
        ?string $currencyId,
        string $fromDate,
        string $toDate,
        array $statuses,
    ) {
        $paidSubquery = DB::table('project_payments')
            ->where('collected', true)
            ->whereNull('deleted_at')
            ->whereNotNull('invoice_id')
            ->selectRaw('invoice_id, COALESCE(SUM(amount_piasters), 0) as paid')
            ->groupBy('invoice_id');

        $q = DB::table('invoices as i')
            ->join('projects as p', 'p.id', '=', 'i.project_id')
            ->leftJoin('clients as c', 'c.id', '=', 'i.client_id')
            ->leftJoin('project_kinds as pk', 'pk.id', '=', 'p.project_kind_id')
            ->leftJoinSub($paidSubquery, 'paid', 'paid.invoice_id', '=', 'i.id')
            ->whereIn('i.project_id', $projectIds)
            ->whereIn('i.status', $statuses)
            ->whereBetween('i.invoice_date', [$fromDate, $toDate])
            ->whereNull('i.deleted_at')
            ->whereNull('p.deleted_at')
            ->select([
                DB::raw("'invoice' as record_type"),
                'i.id as invoice_id',
                'i.invoice_number',
                'i.subject as invoice_subject',
                'i.status',
                'i.invoice_date',
                'i.total_minor_units as invoice_amount',
                DB::raw(
                    "CASE WHEN i.status = '".InvoiceStatus::Paid->value."' ".
                    'THEN GREATEST(i.total_minor_units, COALESCE(paid.paid, 0)) '.
                    'ELSE COALESCE(paid.paid, 0) END as collected_amount'
                ),
                DB::raw(
                    "CASE WHEN i.status = '".InvoiceStatus::Paid->value."' THEN 0 ".
                    'ELSE GREATEST(i.total_minor_units - COALESCE(paid.paid, 0), 0) END as remaining_amount'
                ),
                'i.currency_id',
                'c.id as client_id',
                'c.name_en as client_name',
                'p.id as project_id',
                'p.code as project_code',
                'p.name as project_name',
                'pk.id as sector_id',
                'pk.name as sector_name',
            ]);

        if ($currencyId !== null) {
            $q->where('i.currency_id', $currencyId);
        } else {
            $q->whereRaw('1 = 0');
        }

        return $q;
    }

    /**
     * @param  array<string>  $projectIds
     */
    private function projectFinancialDetailsQuery(
        array $projectIds,
        ?string $currencyId,
        string $fromDate,
        string $toDate,
        bool $wipOnly,
    )
    {
        // Lifetime invoice totals so the popup shows the project's real
        // invoiced figure, not only invoices inside the reporting window.
        $invoiceTotals = $this->invoiceTotalsByProjectSubquery($currencyId, null, null);
        $periodPaidInvoices = $this->paidInvoiceTotalsByProjectSubquery($currencyId, $fromDate, $toDate);
        $paymentTotals = $this->paymentTotalsByProjectSubquery($fromDate, $toDate);
        $q = $this->projectBaseDetailsQuery($projectIds);

        if ($wipOnly) {
            $q->join('project_statuses as ps', 'ps.id', '=', 'p.project_status_id')
                ->where('ps.is_terminal', false);
        } else {
            $q->leftJoin('project_statuses as ps', 'ps.id', '=', 'p.project_status_id');
        }

        return $q
            ->leftJoinSub($invoiceTotals, 'inv', 'inv.project_id', '=', 'p.id')
            ->leftJoinSub($periodPaidInvoices, 'period_paid_inv', 'period_paid_inv.project_id', '=', 'p.id')
            ->leftJoinSub($paymentTotals, 'pay', 'pay.project_id', '=', 'p.id')
            ->select([
            DB::raw("'project' as record_type"),
            DB::raw('NULL as invoice_id'),
            DB::raw('NULL as invoice_number'),
            DB::raw('NULL as invoice_subject'),
            'ps.name as status',
            DB::raw('NULL as invoice_date'),
            DB::raw('COALESCE(p.contract_price_piasters, 0) as invoice_amount'),
            DB::raw('GREATEST(COALESCE(pay.lifetime_collected, 0), COALESCE(inv.paid_invoice_total, 0)) as collected_amount'),
            DB::raw('GREATEST(COALESCE(p.contract_price_piasters, 0) - GREATEST(COALESCE(pay.lifetime_collected, 0), COALESCE(inv.paid_invoice_total, 0)), 0) as remaining_amount'),
            DB::raw('NULL as currency_id'),
            'c.id as client_id',
            'c.name_en as client_name',
            'p.id as project_id',
            'p.code as project_code',
            'p.name as project_name',
            'pk.id as sector_id',
            'pk.name as sector_name',
            DB::raw('COALESCE(p.contract_price_piasters, 0) as contract_value'),
            DB::raw('COALESCE(inv.total_invoiced, 0) as total_invoiced'),
            DB::raw('COALESCE(inv.draft_invoice_total, 0) as draft_invoice_total'),
            DB::raw('COALESCE(inv.invoice_count, 0) as invoice_count'),
            DB::raw('COALESCE(pay.payment_count, 0) as payment_count'),
            DB::raw("CASE WHEN COALESCE(inv.invoice_count, 0) = 0 THEN 'no_invoices' ELSE 'has_invoices' END as invoice_state"),
        ]);
    }

    /**
     * WIP clients drill-down — one row per qualifying WIP *project* that has
     * a client, NOT one aggregated row per client.
     *
     * The KPI card ("WIP clients") stays a DISTINCT client count (see
     * `invoicingKpis()`); the drill-down shows the projects behind that
     * count, so a client with N WIP projects yields N rows here while still
     * being counted once on the card. This reuses the exact project-grain
     * query that powers "WIP projects" and simply narrows it to projects
     * that have a client — "WIP clients" is definitionally "WIP projects
     * with a client". Grouping by client (the old grain) forced
     * project/code/sector to NULL, which rendered as "—" in the modal.
     *
     * @param  array<string>  $projectIds
     */
    private function wipClientDetailsQuery(array $projectIds, ?string $currencyId, string $fromDate, string $toDate)
    {
        return $this->projectFinancialDetailsQuery($projectIds, $currencyId, $fromDate, $toDate, true)
            ->whereNotNull('p.client_id');
    }

    private function invoiceTotalsByProjectSubquery(?string $currencyId, ?string $fromDate, ?string $toDate)
    {
        $q = DB::table('invoices')
            ->whereNull('deleted_at')
            ->selectRaw(
                'project_id,
                COALESCE(SUM(CASE WHEN status IN (?, ?, ?) THEN total_minor_units ELSE 0 END), 0) as total_invoiced,
                COALESCE(SUM(CASE WHEN status = ? THEN total_minor_units ELSE 0 END), 0) as draft_invoice_total,
                COALESCE(SUM(CASE WHEN status = ? THEN total_minor_units ELSE 0 END), 0) as paid_invoice_total,
                COALESCE(SUM(CASE WHEN status IN (?, ?, ?) THEN 1 ELSE 0 END), 0) as invoice_count',
                [
                    InvoiceStatus::Draft->value,
                    InvoiceStatus::Sent->value,
                    InvoiceStatus::Paid->value,
                    InvoiceStatus::Draft->value,
                    InvoiceStatus::Paid->value,
                    InvoiceStatus::Draft->value,
                    InvoiceStatus::Sent->value,
                    InvoiceStatus::Paid->value,
                ],
            )
            ->groupBy('project_id');

        if ($fromDate !== null && $toDate !== null) {
            $q->whereBetween('invoice_date', [$fromDate, $toDate]);
        }

        if ($currencyId !== null) {
            $q->where('currency_id', $currencyId);
        }

        return $q;
    }

    private function paidInvoiceTotalsByProjectSubquery(?string $currencyId, ?string $fromDate, ?string $toDate)
    {
        $q = DB::table('invoices')
            ->whereNull('deleted_at')
            ->where('status', InvoiceStatus::Paid->value)
            ->selectRaw('project_id, COALESCE(SUM(total_minor_units), 0) as paid_invoice_total')
            ->groupBy('project_id');

        if ($fromDate !== null && $toDate !== null) {
            $q->whereBetween('invoice_date', [$fromDate, $toDate]);
        }

        if ($currencyId !== null) {
            $q->where('currency_id', $currencyId);
        }

        return $q;
    }

    private function paymentTotalsByProjectSubquery(string $fromDate, string $toDate)
    {
        return DB::table('project_payments')
            ->where('collected', true)
            ->whereNull('deleted_at')
            ->selectRaw(
                'project_id,
                COALESCE(SUM(CASE WHEN paid_on BETWEEN ? AND ? THEN amount_piasters ELSE 0 END), 0) as period_collected,
                COALESCE(SUM(amount_piasters), 0) as lifetime_collected,
                COALESCE(SUM(CASE WHEN paid_on BETWEEN ? AND ? THEN 1 ELSE 0 END), 0) as payment_count',
                [$fromDate, $toDate, $fromDate, $toDate],
            )
            ->groupBy('project_id');
    }

    /**
     * @param  array<string>  $projectIds
     */
    private function projectBaseDetailsQuery(array $projectIds)
    {
        return DB::table('projects as p')
            ->leftJoin('clients as c', 'c.id', '=', 'p.client_id')
            ->leftJoin('project_kinds as pk', 'pk.id', '=', 'p.project_kind_id')
            ->whereIn('p.id', $projectIds)
            ->whereNull('p.deleted_at');
    }

    private function applyInvoicingDetailsSearch($query, string $metric, string $search): void
    {
        $like = '%'.$search.'%';

        // `wip_clients` is now project-grained (like `wip_projects`), so it
        // falls through to the default client/project/code search below.
        $query->where(function ($inner) use ($like, $metric): void {
            if (in_array($metric, ['drafts_not_collected', 'total_invoicing'], true)) {
                $inner->where('i.invoice_number', 'like', $like)
                    ->orWhere('i.subject', 'like', $like)
                    ->orWhere('c.name_en', 'like', $like)
                    ->orWhere('p.name', 'like', $like)
                    ->orWhere('p.code', 'like', $like);

                return;
            }

            $inner->where('c.name_en', 'like', $like)
                ->orWhere('p.name', 'like', $like)
                ->orWhere('p.code', 'like', $like);
        });
    }

    private function applyInvoicingDetailsSort($query, string $metric, ?string $sortBy, string $sortDirection): void
    {
        $direction = strtolower($sortDirection) === 'asc' ? 'asc' : 'desc';
        $columns = [
            'invoice_date' => 'invoice_date',
            'invoice_number' => 'invoice_number',
            'client_name' => 'client_name',
            'project_name' => 'project_name',
            'invoice_amount' => 'invoice_amount',
            'contract_value' => 'contract_value',
            'collected_amount' => 'collected_amount',
            'remaining_amount' => 'remaining_amount',
            'status' => 'status',
        ];

        $column = $columns[$sortBy ?? ''] ?? match ($metric) {
            'projects_value' => 'contract_value',
            'wip_projects', 'wip_clients', 'total_collected', 'total_remaining' => 'project_name',
            default => 'invoice_date',
        };

        $query->orderBy($column, $direction);
        if ($column !== 'project_name') {
            $query->orderBy('project_name');
        }
    }

    private function shapeInvoicingDetailRecord($row): array
    {
        return [
            'record_type' => $row->record_type,
            'invoice' => $row->invoice_id ? [
                'id' => $row->invoice_id,
                'uuid' => $row->invoice_id,
                'number' => $row->invoice_number,
                'subject' => $row->invoice_subject,
                'status' => $row->status,
                'invoice_date' => $row->invoice_date,
                'amount' => (int) ($row->invoice_amount ?? 0),
                'collected_amount' => (int) ($row->collected_amount ?? 0),
                'remaining_amount' => (int) ($row->remaining_amount ?? 0),
                'currency_id' => $row->currency_id,
            ] : null,
            'client' => [
                'id' => $row->client_id,
                'name' => $row->client_name,
            ],
            'project' => $row->project_id ? [
                'id' => $row->project_id,
                'uuid' => $row->project_id,
                'name' => $row->project_name,
                'code' => $row->project_code,
                'status' => $row->status,
            ] : null,
            'sector' => $row->sector_id ? [
                'id' => $row->sector_id,
                'name' => $row->sector_name,
            ] : null,
            'financials' => [
                'contract_value' => (int) ($row->contract_value ?? $row->invoice_amount ?? 0),
                'total_invoiced' => (int) ($row->total_invoiced ?? $row->invoice_amount ?? 0),
                'total_collected' => (int) ($row->collected_amount ?? 0),
                'total_remaining' => (int) ($row->remaining_amount ?? 0),
                'draft_invoice_total' => (int) ($row->draft_invoice_total ?? 0),
                'invoice_count' => (int) ($row->invoice_count ?? ($row->invoice_id ? 1 : 0)),
                'payment_count' => (int) ($row->payment_count ?? 0),
            ],
            'invoice_state' => $row->invoice_state ?? ($row->invoice_id ? 'has_invoices' : 'no_invoices'),
            'amounts' => [
                'invoice_amount' => (int) ($row->invoice_amount ?? 0),
                'collected_amount' => (int) ($row->collected_amount ?? 0),
                'remaining_amount' => (int) ($row->remaining_amount ?? 0),
            ],
        ];
    }

    private function invoicingMetricLabel(string $metric): string
    {
        return match ($metric) {
            'projects_value' => 'Projects value',
            'wip_projects' => 'WIP projects',
            'wip_clients' => 'WIP clients',
            'total_collected' => 'Total collected',
            'total_remaining' => 'Total remaining',
            'drafts_not_collected' => 'Drafts (not collected)',
            'total_invoicing' => 'Total invoicing',
        };
    }

    private function invoicingMetricTotal(string $metric, array $kpis): int
    {
        return (int) match ($metric) {
            'projects_value' => $kpis['projects_value_total'],
            'wip_projects' => $kpis['wip_projects_count'],
            'wip_clients' => $kpis['wip_clients_count'],
            'total_collected' => $kpis['total_collected'],
            'total_remaining' => $kpis['total_remaining'],
            'drafts_not_collected' => $kpis['total_not_collected_drafts'],
            'total_invoicing' => $kpis['total_invoicing'],
        };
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
            $serviceIds = $filters['service_ids'];
            $q->where(function ($inner) use ($serviceIds): void {
                $inner->whereIn('service_id', $serviceIds)
                    ->orWhereExists(function ($exists) use ($serviceIds): void {
                        $exists->selectRaw('1')
                            ->from('project_service as ps')
                            ->whereColumn('ps.project_id', 'projects.id')
                            ->whereIn('ps.service_id', $serviceIds);
                    });
            });
        }
        if (! empty($filters['project_kind_ids'])) {
            $q->whereIn('project_kind_id', $filters['project_kind_ids']);
        }

        return array_values(array_unique($q->pluck('id')->all()));
    }

    /**
     * KPI block for the invoicing report.
     *
     * - Projects value, WIP project + client counts come from `projects`
     *   directly (filter-set scoped).
     * - Collected / Remaining use the greater of collected payments and
     *   paid-invoice totals so marking an invoice Paid is visible even
     *   when no `project_payments` row was recorded. Payments still win
     *   when they exceed the paid-invoice total (overpayment).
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

        // ---- Collected / Remaining: payments vs paid invoices (no double count) ----
        $totalCollected = 0;
        $totalRemaining = 0;
        if (! empty($projectIds)) {
            $periodPayments = ($hasPayments
                ? DB::table('project_payments')
                    ->whereIn('project_id', $projectIds)
                    ->where('collected', true)
                    ->whereBetween('paid_on', [$fromDate, $toDate])
                    ->whereNull('deleted_at')
                    ->selectRaw('project_id, COALESCE(SUM(amount_piasters), 0) as paid')
                    ->groupBy('project_id')
                    ->pluck('paid', 'project_id')
                : collect());

            $lifetimePayments = ($hasPayments
                ? DB::table('project_payments')
                    ->whereIn('project_id', $projectIds)
                    ->where('collected', true)
                    ->whereNull('deleted_at')
                    ->selectRaw('project_id, COALESCE(SUM(amount_piasters), 0) as paid')
                    ->groupBy('project_id')
                    ->pluck('paid', 'project_id')
                : collect());

            $periodPaidInvoices = collect();
            $lifetimePaidInvoices = collect();
            if ($hasInvoices && $currencyId !== null) {
                $paidInvoiceBase = DB::table('invoices')
                    ->whereIn('project_id', $projectIds)
                    ->where('currency_id', $currencyId)
                    ->where('status', InvoiceStatus::Paid->value)
                    ->whereNull('deleted_at');

                $periodPaidInvoices = (clone $paidInvoiceBase)
                    ->whereBetween('invoice_date', [$fromDate, $toDate])
                    ->selectRaw('project_id, COALESCE(SUM(total_minor_units), 0) as paid')
                    ->groupBy('project_id')
                    ->pluck('paid', 'project_id');

                $lifetimePaidInvoices = (clone $paidInvoiceBase)
                    ->selectRaw('project_id, COALESCE(SUM(total_minor_units), 0) as paid')
                    ->groupBy('project_id')
                    ->pluck('paid', 'project_id');
            }

            $contracts = DB::table('projects')
                ->whereIn('id', $projectIds)
                ->pluck('contract_price_piasters', 'id');

            foreach ($contracts as $pid => $contract) {
                $contract = (int) ($contract ?? 0);
                $totalCollected += max(
                    (int) ($periodPayments[$pid] ?? 0),
                    (int) ($periodPaidInvoices[$pid] ?? 0),
                );
                $lifetimeCollected = max(
                    (int) ($lifetimePayments[$pid] ?? 0),
                    (int) ($lifetimePaidInvoices[$pid] ?? 0),
                );
                $totalRemaining += max(0, $contract - $lifetimeCollected);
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

        $projectIds = array_values(array_unique($projectIds));
        $costs = [];

        foreach ($projectIds as $projectId) {
            $summary = $this->compensation->summarizeApprovedProject($projectId);
            $costs[$projectId] = $summary['cost_piasters'];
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
    private function overtimeTrend(callable $base, Carbon $from, Carbon $to): array
    {
        $splits = $this->classifiedSplits($base, $from, $to);
        $grouped = [];

        foreach ($splits as $split) {
            $month = $split['month'];
            if (! isset($grouped[$month])) {
                $grouped[$month] = ['regular' => 0.0, 'overtime' => 0.0];
            }
            $grouped[$month]['regular'] += $split['regular_hours'];
            $grouped[$month]['overtime'] += $split['overtime_hours'];
        }

        ksort($grouped);

        return collect($grouped)->map(fn ($row, $month) => [
            'month' => $month,
            'regular' => round((float) $row['regular'], 2),
            'overtime' => round((float) $row['overtime'], 2),
        ])->values()->all();
    }
}
