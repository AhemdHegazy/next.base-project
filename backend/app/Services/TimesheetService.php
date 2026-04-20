<?php

namespace App\Services;

use App\Enums\TimesheetStatus;
use App\Models\NonBillableCategory as NonBillableCategoryModel;
use App\Models\Employee;
use App\Models\Timesheet;
use App\Models\TimesheetEntry;
use App\Models\User;
use Carbon\Carbon;
use DomainException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use InvalidArgumentException;

/**
 * Business logic for the Time Tracking module.
 *
 * The TimesheetService is the only place that mutates timesheets and
 * their entries. Controllers stay thin — they validate input and
 * delegate here. The service owns DB transactions, the workflow state
 * machine, and the per-day "no more than 24 hours" rule.
 */
class TimesheetService
{
    /**
     * Get the timesheet for the given employee + week, creating one
     * if it doesn't exist yet. Idempotent.
     */
    public function createOrGetForWeek(Employee $employee, Carbon $weekStart): Timesheet
    {
        $weekStart = $this->normaliseToSunday($weekStart);
        $weekEnd = $weekStart->copy()->addDays(6);

        return Timesheet::firstOrCreate(
            [
                'employee_id' => $employee->id,
                'week_start_date' => $weekStart->toDateString(),
            ],
            [
                'week_end_date' => $weekEnd->toDateString(),
                'month' => (int) $weekStart->format('n'),
                'year' => (int) $weekStart->format('Y'),
                'status' => TimesheetStatus::Draft->value,
                'total_hours' => 0,
                'total_overtime' => 0,
            ],
        );
    }

    /**
     * Replace the entries on a timesheet with the supplied rows.
     *
     * Single transaction. The full row set is sent every save (the
     * grid is small enough that we don't need diffing). Old rows are
     * deleted, new rows are inserted, and the parent timesheet's
     * `total_hours` / `total_overtime` are recomputed.
     *
     * @param  array<int, array{
     *     project_id?: ?string,
     *     non_billable_category?: ?string,
     *     work_date: string,
     *     hours?: float,
     *     overtime_hours?: float,
     *     notes?: ?string,
     * }>  $rows
     */
    public function bulkSaveEntries(Timesheet $timesheet, array $rows): Timesheet
    {
        if (! $timesheet->isEditable()) {
            throw new DomainException(
                "Timesheet is {$timesheet->status?->value} and cannot be edited.",
            );
        }

        $this->validateRows($timesheet, $rows);

        return DB::transaction(function () use ($timesheet, $rows): Timesheet {
            // Wipe-and-replace is the simplest correct strategy. The
            // grid only has ~30 rows, so the overhead is trivial and
            // it sidesteps the entry-id-tracking the diff approach
            // would require.
            $timesheet->entries()->delete();

            $totalHours = 0.0;
            $totalOvertime = 0.0;

            foreach ($rows as $row) {
                $hours = (float) ($row['hours'] ?? 0);
                $overtime = (float) ($row['overtime_hours'] ?? 0);

                // Skip empty rows — no point persisting zeros.
                if ($hours <= 0 && $overtime <= 0) {
                    continue;
                }

                $projectId = $row['project_id'] ?? null;
                $category = $row['non_billable_category'] ?? null;
                $isBillable = $projectId !== null;

                TimesheetEntry::create([
                    'timesheet_id' => $timesheet->id,
                    'project_id' => $projectId,
                    'work_date' => $row['work_date'],
                    'hours' => $hours,
                    'overtime_hours' => $overtime,
                    'is_billable' => $isBillable,
                    'non_billable_category' => $category,
                    'notes' => $row['notes'] ?? null,
                ]);

                $totalHours += $hours;
                $totalOvertime += $overtime;
            }

            $timesheet->update([
                'total_hours' => round($totalHours, 2),
                'total_overtime' => round($totalOvertime, 2),
            ]);

            return $timesheet->fresh(['entries.project.client', 'entries.project.service', 'entries.project.projectKind']);
        });
    }

    /**
     * Engineer marks the timesheet ready for review.
     */
    public function submit(Timesheet $timesheet): Timesheet
    {
        if ($timesheet->status !== TimesheetStatus::Draft && $timesheet->status !== TimesheetStatus::Rejected) {
            throw new DomainException("Timesheet is already {$timesheet->status?->value}.");
        }

        if ($timesheet->entries()->count() === 0) {
            throw new DomainException('Cannot submit an empty timesheet — add at least one entry first.');
        }

        $timesheet->update([
            'status' => TimesheetStatus::Submitted->value,
            'submitted_at' => now(),
            'rejection_reason' => null,
        ]);

        Log::info('TimesheetSubmitted', ['timesheet_id' => $timesheet->id]);

        return $timesheet->fresh();
    }

    /**
     * Manager / admin approves a submitted timesheet. Locks editing.
     */
    public function approve(Timesheet $timesheet, User $approver): Timesheet
    {
        if ($timesheet->status !== TimesheetStatus::Submitted) {
            throw new DomainException("Only submitted timesheets can be approved (current: {$timesheet->status?->value}).");
        }

        $timesheet->update([
            'status' => TimesheetStatus::Approved->value,
            'approved_by' => $approver->id,
            'approved_at' => now(),
        ]);

        Log::info('TimesheetApproved', [
            'timesheet_id' => $timesheet->id,
            'approver_id' => $approver->id,
        ]);

        return $timesheet->fresh();
    }

    /**
     * Manager / admin rejects a submitted timesheet with a reason.
     * The engineer can re-edit and resubmit.
     */
    public function reject(Timesheet $timesheet, User $approver, string $reason): Timesheet
    {
        if ($timesheet->status !== TimesheetStatus::Submitted) {
            throw new DomainException("Only submitted timesheets can be rejected (current: {$timesheet->status?->value}).");
        }

        $timesheet->update([
            'status' => TimesheetStatus::Rejected->value,
            'approved_by' => $approver->id,
            'approved_at' => now(),
            'rejection_reason' => $reason,
        ]);

        Log::info('TimesheetRejected', [
            'timesheet_id' => $timesheet->id,
            'approver_id' => $approver->id,
        ]);

        return $timesheet->fresh();
    }

    /**
     * Aggregate hours per (project, employee) for a given month —
     * the data shape used by the monthly summary report and the
     * Excel export the customer wants to see.
     *
     * @return Collection<int, array<string, mixed>>
     */
    public function monthlySummary(int $year, int $month): Collection
    {
        // `client_name` / `service_name` used to live on the projects
        // table as free-text columns. They're now FKs to dedicated
        // reference tables, so we left-join those and alias the joined
        // column back to the legacy key names — the monthly-timesheet
        // blade + Excel export still read `client_name` / `service_name`
        // from this array and don't need to care about the refactor.
        //
        // `Schema::hasTable` guards let the report still work against
        // a pre-refactor database (where `clients` / `services` don't
        // exist yet) — without them, every report hit 500s until the
        // admin runs `migrate:fresh --seed`.
        $hasClients = \Illuminate\Support\Facades\Schema::hasTable('clients');
        $hasServices = \Illuminate\Support\Facades\Schema::hasTable('services');

        $query = DB::table('timesheet_entries as te')
            ->join('timesheets as t', 't.id', '=', 'te.timesheet_id')
            ->join('employees as e', 'e.id', '=', 't.employee_id')
            ->leftJoin('projects as p', 'p.id', '=', 'te.project_id');

        if ($hasClients) {
            $query->leftJoin('clients as c', 'c.id', '=', 'p.client_id');
        }
        if ($hasServices) {
            $query->leftJoin('services as s', 's.id', '=', 'p.service_id');
        }

        $select = [
            'p.id as project_id',
            'p.code as project_code',
            'p.name as project_name',
            $hasClients ? 'c.name_en as client_name' : DB::raw('NULL as client_name'),
            $hasServices ? 's.name_en as service_name' : DB::raw('NULL as service_name'),
            'e.id as employee_id',
            'e.full_name_en as employee_name',
            DB::raw('SUM(te.hours) as total_hours'),
            DB::raw('SUM(te.overtime_hours) as total_overtime'),
        ];

        $groupBy = ['p.id', 'p.code', 'p.name'];
        if ($hasClients) {
            $groupBy[] = 'c.name_en';
        }
        if ($hasServices) {
            $groupBy[] = 's.name_en';
        }
        $groupBy[] = 'e.id';
        $groupBy[] = 'e.full_name_en';

        $rows = $query
            ->where('t.year', $year)
            ->where('t.month', $month)
            ->where('t.status', TimesheetStatus::Approved->value)
            ->select($select)
            ->groupBy($groupBy)
            ->orderBy('p.code')
            ->orderBy('e.full_name_en')
            ->get();

        return collect($rows)->map(fn ($row) => (array) $row);
    }

    // ----------------------------------------------------------------
    // Validation
    // ----------------------------------------------------------------

    /**
     * Validates a bulk-save row set before any DB write happens. The
     * checks here are stricter than the FormRequest because they need
     * cross-row context (e.g. "no day exceeds 24 hours").
     */
    private function validateRows(Timesheet $timesheet, array $rows): void
    {
        $weekStart = $timesheet->week_start_date->copy()->startOfDay();
        $weekEnd = $timesheet->week_end_date->copy()->endOfDay();

        // Allowed projects: ones the employee is currently assigned to.
        // Pulled once and turned into a set for O(1) lookups.
        $allowedProjectIds = $timesheet->employee
            ->projects()
            ->pluck('projects.id')
            ->all();
        $allowedProjectSet = array_flip($allowedProjectIds);

        // Track per-day totals across every row to enforce the 24h cap.
        $dayTotals = [];

        foreach ($rows as $index => $row) {
            $projectId = $row['project_id'] ?? null;
            $category = $row['non_billable_category'] ?? null;

            // Exactly one of (project_id, non_billable_category) must
            // be set. Both means a confused row, neither means a row
            // we don't know how to attribute.
            if (($projectId === null) === ($category === null)) {
                throw new InvalidArgumentException(
                    "Row {$index}: must set exactly one of project_id or non_billable_category.",
                );
            }

            // The project (if any) must be in the employee's assigned set.
            if ($projectId !== null && ! isset($allowedProjectSet[$projectId])) {
                throw new InvalidArgumentException(
                    "Row {$index}: project {$projectId} is not assigned to this employee.",
                );
            }

            // Non-billable category must exist in the database.
            if ($category !== null && ! NonBillableCategoryModel::where('key', $category)->exists()) {
                throw new InvalidArgumentException(
                    "Row {$index}: '{$category}' is not a valid non-billable category.",
                );
            }

            // Date must fall inside this timesheet's week.
            $workDate = Carbon::parse($row['work_date'])->startOfDay();
            if ($workDate->lt($weekStart) || $workDate->gt($weekEnd)) {
                throw new InvalidArgumentException(
                    "Row {$index}: work_date {$workDate->toDateString()} is outside the week {$weekStart->toDateString()}–{$weekEnd->toDateString()}.",
                );
            }

            $hours = (float) ($row['hours'] ?? 0);
            $overtime = (float) ($row['overtime_hours'] ?? 0);

            if ($hours < 0 || $overtime < 0) {
                throw new InvalidArgumentException("Row {$index}: hours cannot be negative.");
            }
            if ($hours > 24) {
                throw new InvalidArgumentException("Row {$index}: hours cannot exceed 24 per day per row.");
            }
            // OT is tracked per-row-per-week in the UI and attached to a
            // single day entry on save. A row's weekly OT can legitimately
            // be up to 7 × 24 = 168 hours if (hypothetically) the engineer
            // only logged OT that week — so the per-entry ceiling is 168,
            // not 24. Anything above that is almost certainly a typo and
            // deserves to be blocked.
            if ($overtime > 168) {
                throw new InvalidArgumentException("Row {$index}: overtime cannot exceed 168 per week per row.");
            }

            // The 24h-per-day cap applies to regular hours only. Overtime
            // is a parallel bucket — which day its entry gets attached to
            // is a storage detail, not a physical "this human worked N
            // hours on that day" claim. Payroll sums overtime_hours across
            // entries filtered by month, and doesn't care which day the
            // entry hit. Including overtime in this sum would spuriously
            // reject legitimate weeks where OT stacks onto a busy day.
            $dayKey = $workDate->toDateString();
            $dayTotals[$dayKey] = ($dayTotals[$dayKey] ?? 0) + $hours;
        }

        foreach ($dayTotals as $day => $total) {
            if ($total > 24) {
                throw new InvalidArgumentException(
                    "Day {$day} total exceeds 24 hours ({$total}h logged across all rows).",
                );
            }
        }
    }

    /**
     * Snap any date to the Sunday at the start of its week.
     *
     * Carbon's `startOfWeek` defaults to Monday, so we shift it
     * explicitly. The customer's existing Excel files run Sunday to
     * Saturday and we have to match.
     */
    private function normaliseToSunday(Carbon $date): Carbon
    {
        return $date->copy()->startOfWeek(Carbon::SUNDAY);
    }
}
