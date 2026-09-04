<?php

namespace App\Services;

use App\Enums\InvoiceStatus;
use App\Enums\TimesheetStatus;
use App\Models\Project;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Finance analytics for the accountant dashboard.
 *
 * Every figure is scoped to the projects the accountant manages
 * (the `project_accountant` pivot — the same server-enforced rule
 * {@see \App\Http\Controllers\Api\V1\ProjectController::index()}
 * applies to the project list). Nothing here trusts a client-supplied
 * scope.
 *
 * The whole payload is composed from a handful of GROUPED queries — one
 * pass for payments, one for the monthly series, one per invoice rollup,
 * one for assigned-roster average rates and one for approved-timesheet
 * cost. It never loops per project hitting the per-project finance
 * service, so the query count stays flat regardless of how many projects
 * the accountant owns (no N+1). Labour cost is the one figure that
 * cannot come from a single SUM — overtime depends on each employee's
 * monthly commitment — so it is classified in ONE batched call that
 * loops employee-months, still not projects.
 *
 * Money units:
 *   - Project payments / contract / margin are integer EGP piasters and
 *     are summed freely.
 *   - Invoice totals are minor units in the invoice's OWN currency and
 *     are NEVER cross-summed — invoice money is grouped by currency code,
 *     and the status breakdown exposes counts only.
 *
 * Feature gating mirrors the rest of the system: payment/next-payment
 * aggregates require `accounting`, invoice aggregates require `invoicing`,
 * and the cost-vs-estimate over-budget list requires `time_tracking`
 * (its cost basis comes from approved timesheets). A gated-off section
 * returns its empty shape so the response contract stays stable.
 */
class AccountantAnalyticsService
{
    /** Months of payment history surfaced in the bar chart. */
    private const HISTORY_MONTHS = 6;

    public function __construct(
        private readonly WorkRuleService $workRules,
        private readonly FeatureFlagService $features,
        private readonly MonthlyCompensationService $compensation,
        private readonly AccessService $access,
    ) {
    }

    /**
     * Compose the dashboard payload for the given accountant.
     *
     * @return array<string, mixed>
     */
    public function overview(User $accountant): array
    {
        $accountingOn = $this->features->isEnabled('accounting');
        $invoicingOn = $this->features->isEnabled('invoicing');
        // Cost basis for the "over estimated price" list comes from approved
        // timesheets, so it needs the time-tracking module just like the
        // admin over-estimate list.
        $timeTrackingOn = $this->features->isEnabled('time_tracking');

        // One query for the project set + the columns every section reads.
        $projects = Project::query()
            ->accountedBy($accountant->id)
            ->get([
                'id', 'code', 'name',
                'contract_price_piasters', 'margin_price_piasters',
                'estimated_hours_admin',
                'next_payment_date', 'next_payment_value_piasters',
            ]);

        $projectIds = $projects->pluck('id')->all();

        if ($projectIds === []) {
            return $this->emptyPayload();
        }

        // ---- Payments: one grouped pass keyed by project ----
        $paymentAgg = $accountingOn ? $this->paymentAggregates($projectIds) : collect();

        $contractValue = (int) $projects->sum(fn ($p) => (int) ($p->contract_price_piasters ?? 0));
        $totalPaid = (int) $paymentAgg->sum('total_paid');
        $totalDrafted = (int) $paymentAgg->sum('total_drafted');
        $remaining = max(0, $contractValue - $totalPaid);
        $percentPaid = $contractValue > 0
            ? min(100.0, round(($totalPaid / $contractValue) * 100, 2))
            : ($totalPaid > 0 ? 100.0 : 0.0);

        $totals = [
            'project_count' => $projects->count(),
            'contract_value_piasters' => $contractValue,
            'total_paid_piasters' => $totalPaid,
            'total_drafted_piasters' => $totalDrafted,
            'remaining_piasters' => $remaining,
            'percent_paid' => $percentPaid,
            'payment_count' => (int) $paymentAgg->sum('payment_count'),
            'collected_count' => (int) $paymentAgg->sum('collected_count'),
            'draft_count' => (int) $paymentAgg->sum('draft_count'),
        ];

        return [
            'totals' => $totals,
            'payments_over_time' => $accountingOn
                ? $this->paymentsOverTime($projectIds)
                : $this->emptyMonthlySeries(),
            'invoices_by_status' => $invoicingOn
                ? $this->invoicesByStatus($projectIds)
                : $this->emptyInvoiceStatusCounts(),
            'invoices_total_by_currency' => $invoicingOn
                ? $this->invoicesByCurrency($projectIds)
                : [],
            'next_payment_alerts' => $accountingOn
                ? $this->nextPaymentAlerts($projects)
                : [],
            'over_estimated_price' => $timeTrackingOn && $this->access->canSeeProjectActualCost($accountant)
                ? $this->overEstimatedPrice($projects, $projectIds)
                : [],
            'over_contract_price' => $accountingOn
                ? $this->overContractPrice($projects, $paymentAgg)
                : [],
        ];
    }

    /**
     * Per-project payment rollup: collected vs drafted totals and counts.
     * SoftDeletes is bypassed by the query builder, so exclude trashed
     * rows explicitly to match the Eloquent global scope.
     *
     * @param  array<int, string>  $projectIds
     * @return \Illuminate\Support\Collection<string, object>
     */
    private function paymentAggregates(array $projectIds)
    {
        return DB::table('project_payments')
            ->whereIn('project_id', $projectIds)
            ->whereNull('deleted_at')
            ->groupBy('project_id')
            ->selectRaw('
                project_id,
                SUM(CASE WHEN collected = 1 THEN amount_piasters ELSE 0 END) as total_paid,
                SUM(CASE WHEN collected = 0 THEN amount_piasters ELSE 0 END) as total_drafted,
                SUM(CASE WHEN collected = 1 THEN 1 ELSE 0 END) as collected_count,
                SUM(CASE WHEN collected = 0 THEN 1 ELSE 0 END) as draft_count,
                COUNT(*) as payment_count
            ')
            ->get()
            ->keyBy('project_id');
    }

    /**
     * Collected-payment totals per month for the last {@see HISTORY_MONTHS}
     * months, back-filled with 0 so the chart always has a full window.
     *
     * @param  array<int, string>  $projectIds
     * @return array<int, array{month: string, label: string, collected_piasters: int}>
     */
    private function paymentsOverTime(array $projectIds): array
    {
        $start = now()->subMonths(self::HISTORY_MONTHS - 1)->startOfMonth();

        $rows = DB::table('project_payments')
            ->whereIn('project_id', $projectIds)
            ->whereNull('deleted_at')
            ->where('collected', true)
            ->where('paid_on', '>=', $start->toDateString())
            ->selectRaw("DATE_FORMAT(paid_on, '%Y-%m') as month, SUM(amount_piasters) as collected")
            ->groupBy('month')
            ->pluck('collected', 'month')
            ->all();

        return $this->fillMonthlySeries($start, fn (string $key) => [
            'collected_piasters' => (int) ($rows[$key] ?? 0),
        ]);
    }

    /**
     * Invoice counts grouped by status. Counts are currency-agnostic so
     * they are always safe to surface. Every status is present (0 when
     * unused) so the donut + KPI cards have a stable shape.
     *
     * @param  array<int, string>  $projectIds
     * @return array<int, array{status: string, count: int}>
     */
    private function invoicesByStatus(array $projectIds): array
    {
        $counts = DB::table('invoices')
            ->whereIn('project_id', $projectIds)
            ->whereNull('deleted_at')
            ->groupBy('status')
            ->selectRaw('status, COUNT(*) as count')
            ->pluck('count', 'status')
            ->all();

        return array_map(fn (InvoiceStatus $status) => [
            'status' => $status->value,
            'count' => (int) ($counts[$status->value] ?? 0),
        ], InvoiceStatus::cases());
    }

    /**
     * Invoice money grouped by currency code — the ONLY safe way to total
     * invoice amounts. Never collapsed into a single cross-currency sum.
     *
     * @param  array<int, string>  $projectIds
     * @return array<int, array{currency_code: string, total_minor_units: int, count: int}>
     */
    private function invoicesByCurrency(array $projectIds): array
    {
        return DB::table('invoices as i')
            ->join('currencies as c', 'c.id', '=', 'i.currency_id')
            ->whereIn('i.project_id', $projectIds)
            ->whereNull('i.deleted_at')
            ->groupBy('c.code')
            ->selectRaw('c.code as currency_code, SUM(i.total_minor_units) as total, COUNT(*) as count')
            ->orderBy('c.code')
            ->get()
            ->map(fn ($row) => [
                'currency_code' => $row->currency_code,
                'total_minor_units' => (int) $row->total,
                'count' => (int) $row->count,
            ])
            ->all();
    }

    /**
     * Projects with an upcoming or overdue next payment, soonest /
     * most-overdue first. `days_until` is signed — negative = overdue.
     *
     * @param  \Illuminate\Support\Collection<int, Project>  $projects
     * @return array<int, array<string, mixed>>
     */
    private function nextPaymentAlerts($projects): array
    {
        $today = now()->startOfDay();

        return $projects
            ->filter(fn (Project $p) => $p->next_payment_date !== null)
            ->map(function (Project $p) use ($today) {
                // Whole-day delta off midnight timestamps so the sign is
                // unambiguous across Carbon versions.
                $daysUntil = intdiv(
                    $p->next_payment_date->copy()->startOfDay()->getTimestamp() - $today->getTimestamp(),
                    86400
                );

                return [
                    'project_id' => $p->id,
                    'code' => $p->code,
                    'name' => $p->name,
                    'next_payment_date' => $p->next_payment_date->toDateString(),
                    'next_payment_value_piasters' => $p->next_payment_value_piasters !== null
                        ? (int) $p->next_payment_value_piasters
                        : null,
                    'days_until' => $daysUntil,
                ];
            })
            ->sortBy('days_until')
            ->values()
            ->all();
    }

    /**
     * Projects whose actual labour cost (approved timesheets) exceeds the
     * computed estimated price (avg assigned-roster rate ×
     * `estimated_hours_admin`). Reuses the breach basis from
     * {@see ProjectMetricsService} but batches the per-project queries.
     *
     * @param  \Illuminate\Support\Collection<int, Project>  $projects
     * @param  array<int, string>  $projectIds
     * @return array<int, array<string, mixed>>
     */
    private function overEstimatedPrice($projects, array $projectIds): array
    {
        $avgRates = DB::table('project_employee as pe')
            ->join('employees as e', 'e.id', '=', 'pe.employee_id')
            ->whereIn('pe.project_id', $projectIds)
            ->groupBy('pe.project_id')
            ->selectRaw('pe.project_id as project_id, AVG(e.hourly_rate_piasters) as avg_rate')
            ->pluck('avg_rate', 'project_id')
            ->all();

        $costs = $this->approvedCostByProject($projectIds);

        $rows = [];
        foreach ($projects as $project) {
            $estimatedHours = $project->estimated_hours_admin !== null
                ? (float) $project->estimated_hours_admin
                : null;
            $avgRate = isset($avgRates[$project->id]) ? (float) $avgRates[$project->id] : null;

            if ($estimatedHours === null || $estimatedHours <= 0 || $avgRate === null) {
                continue;
            }

            // Mirror ProjectMetricsService: round the rate, then the product.
            $estimatedPrice = (int) round((int) round($avgRate) * $estimatedHours);
            $actualCost = $costs[$project->id] ?? 0;

            if ($actualCost <= $estimatedPrice) {
                continue;
            }

            $rows[] = [
                'project_id' => $project->id,
                'code' => $project->code,
                'name' => $project->name,
                'estimated_price_piasters' => $estimatedPrice,
                'actual_price_piasters' => $actualCost,
                'over_by_piasters' => $actualCost - $estimatedPrice,
            ];
        }

        usort($rows, fn ($a, $b) => $b['over_by_piasters'] <=> $a['over_by_piasters']);

        return $rows;
    }

    /**
     * Approved-timesheet labour cost per project.
     *
     * Overtime is not stored on the row - it is whatever an employee
     * logged past their calendar-month commitment - so the split comes
     * from MonthlyCompensationService, the same authority payroll and
     * the project metrics card use. Costing the raw columns here used to
     * apply the OT multiplier to a daily split payroll never paid,
     * inflating this list against ProjectMetricsService.
     *
     * Still flat in the number of projects: the entry ids for every
     * project are classified in ONE call, which loops employee-months
     * rather than projects.
     *
     * @param  array<int, string>  $projectIds
     * @return array<string, int> project_id => cost piasters
     */
    private function approvedCostByProject(array $projectIds): array
    {
        if ($projectIds === []) {
            return [];
        }

        $multiplier = (float) $this->workRules->current()->overtime_multiplier;

        $entries = DB::table('timesheet_entries as te')
            ->join('timesheets as t', 't.id', '=', 'te.timesheet_id')
            ->whereIn('te.project_id', $projectIds)
            ->whereColumn('te.work_date', '<=', 't.approved_through')
            ->select(['te.id', 'te.work_date'])
            ->get();

        if ($entries->isEmpty()) {
            return [];
        }

        $from = Carbon::parse((string) $entries->min('work_date'))->startOfDay();
        $to = Carbon::parse((string) $entries->max('work_date'))->startOfDay();

        $splits = $this->compensation->classifiedSplitsForEntryIds(
            $from,
            $to,
            $entries->pluck('id')->all(),
        );

        $rates = DB::table('employees')
            ->whereIn('id', array_unique(array_column($splits, 'employee_id')))
            ->pluck('hourly_rate_piasters', 'id');

        $costs = [];

        foreach ($splits as $split) {
            $projectId = $split['project_id'];
            if ($projectId === null) {
                continue;
            }

            $rate = (float) ($rates[$split['employee_id']] ?? 0);
            $costs[$projectId] = ($costs[$projectId] ?? 0.0)
                + $split['regular_hours'] * $rate
                + $split['overtime_hours'] * $rate * $multiplier;
        }

        return array_map(fn (float $cost): int => (int) round($cost), $costs);
    }

    /**
     * Projects whose collected payments exceed the contract price.
     *
     * @param  \Illuminate\Support\Collection<int, Project>  $projects
     * @param  \Illuminate\Support\Collection<string, object>  $paymentAgg
     * @return array<int, array<string, mixed>>
     */
    private function overContractPrice($projects, $paymentAgg): array
    {
        $rows = [];
        foreach ($projects as $project) {
            $contract = $project->contract_price_piasters !== null
                ? (int) $project->contract_price_piasters
                : 0;
            if ($contract <= 0) {
                continue;
            }

            $paid = (int) ($paymentAgg->get($project->id)->total_paid ?? 0);
            if ($paid <= $contract) {
                continue;
            }

            $rows[] = [
                'project_id' => $project->id,
                'code' => $project->code,
                'name' => $project->name,
                'contract_price_piasters' => $contract,
                'total_paid_piasters' => $paid,
                'over_by_piasters' => $paid - $contract,
            ];
        }

        usort($rows, fn ($a, $b) => $b['over_by_piasters'] <=> $a['over_by_piasters']);

        return $rows;
    }

    /**
     * Build a contiguous monthly series of {@see HISTORY_MONTHS} entries
     * starting at `$start`, merging the per-month payload from `$builder`.
     *
     * @param  callable(string): array<string, mixed>  $builder
     * @return array<int, array<string, mixed>>
     */
    private function fillMonthlySeries(\Illuminate\Support\Carbon $start, callable $builder): array
    {
        $series = [];
        for ($i = 0; $i < self::HISTORY_MONTHS; $i++) {
            $cursor = $start->copy()->addMonths($i);
            $key = $cursor->format('Y-m');
            $series[] = array_merge([
                'month' => $key,
                'label' => $cursor->format('M Y'),
            ], $builder($key));
        }

        return $series;
    }

    /**
     * Zero-filled monthly series for the gated-off / no-projects case.
     *
     * @return array<int, array{month: string, label: string, collected_piasters: int}>
     */
    private function emptyMonthlySeries(): array
    {
        $start = now()->subMonths(self::HISTORY_MONTHS - 1)->startOfMonth();

        return $this->fillMonthlySeries($start, fn () => ['collected_piasters' => 0]);
    }

    /**
     * Zeroed status breakdown so the donut + KPI cards stay stable when
     * invoicing is off.
     *
     * @return array<int, array{status: string, count: int}>
     */
    private function emptyInvoiceStatusCounts(): array
    {
        return array_map(fn (InvoiceStatus $status) => [
            'status' => $status->value,
            'count' => 0,
        ], InvoiceStatus::cases());
    }

    /**
     * The shape returned when the accountant manages no projects.
     *
     * @return array<string, mixed>
     */
    private function emptyPayload(): array
    {
        return [
            'totals' => [
                'project_count' => 0,
                'contract_value_piasters' => 0,
                'total_paid_piasters' => 0,
                'total_drafted_piasters' => 0,
                'remaining_piasters' => 0,
                'percent_paid' => 0.0,
                'payment_count' => 0,
                'collected_count' => 0,
                'draft_count' => 0,
            ],
            'payments_over_time' => $this->emptyMonthlySeries(),
            'invoices_by_status' => $this->emptyInvoiceStatusCounts(),
            'invoices_total_by_currency' => [],
            'next_payment_alerts' => [],
            'over_estimated_price' => [],
            'over_contract_price' => [],
        ];
    }
}
