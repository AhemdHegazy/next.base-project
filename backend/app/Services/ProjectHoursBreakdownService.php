<?php

namespace App\Services;

use App\Enums\TimesheetStatus;
use App\Models\Project;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Per-project hours rollup for the project-detail Hours tab.
 *
 * Returns the planner estimate, the total approved hours within the
 * requested date window, and a per-engineer breakdown. Approved-only
 * filtering matches {@see ProjectMetricsService} and the rest of the
 * reporting stack — unapproved hours don't feed payroll, so they
 * shouldn't drive project-cost views either.
 */
class ProjectHoursBreakdownService
{
    /**
     * @return array{
     *   estimated_hours_admin: float|null,
     *   total_hours: float,
     *   regular_hours: float,
     *   overtime_hours: float,
     *   from: string|null,
     *   to: string|null,
     *   by_engineer: array<int, array{employee_id: string, name: string, regular_hours: float, overtime_hours: float, total_hours: float}>
     * }
     */
    public function compute(Project $project, ?string $from = null, ?string $to = null): array
    {
        $fromDate = $from ? CarbonImmutable::parse($from)->startOfDay() : null;
        $toDate = $to ? CarbonImmutable::parse($to)->endOfDay() : null;

        $query = DB::table('timesheet_entries as te')
            ->join('timesheets as t', 't.id', '=', 'te.timesheet_id')
            ->join('employees as e', 'e.id', '=', 't.employee_id')
            ->where('te.project_id', $project->id)
            ->where('t.status', TimesheetStatus::Approved->value);

        if ($fromDate) {
            $query->where('te.work_date', '>=', $fromDate->toDateString());
        }
        if ($toDate) {
            $query->where('te.work_date', '<=', $toDate->toDateString());
        }

        $rows = (clone $query)
            ->select([
                'e.id as employee_id',
                'e.full_name_en as name',
                DB::raw('COALESCE(SUM(te.hours), 0) as regular_hours'),
                DB::raw('COALESCE(SUM(te.overtime_hours), 0) as overtime_hours'),
            ])
            ->groupBy('e.id', 'e.full_name_en')
            ->orderBy('e.full_name_en')
            ->get();

        $byEngineer = [];
        $totalRegular = 0.0;
        $totalOvertime = 0.0;

        foreach ($rows as $row) {
            $regular = (float) $row->regular_hours;
            $overtime = (float) $row->overtime_hours;
            $totalRegular += $regular;
            $totalOvertime += $overtime;

            $byEngineer[] = [
                'employee_id' => (string) $row->employee_id,
                'name' => (string) $row->name,
                'regular_hours' => round($regular, 2),
                'overtime_hours' => round($overtime, 2),
                'total_hours' => round($regular + $overtime, 2),
            ];
        }

        return [
            'estimated_hours_admin' => $project->estimated_hours_admin !== null
                ? (float) $project->estimated_hours_admin
                : null,
            'total_hours' => round($totalRegular + $totalOvertime, 2),
            'regular_hours' => round($totalRegular, 2),
            'overtime_hours' => round($totalOvertime, 2),
            'from' => $fromDate?->toDateString(),
            'to' => $toDate?->toDateString(),
            'by_engineer' => $byEngineer,
        ];
    }
}
