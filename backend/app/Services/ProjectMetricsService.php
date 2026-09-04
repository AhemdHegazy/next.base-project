<?php

namespace App\Services;

use App\Enums\TimesheetStatus;
use App\Models\Employee;
use App\Models\Project;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Per-project profitability rollup.
 *
 * Pairs the planner inputs stored on `projects` (estimated hours,
 * contract & margin price thresholds) with time-tracking actuals.
 *
 * Hours on the project page count **submitted + approved** timesheets
 * (draft and rejected stay out). Cost stays **approved-only** so
 * payroll and margin/contract alerts don't move on unapproved time.
 *
 * Approved regular/overtime hours and cost use the monthly commitment
 * classifier ({@see MonthlyCompensationService}), not stored OT columns.
 */
class ProjectMetricsService
{
    /** Threshold percentage at which the "near" alerts trip. */
    private const NEAR_THRESHOLD_PCT = 80.0;

    /** Threshold percentage at which the "breached" alerts trip. */
    private const BREACH_THRESHOLD_PCT = 100.0;

    public function __construct(
        private readonly WorkRuleService $workRules,
        private readonly MonthlyCompensationService $compensation,
        private readonly AccessService $access,
    ) {
    }

    /**
     * Compute the metrics block for a single project.
     *
     * The `$actor` argument lets us strip money from the response for
     * engineers — they're allowed to see hours used on projects they're
     * assigned to but not the cost / contract / margin numbers.
     *
     * @return array<string, mixed>
     */
    public function computeForProject(Project $project, ?User $actor = null): array
    {
        $rows = DB::table('timesheet_entries as te')
            ->join('timesheets as t', 't.id', '=', 'te.timesheet_id')
            ->join('employees as e', 'e.id', '=', 't.employee_id')
            ->where('te.project_id', $project->id)
            // Everything at least submitted. Since partial submit that is a
            // property of the DAY: `work_date <= submitted_through` covers
            // both buckets at once, because approved_through can never run
            // past submitted_through.
            ->whereColumn('te.work_date', '<=', 't.submitted_through')
            ->select([
                'e.id as employee_id',
                // Approved-vs-pending is derived per entry, not read off the
                // sheet's status: one week can legitimately contribute to
                // both buckets when only part of it has been approved.
                DB::raw("CASE WHEN te.work_date <= t.approved_through THEN 'approved' ELSE 'submitted' END as bucket"),
                DB::raw('COALESCE(SUM(te.hours + te.overtime_hours), 0) as total_hours'),
            ])
            ->groupBy('e.id', DB::raw("CASE WHEN te.work_date <= t.approved_through THEN 'approved' ELSE 'submitted' END"))
            ->get();

        $submittedHours = 0.0;
        $approvedEmployeeIds = [];

        foreach ($rows as $row) {
            $total = (float) $row->total_hours;
            if ($row->bucket === TimesheetStatus::Approved->value) {
                $approvedEmployeeIds[] = (string) $row->employee_id;
            } else {
                $submittedHours += $total;
            }
        }

        $approvedRegular = 0.0;
        $approvedOvertime = 0.0;
        $totalCost = 0;

        foreach (array_unique($approvedEmployeeIds) as $employeeId) {
            $employee = Employee::with('employeeType')->find($employeeId);
            if (! $employee) {
                continue;
            }

            $slice = $this->compensation->summarizeApprovedProjectForEmployee(
                $employee,
                $project->id,
            );
            $approvedRegular += $slice['regular_hours'];
            $approvedOvertime += $slice['overtime_hours'];
            $totalCost += $slice['cost_piasters'];
        }

        $approvedHours = $approvedRegular + $approvedOvertime;
        $actualHours = round($submittedHours + $approvedHours, 2);

        $avgRate = $project->employees()->avg('employees.hourly_rate_piasters');
        $avgRatePiasters = $avgRate !== null ? (int) round((float) $avgRate) : null;

        $estimatedHoursAdmin = $project->estimated_hours_admin !== null
            ? (float) $project->estimated_hours_admin
            : null;
        $estimatedHoursManager = $project->estimated_hours_manager !== null
            ? (float) $project->estimated_hours_manager
            : null;

        $estimatedPrice = ($avgRatePiasters !== null && $estimatedHoursAdmin !== null && $estimatedHoursAdmin > 0)
            ? (int) round($avgRatePiasters * $estimatedHoursAdmin)
            : null;

        $contractPrice = $project->contract_price_piasters !== null ? (int) $project->contract_price_piasters : null;
        $marginPrice = $project->margin_price_piasters !== null ? (int) $project->margin_price_piasters : null;

        $hoursUsedPct = ($estimatedHoursAdmin !== null && $estimatedHoursAdmin > 0)
            ? round(($actualHours / $estimatedHoursAdmin) * 100, 2)
            : null;
        $costVsMarginPct = ($marginPrice !== null && $marginPrice > 0)
            ? round(($totalCost / $marginPrice) * 100, 2)
            : null;
        $costVsContractPct = ($contractPrice !== null && $contractPrice > 0)
            ? round(($totalCost / $contractPrice) * 100, 2)
            : null;
        $costVsEstimatedPct = ($estimatedPrice !== null && $estimatedPrice > 0)
            ? round(($totalCost / $estimatedPrice) * 100, 2)
            : null;

        $payload = [
            'actual_hours' => $actualHours,
            'actual_regular_hours' => round($submittedHours + $approvedRegular, 2),
            'actual_overtime_hours' => round($approvedOvertime, 2),
            'submitted_hours' => round($submittedHours, 2),
            'submitted_regular_hours' => round($submittedHours, 2),
            'submitted_overtime_hours' => 0.0,
            'approved_hours' => round($approvedHours, 2),
            'approved_regular_hours' => round($approvedRegular, 2),
            'approved_overtime_hours' => round($approvedOvertime, 2),
            'actual_cost_piasters' => $totalCost,
            'avg_hourly_rate_piasters' => $avgRatePiasters,
            'estimated_hours_admin' => $estimatedHoursAdmin,
            'estimated_hours_manager' => $estimatedHoursManager,
            'estimated_price_piasters' => $estimatedPrice,
            'contract_price_piasters' => $contractPrice,
            'margin_price_piasters' => $marginPrice,
            'utilisation' => [
                'hours_used_pct' => $hoursUsedPct,
                'cost_vs_margin_pct' => $costVsMarginPct,
                'cost_vs_contract_pct' => $costVsContractPct,
                'cost_vs_estimated_pct' => $costVsEstimatedPct,
            ],
            'alerts' => [
                'near_margin' => $costVsMarginPct !== null
                    && $costVsMarginPct >= self::NEAR_THRESHOLD_PCT
                    && $costVsMarginPct < self::BREACH_THRESHOLD_PCT,
                'margin_breached' => $costVsMarginPct !== null
                    && $costVsMarginPct >= self::BREACH_THRESHOLD_PCT,
                'near_contract' => $costVsContractPct !== null
                    && $costVsContractPct >= self::NEAR_THRESHOLD_PCT
                    && $costVsContractPct < self::BREACH_THRESHOLD_PCT,
                'contract_breached' => $costVsContractPct !== null
                    && $costVsContractPct >= self::BREACH_THRESHOLD_PCT,
                'estimated_price_breached' => $costVsEstimatedPct !== null
                    && $costVsEstimatedPct >= self::BREACH_THRESHOLD_PCT,
                'hours_breached' => $hoursUsedPct !== null
                    && $hoursUsedPct >= self::BREACH_THRESHOLD_PCT,
            ],
        ];

        if ($actor !== null && $actor->isUser()) {
            foreach ([
                'actual_cost_piasters',
                'avg_hourly_rate_piasters',
                'estimated_price_piasters',
                'contract_price_piasters',
                'margin_price_piasters',
            ] as $hidden) {
                $payload[$hidden] = null;
            }
            $payload['utilisation']['cost_vs_margin_pct'] = null;
            $payload['utilisation']['cost_vs_contract_pct'] = null;
            $payload['utilisation']['cost_vs_estimated_pct'] = null;
            $payload['alerts'] = [
                'near_margin' => false,
                'margin_breached' => false,
                'near_contract' => false,
                'contract_breached' => false,
                'estimated_price_breached' => false,
            ];
        } elseif ($actor !== null && $actor->isAccountant() && ! $this->access->canSeeProjectActualCost($actor)) {
            $payload['actual_cost_piasters'] = null;
            $payload['utilisation']['cost_vs_margin_pct'] = null;
            $payload['utilisation']['cost_vs_contract_pct'] = null;
            $payload['utilisation']['cost_vs_estimated_pct'] = null;
            $payload['alerts']['near_margin'] = false;
            $payload['alerts']['margin_breached'] = false;
            $payload['alerts']['near_contract'] = false;
            $payload['alerts']['contract_breached'] = false;
            $payload['alerts']['estimated_price_breached'] = false;
        }

        return $payload;
    }
}
