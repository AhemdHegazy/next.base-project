<?php

namespace App\Services;

use App\Enums\TimesheetStatus;
use App\Models\Project;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Per-project profitability rollup.
 *
 * Pairs the planner inputs stored on `projects` (estimated hours,
 * contract & margin price thresholds) with the time-tracking actuals
 * pulled from approved timesheets. Returns one snapshot the project
 * detail page renders into animated counters and progress bars.
 *
 * Approved-only filtering matches the rest of the reporting stack —
 * see {@see TimesheetService::monthlySalaries()} and
 * {@see ReportingService::byProject()}. Unapproved hours don't feed
 * payroll, so they shouldn't feed project-cost displays either.
 */
class ProjectMetricsService
{
    /** Threshold percentage at which the "near" alerts trip. */
    private const NEAR_THRESHOLD_PCT = 80.0;

    /** Threshold percentage at which the "breached" alerts trip. */
    private const BREACH_THRESHOLD_PCT = 100.0;

    public function __construct(private readonly WorkRuleService $workRules)
    {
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
        $multiplier = (float) $this->workRules->current()->overtime_multiplier;

        // Per-employee aggregation: each employee's hours multiply by
        // their own hourly rate. A single grouped query keeps this O(1)
        // round-trips regardless of team size.
        $rows = DB::table('timesheet_entries as te')
            ->join('timesheets as t', 't.id', '=', 'te.timesheet_id')
            ->join('employees as e', 'e.id', '=', 't.employee_id')
            ->where('te.project_id', $project->id)
            ->where('t.status', TimesheetStatus::Approved->value)
            ->select([
                'e.id as employee_id',
                'e.hourly_rate_piasters',
                DB::raw('SUM(te.hours) as regular_hours'),
                DB::raw('SUM(te.overtime_hours) as overtime_hours'),
            ])
            ->groupBy('e.id', 'e.hourly_rate_piasters')
            ->get();

        $totalRegular = 0.0;
        $totalOvertime = 0.0;
        $totalCost = 0;

        foreach ($rows as $row) {
            $regular = (float) $row->regular_hours;
            $overtime = (float) $row->overtime_hours;
            $rate = (int) ($row->hourly_rate_piasters ?? 0);

            $totalRegular += $regular;
            $totalOvertime += $overtime;
            $totalCost += (int) round($regular * $rate);
            $totalCost += (int) round($overtime * $rate * $multiplier);
        }

        $actualHours = round($totalRegular + $totalOvertime, 2);

        // Average hourly rate across the assigned roster — used for the
        // "expected price" projection. Pulled separately because the
        // assigned roster and the people who actually logged time
        // aren't necessarily the same set.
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
            'actual_regular_hours' => round($totalRegular, 2),
            'actual_overtime_hours' => round($totalOvertime, 2),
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

        // Engineers see hours only — strip every money-flavoured key
        // before returning. We keep the keys present (set to null) so
        // the frontend type contract stays stable.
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
            $payload['alerts'] = [
                'near_margin' => false,
                'margin_breached' => false,
                'near_contract' => false,
                'contract_breached' => false,
            ];
        }

        return $payload;
    }
}
