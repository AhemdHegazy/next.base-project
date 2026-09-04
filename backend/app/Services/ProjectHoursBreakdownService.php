<?php

namespace App\Services;

use App\Enums\TimesheetStatus;
use App\Models\Employee;
use App\Models\Project;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Per-project hours rollup for the project-detail Hours tab.
 *
 * Counts submitted + approved timesheets in the requested date window
 * (draft and rejected stay out). Matches the Hours-worked card on
 * {@see ProjectMetricsService}. Approved regular/overtime use the monthly
 * commitment classifier; submitted rows show raw logged totals.
 */
class ProjectHoursBreakdownService
{
    public function __construct(
        private readonly MonthlyCompensationService $compensation,
    ) {
    }

    /**
     * @return array{
     *   estimated_hours_admin: float|null,
     *   total_hours: float,
     *   regular_hours: float,
     *   overtime_hours: float,
     *   submitted_hours: float,
     *   submitted_regular_hours: float,
     *   submitted_overtime_hours: float,
     *   approved_hours: float,
     *   approved_regular_hours: float,
     *   approved_overtime_hours: float,
     *   from: string|null,
     *   to: string|null,
     *   by_engineer: array<int, array{
     *     employee_id: string,
     *     name: string,
     *     status: string,
     *     regular_hours: float,
     *     overtime_hours: float,
     *     total_hours: float
     *   }>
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
            // At least submitted, decided per day rather than per sheet —
            // see the bucket expression below.
            ->whereColumn('te.work_date', '<=', 't.submitted_through');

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
                // Derived per entry: a partially approved week shows up as
                // two rows for the same engineer, one per bucket.
                DB::raw("CASE WHEN te.work_date <= t.approved_through THEN 'approved' ELSE 'submitted' END as bucket"),
                DB::raw('COALESCE(SUM(te.hours + te.overtime_hours), 0) as total_hours'),
            ])
            ->groupBy('e.id', 'e.full_name_en', DB::raw("CASE WHEN te.work_date <= t.approved_through THEN 'approved' ELSE 'submitted' END"))
            ->orderBy('e.full_name_en')
            ->orderByRaw("bucket = 'submitted' DESC")
            ->get();

        $byEngineer = [];
        $submittedHours = 0.0;
        $approvedRegular = 0.0;
        $approvedOvertime = 0.0;

        foreach ($rows as $row) {
            $total = (float) $row->total_hours;
            $isApproved = $row->bucket === TimesheetStatus::Approved->value;

            if ($isApproved) {
                $employee = Employee::with('employeeType')->find($row->employee_id);
                if ($employee) {
                    $slice = $this->compensation->summarizeApprovedProjectForEmployee(
                        $employee,
                        $project->id,
                        $fromDate?->toMutable(),
                        $toDate?->toMutable(),
                    );
                    $regular = $slice['regular_hours'];
                    $overtime = $slice['overtime_hours'];
                } else {
                    $regular = $total;
                    $overtime = 0.0;
                }

                $approvedRegular += $regular;
                $approvedOvertime += $overtime;
            } else {
                $regular = $total;
                $overtime = 0.0;
                $submittedHours += $total;
            }

            $byEngineer[] = [
                'employee_id' => (string) $row->employee_id,
                'name' => (string) $row->name,
                'status' => $isApproved
                    ? TimesheetStatus::Approved->value
                    : TimesheetStatus::Submitted->value,
                'regular_hours' => round($regular, 2),
                'overtime_hours' => round($overtime, 2),
                'total_hours' => round($regular + $overtime, 2),
            ];
        }

        $totalRegular = $submittedHours + $approvedRegular;
        $totalOvertime = $approvedOvertime;

        return [
            'estimated_hours_admin' => $project->estimated_hours_admin !== null
                ? (float) $project->estimated_hours_admin
                : null,
            'total_hours' => round($totalRegular + $totalOvertime, 2),
            'regular_hours' => round($totalRegular, 2),
            'overtime_hours' => round($totalOvertime, 2),
            'submitted_hours' => round($submittedHours, 2),
            'submitted_regular_hours' => round($submittedHours, 2),
            'submitted_overtime_hours' => 0.0,
            'approved_hours' => round($approvedRegular + $approvedOvertime, 2),
            'approved_regular_hours' => round($approvedRegular, 2),
            'approved_overtime_hours' => round($approvedOvertime, 2),
            'from' => $fromDate?->toDateString(),
            'to' => $toDate?->toDateString(),
            'by_engineer' => $byEngineer,
        ];
    }
}
