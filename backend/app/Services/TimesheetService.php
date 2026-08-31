<?php

namespace App\Services;

use App\Enums\TimesheetStatus;
use App\Models\NonBillableCategory as NonBillableCategoryModel;
use App\Models\Employee;
use App\Models\Project;
use App\Models\Task;
use App\Models\Timesheet;
use App\Models\TimesheetEntry;
use App\Models\TimesheetEntryTaskAllocation;
use App\Models\User;
use App\Models\WorkRule;
use App\Notifications\ProjectHoursExceededNotification;
use App\Notifications\TimesheetApprovedNotification;
use App\Notifications\TimesheetRejectedNotification;
use App\Notifications\TimesheetSubmittedNotification;
use Carbon\Carbon;
use DomainException;
use Illuminate\Support\Collection;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;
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
    public function __construct(
        private readonly WorkRuleService $workRules,
        private readonly FeatureFlagService $features,
        private readonly ProjectHoursBudgetService $hoursBudget,
        private readonly ManagerScopeService $managerScope,
        private readonly MonthlyCompensationService $compensation,
        private readonly WorkingMonthCalculator $monthCalculator,
        private readonly TimesheetDailyOvertime $dailyOvertime,
    ) {
    }

    /**
     * Get the timesheet for the given employee + week, creating one
     * if it doesn't exist yet. Idempotent.
     */
    public function createOrGetForWeek(Employee $employee, Carbon $weekStart): Timesheet
    {
        $weekStart = $this->normaliseToSunday($weekStart);
        $weekEnd = $weekStart->copy()->addDays(6);
        $weekStartDate = $weekStart->toDateString();

        try {
            return Timesheet::firstOrCreate(
                [
                    'employee_id' => $employee->id,
                    'week_start_date' => $weekStartDate,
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
        } catch (QueryException $e) {
            // A double-click race can hit the unique (employee_id, week_start_date)
            // index between two firstOrCreate calls — fetch the winner instead of 500.
            if ($this->isUniqueConstraintViolation($e)) {
                return Timesheet::query()
                    ->where('employee_id', $employee->id)
                    ->where('week_start_date', $weekStartDate)
                    ->firstOrFail();
            }

            throw $e;
        }
    }

    /**
     * Replace the entries on a timesheet with the supplied rows.
     *
     * Single transaction. The full row set is sent every save (the
     * grid is small enough that we don't need diffing). Old rows are
     * deleted, new rows are inserted, and the parent timesheet's
     * `total_hours` / `total_overtime` are recomputed.
     *
     * The incoming `hours` is the TOTAL hours worked that day on that
     * row. The server splits it into regular + overtime based on the
     * current `work_rules` row (see TimesheetDailyOvertime):
     *   - weekend day → all hours overtime
     *   - other days → first `standard_hours_per_day` across every row
     *     that day are regular; the rest are overtime (FIFO by row order)
     * Any inbound `overtime_hours` is silently ignored.
     *
     * @param  array<int, array{
     *     project_id?: ?string,
     *     non_billable_category?: ?string,
     *     work_date: string,
     *     hours?: float,
     *     notes?: ?string,
     *     task_allocations?: array<int, array{task_id: string, hours: float, notes?: ?string}>,
     * }>  $rows
     * @param  User|null  $actor  The acting user — used to scope task
     *                            allocation visibility (RACI). Null skips
     *                            task-allocation persistence entirely.
     */
    public function bulkSaveEntries(Timesheet $timesheet, array $rows, ?User $actor = null): Timesheet
    {
        if (! $timesheet->isEditable()) {
            throw new DomainException(
                "Timesheet is {$timesheet->status?->value} and cannot be edited.",
            );
        }

        // Task allocations only ride along when the tasks module is on AND
        // we know who is saving (RACI scope needs the actor). When tasks is
        // off the grid sends no allocations and we persist none — the
        // timesheet behaves exactly as it did pre-tasks.
        $allocationsEnabled = $actor !== null && $this->features->isEnabled('tasks');

        $this->validateRows($timesheet, $rows, $allocationsEnabled ? $actor : null);

        $rule = $this->workRules->current();

        // Budget-breach detection only runs when the projects module is
        // on. With it off the grid still saves exactly as before — no
        // warnings, no notifications (CLAUDE.md cross-module rule).
        $budgetEnabled = $this->features->isEnabled('projects');

        // Populated inside the transaction, consumed after it commits.
        $warnings = [];
        $pendingNotifications = [];

        $saved = DB::transaction(function () use ($timesheet, $rows, $rule, $allocationsEnabled, $actor, $budgetEnabled, &$warnings, &$pendingNotifications): Timesheet {
            // Capture the projects that had entries BEFORE the wipe, so a
            // save that removes or shrinks a project's hours can clear a
            // stale breach marker too — not just the projects in the new
            // row set.
            $priorProjectIds = $budgetEnabled
                ? $timesheet->entries()->whereNotNull('project_id')->pluck('project_id')->all()
                : [];

            // Wipe-and-replace is the simplest correct strategy. The
            // grid only has ~30 rows, so the overhead is trivial and
            // it sidesteps the entry-id-tracking the diff approach
            // would require.
            $timesheet->entries()->delete();

            $persistable = [];
            foreach ($rows as $row) {
                $total = (float) ($row['hours'] ?? 0);
                if ($total <= 0) {
                    continue;
                }
                $persistable[] = $row;
            }

            $splits = $this->dailyOvertime->splitRows(
                $persistable,
                (float) $rule->standard_hours_per_day,
                $this->dailyOvertime->weekendDays($rule),
            );

            $totalHours = 0.0;
            $totalOvertime = 0.0;

            foreach ($persistable as $index => $row) {
                $regular = $splits[$index]['hours'];
                $overtime = $splits[$index]['overtime_hours'];

                $projectId = $row['project_id'] ?? null;
                $category = $row['non_billable_category'] ?? null;
                $isBillable = $projectId !== null;

                $entry = TimesheetEntry::create([
                    'timesheet_id' => $timesheet->id,
                    'project_id' => $projectId,
                    'work_date' => $row['work_date'],
                    'hours' => $regular,
                    'overtime_hours' => $overtime,
                    'is_billable' => $isBillable,
                    'non_billable_category' => $category,
                    'notes' => $row['notes'] ?? null,
                ]);

                // Recreate the per-task splits for this cell. They live and
                // die with their entry (FK cascade), so the wipe above
                // already cleared the old ones — we just re-insert.
                if ($allocationsEnabled && ! empty($row['task_allocations'])) {
                    foreach ($row['task_allocations'] as $allocation) {
                        TimesheetEntryTaskAllocation::create([
                            'timesheet_entry_id' => $entry->id,
                            'task_id' => $allocation['task_id'],
                            'hours' => round((float) $allocation['hours'], 2),
                            'notes' => $allocation['notes'] ?? null,
                        ]);
                    }
                }

                $totalHours += $regular;
                $totalOvertime += $overtime;
            }

            $timesheet->update([
                'total_hours' => round($totalHours, 2),
                'total_overtime' => round($totalOvertime, 2),
            ]);

            // Re-evaluate hours-budget breaches for every project this
            // save touched. The `hours_breached_at` transition is written
            // here (inside the transaction) so it's consistent with the
            // entries; the notifications it produces are dispatched after
            // the commit.
            if ($budgetEnabled) {
                [$warnings, $pendingNotifications] = $this->evaluateBudgetBreaches(
                    $rows,
                    $priorProjectIds,
                    $actor,
                );
            }

            return $timesheet->fresh([
                'entries.project.client',
                'entries.project.service',
                'entries.project.projectKind',
                'entries.taskAllocations.task.status',
                'entries.taskAllocations.task.project',
            ]);
        });

        // Dispatch outside the transaction so a queue/driver hiccup can't
        // roll back saved hours. Each breach was recorded exactly once via
        // `hours_breached_at`, so this loop fires once per under→over
        // crossing — never again until the project drops back under.
        foreach ($pendingNotifications as $payload) {
            foreach ($payload['recipients'] as $recipient) {
                $recipient->notify($payload['notification']);
            }
        }

        // Surface the live over-budget warnings to the grid via a
        // transient attribute that TimesheetResource emits as `warnings`.
        $saved->setAttribute('budget_warnings', $warnings);

        return $saved;
    }

    /**
     * Re-apply the daily/weekend split to stored entries (hours + overtime
     * combined as the cell total). Used to backfill sheets saved under the
     * old "store everything as regular" model without a re-save.
     */
    public function recomputeStoredSplit(Timesheet $timesheet): Timesheet
    {
        $rule = $this->workRules->current();
        $entries = $timesheet->entries()
            ->orderBy('work_date')
            ->orderBy('id')
            ->get();

        $rows = $entries->map(fn (TimesheetEntry $entry): array => [
            'work_date' => $entry->work_date->toDateString(),
            'hours' => (float) $entry->hours,
            'overtime_hours' => (float) $entry->overtime_hours,
        ])->all();

        $splits = $this->dailyOvertime->splitRows(
            $rows,
            (float) $rule->standard_hours_per_day,
            $this->dailyOvertime->weekendDays($rule),
        );

        $totalHours = 0.0;
        $totalOvertime = 0.0;

        foreach ($entries as $index => $entry) {
            $regular = $splits[$index]['hours'];
            $overtime = $splits[$index]['overtime_hours'];
            $entry->update([
                'hours' => $regular,
                'overtime_hours' => $overtime,
            ]);
            $totalHours += $regular;
            $totalOvertime += $overtime;
        }

        $timesheet->update([
            'total_hours' => round($totalHours, 2),
            'total_overtime' => round($totalOvertime, 2),
        ]);

        return $timesheet->fresh(['entries']);
    }

    /**
     * Re-evaluate hours-budget breaches for the projects a bulk-save
     * touched (the union of projects in the new rows and projects that
     * had entries before the wipe). Runs inside the save transaction.
     *
     * For each affected project it compares the team-wide all-non-rejected
     * total against the resolved estimate and:
     *   - over + not previously breached → stamp `hours_breached_at`,
     *     queue a once-per-breach notification to the saving engineer and
     *     the project manager, and add a live grid warning;
     *   - over + already breached → add a warning only (no re-notify);
     *   - at/under + previously breached → clear `hours_breached_at` so a
     *     later re-crossing notifies again.
     *
     * @param  array<int, array<string, mixed>>  $rows
     * @param  array<int, string>  $priorProjectIds
     * @return array{0: array<int, array<string, mixed>>, 1: array<int, array{recipients: \Illuminate\Support\Collection<int, User>, notification: ProjectHoursExceededNotification}>}
     */
    private function evaluateBudgetBreaches(array $rows, array $priorProjectIds, ?User $actor): array
    {
        $newProjectIds = collect($rows)->pluck('project_id')->filter()->all();
        $affectedIds = collect($priorProjectIds)
            ->merge($newProjectIds)
            ->filter()
            ->unique()
            ->values()
            ->all();

        if ($affectedIds === []) {
            return [[], []];
        }

        $projects = Project::query()
            ->with(['projectManager.user', 'managers.user'])
            ->whereIn('id', $affectedIds)
            ->get();

        // One grouped query for the whole touched set — entries inserted
        // earlier in this transaction are visible on the same connection.
        $logged = $this->hoursBudget->loggedHoursForProjects($affectedIds);

        $warnings = [];
        $pending = [];

        foreach ($projects as $project) {
            $hours = $logged[$project->id] ?? 0.0;
            $snapshot = $this->hoursBudget->snapshot($project, $hours);
            $wasBreached = $project->hours_breached_at !== null;

            if ($snapshot['is_over']) {
                $warnings[] = [
                    'project_id' => $project->id,
                    'code' => $project->code,
                    'name' => $project->name,
                    'estimated_hours' => $snapshot['estimated_hours'],
                    'actual_hours' => $snapshot['actual_hours'],
                    'over_by' => $snapshot['over_by'],
                ];

                if (! $wasBreached) {
                    $project->update(['hours_breached_at' => now()]);

                    // Key by user id so the saving engineer who is also the
                    // PM only gets one notification.
                    $recipients = collect();
                    if ($actor !== null) {
                        $recipients->put($actor->id, $actor);
                    }
                    foreach ($project->managers as $manager) {
                        $pmUser = $manager->user;
                        if ($pmUser !== null) {
                            $recipients->put($pmUser->id, $pmUser);
                        }
                    }

                    if ($recipients->count() === ($actor !== null ? 1 : 0)) {
                        $pmUser = $project->projectManager?->user;
                        if ($pmUser !== null) {
                            $recipients->put($pmUser->id, $pmUser);
                        }
                    }

                    if ($recipients->isNotEmpty()) {
                        $pending[] = [
                            'recipients' => $recipients->values(),
                            'notification' => new ProjectHoursExceededNotification(
                                $project,
                                (float) $snapshot['estimated_hours'],
                                $snapshot['actual_hours'],
                                $snapshot['over_by'],
                            ),
                        ];
                    }
                }
            } elseif ($wasBreached) {
                $project->update(['hours_breached_at' => null]);
            }
        }

        return [$warnings, $pending];
    }

    /**
     * @deprecated Overtime is classified monthly — entries store totals only.
     *
     * @return array{0: float, 1: float}
     */
    public function splitHours(float $total, string $workDate, WorkRule $rule): array
    {
        if ($total <= 0) {
            return [0.0, 0.0];
        }

        return [round($total, 2), 0.0];
    }

    /**
     * Engineer marks the timesheet ready for review.
     */
    public function submit(Timesheet $timesheet, ?User $actor = null): Timesheet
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

        $this->notifyReviewersOfSubmission($timesheet, $actor);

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

        $this->notifyEmployee($timesheet, $approver, new TimesheetApprovedNotification($timesheet, $approver));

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

        $this->notifyEmployee($timesheet, $approver, new TimesheetRejectedNotification($timesheet, $approver, $reason));

        return $timesheet->fresh();
    }

    /**
     * Tell this employee's reviewers there is a week waiting for them.
     *
     * The audience is ManagerScopeService::reviewersFor — the PMs of projects
     * the employee is staffed on, plus every active admin — so each recipient
     * can actually open the sheet from their own reach-scoped review queue.
     * Routing this through the shared definition rather than a local query is
     * what keeps it in step with leave review; a recipient whose inbox cannot
     * open the record is worse than no notification at all.
     *
     * The submitter is excluded: a manager filing their own week must not be
     * asked to review it, and they can never approve it anyway.
     */
    private function notifyReviewersOfSubmission(Timesheet $timesheet, ?User $actor): void
    {
        $timesheet->loadMissing('employee');
        $employee = $timesheet->employee;

        if ($employee === null) {
            return;
        }

        $recipients = $this->managerScope->reviewersFor($employee)
            ->reject(fn (User $u) => $actor !== null && $u->id === $actor->id)
            ->unique('id')
            ->values();

        if ($recipients->isEmpty()) {
            return;
        }

        $notification = new TimesheetSubmittedNotification($timesheet, $employee->display_name);

        // Deferred so a rollback can't leave a bell row for a submission that
        // never persisted. Outside a transaction this runs immediately.
        DB::afterCommit(fn () => Notification::send($recipients, $notification));
    }

    /**
     * Tell the sheet's owner about a reviewer's decision.
     *
     * Skipped when the actor IS the owner — self-review is blocked upstream,
     * but a bell for your own click would be noise even if it slipped through.
     */
    private function notifyEmployee(
        Timesheet $timesheet,
        User $actor,
        \Illuminate\Notifications\Notification $notification,
    ): void {
        $timesheet->loadMissing('employee.user');
        $owner = $timesheet->employee?->user;

        if ($owner === null || $owner->id === $actor->id || $owner->isSuspended()) {
            return;
        }

        DB::afterCommit(fn () => $owner->notify($notification));
    }

    /**
     * Aggregate hours per (project, employee) for a given month —
     * the data shape used by the monthly summary report and the
     * Excel export the customer wants to see.
     *
     * `$employeeIds` narrows the result to the given employees — used
     * by the manager view, which is restricted to the manager's team.
     * `$projectIds` further restricts rows to those projects (hours on
     * other PMs' work are dropped). Pass null for either to mean "no
     * scope" (admin view). An empty array for either is "match nothing".
     *
     * @param  array<int, string>|null  $employeeIds
     * @param  array<int, string>|null  $projectIds
     * @return Collection<int, array<string, mixed>>
     */
    public function monthlySummary(int $year, int $month, ?array $employeeIds = null, ?array $projectIds = null): Collection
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
            DB::raw('SUM(te.hours + te.overtime_hours) as total_hours'),
            DB::raw('0 as total_overtime'),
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

        $query
            ->where('t.year', $year)
            ->where('t.month', $month)
            ->where('t.status', TimesheetStatus::Approved->value);

        if ($employeeIds !== null) {
            // Empty list means "no team to scope to" — short-circuit
            // before hitting the DB rather than emitting `IN ()`.
            if (count($employeeIds) === 0) {
                return collect();
            }
            $query->whereIn('e.id', $employeeIds);
        }

        if ($projectIds !== null) {
            if (count($projectIds) === 0) {
                return collect();
            }
            $query->whereIn('te.project_id', $projectIds);
        }

        $rows = $query
            ->select($select)
            ->groupBy($groupBy)
            ->orderBy('p.code')
            ->orderBy('e.full_name_en')
            ->get();

        $start = $this->monthCalculator->monthStart($year, $month);
        $end = $this->monthCalculator->monthEnd($year, $month);

        $employeeOt = [];
        $employeeLogged = [];

        foreach ($rows->pluck('employee_id')->unique() as $employeeId) {
            $employee = Employee::with('employeeType')->find($employeeId);
            if (! $employee) {
                continue;
            }

            $classified = $this->compensation->computeForEmployee($employee, $start, $end);
            $employeeOt[$employeeId] = (float) $classified['overtime_hours'];
            $employeeLogged[$employeeId] = (float) $classified['logged_hours'];
        }

        return collect($rows)->map(function ($row) use ($employeeOt, $employeeLogged) {
            $data = (array) $row;
            $employeeId = $data['employee_id'];
            $rowHours = (float) $data['total_hours'];
            $empLogged = $employeeLogged[$employeeId] ?? 0.0;
            $empOt = $employeeOt[$employeeId] ?? 0.0;

            $data['total_overtime'] = $empLogged > 0
                ? round($empOt * ($rowHours / $empLogged), 2)
                : 0.0;

            return $data;
        });
    }

    // ----------------------------------------------------------------
    // Validation
    // ----------------------------------------------------------------

    /**
     * Validates a bulk-save row set before any DB write happens. The
     * checks here are stricter than the FormRequest because they need
     * cross-row context (e.g. "no day exceeds 24 hours").
     *
     * `$allocationActor`, when non-null, switches on task-allocation
     * validation: every allocated task must be visible to that user
     * (RACI/role scope, same rule as `GET /projects/{project}/tasks`),
     * belong to the row's project, and the per-row allocation hours must
     * sum exactly to the cell's hours. Null means "ignore allocations".
     */
    private function validateRows(Timesheet $timesheet, array $rows, ?User $allocationActor = null): void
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

        // Pre-resolve every allocated task the actor is allowed to see, in
        // one query, keyed by id → project_id. A task_id absent from this
        // map is either unknown or outside the actor's RACI scope; both are
        // rejected below. Empty when allocations are off.
        $visibleTaskProjects = $this->resolveVisibleTaskProjects($rows, $allocationActor);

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

            if ($hours < 0) {
                throw new InvalidArgumentException("Row {$index}: hours cannot be negative.");
            }
            if ($hours > 24) {
                throw new InvalidArgumentException("Row {$index}: hours cannot exceed 24 per day per row.");
            }

            // Per-task allocations (only when the tasks module is on and we
            // have an actor to scope visibility against).
            if ($allocationActor !== null) {
                $this->validateRowAllocations($index, $row, $projectId, $hours, $visibleTaskProjects);
            }

            // The cap is on TOTAL hours per day across all rows. Since
            // the server splits each row's `hours` into regular + OT,
            // this is the only physical-time check we need.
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
     * One query that returns id → project_id for every task referenced by
     * any row's allocations that the actor is allowed to see. Used to
     * enforce both existence/visibility and task↔project matching without
     * a query per allocation.
     *
     * @param  array<int, array<string, mixed>>  $rows
     * @return array<string, string>  task_id => project_id
     */
    private function resolveVisibleTaskProjects(array $rows, ?User $actor): array
    {
        if ($actor === null) {
            return [];
        }

        $taskIds = [];
        foreach ($rows as $row) {
            foreach ($row['task_allocations'] ?? [] as $allocation) {
                if (! empty($allocation['task_id'])) {
                    $taskIds[$allocation['task_id']] = true;
                }
            }
        }

        if ($taskIds === []) {
            return [];
        }

        return Task::query()
            ->forUser($actor)
            ->whereIn('id', array_keys($taskIds))
            ->pluck('project_id', 'id')
            ->all();
    }

    /**
     * Validate one row's task allocations against the resolved visible-task
     * map: each task must be visible + belong to the row's project, the row
     * must be billable, no task may repeat, and the allocation hours must
     * sum exactly to the cell's hours (strict equality — the UI derives the
     * cell total from the allocations, so a mismatch is a client bug).
     *
     * @param  array<string, mixed>  $row
     * @param  array<string, string>  $visibleTaskProjects
     */
    private function validateRowAllocations(
        int $index,
        array $row,
        ?string $projectId,
        float $cellHours,
        array $visibleTaskProjects,
    ): void {
        $allocations = $row['task_allocations'] ?? [];

        if (empty($allocations)) {
            return;
        }

        // Non-billable rows (no project) can't carry task allocations.
        if ($projectId === null) {
            throw new InvalidArgumentException(
                "Row {$index}: non-billable rows cannot carry task allocations.",
            );
        }

        $sum = 0.0;
        $seenTaskIds = [];

        foreach ($allocations as $allocation) {
            $taskId = $allocation['task_id'] ?? null;

            if ($taskId === null || ! array_key_exists($taskId, $visibleTaskProjects)) {
                throw new InvalidArgumentException(
                    "Row {$index}: task {$taskId} does not exist or is not visible to you.",
                );
            }

            if ($visibleTaskProjects[$taskId] !== $projectId) {
                throw new InvalidArgumentException(
                    "Row {$index}: task {$taskId} does not belong to project {$projectId}.",
                );
            }

            if (isset($seenTaskIds[$taskId])) {
                throw new InvalidArgumentException(
                    "Row {$index}: task {$taskId} is allocated more than once in the same cell.",
                );
            }
            $seenTaskIds[$taskId] = true;

            $sum += (float) ($allocation['hours'] ?? 0);
        }

        // Strict equality with a small tolerance for float noise (the grid
        // works in 0.25h steps so 0.01 is plenty).
        if (abs($sum - $cellHours) > 0.01) {
            throw new InvalidArgumentException(
                "Row {$index}: task allocations sum to {$sum}h but the cell total is {$cellHours}h — they must match.",
            );
        }
    }

    // ----------------------------------------------------------------
    // Salary preview
    // ----------------------------------------------------------------

    /**
     * Compute regular + overtime pay for a single timesheet (one week).
     * Returns hours, hourly rate, and pay-piaster breakdowns suitable
     * for direct rendering on the grid header.
     *
     * @return array{
     *     regular_hours: float,
     *     overtime_hours: float,
     *     hourly_rate_piasters: int,
     *     overtime_multiplier: float,
     *     regular_pay_piasters: int,
     *     overtime_pay_piasters: int,
     *     total_pay_piasters: int,
     * }
     */
    public function weeklySalary(Timesheet $timesheet): array
    {
        $employee = $timesheet->employee()->with('employeeType')->first();
        $weekStart = $timesheet->week_start_date->copy()->startOfDay();
        $weekEnd = $timesheet->week_end_date->copy()->startOfDay();

        $regularHours = 0.0;
        $overtimeHours = 0.0;

        $cursor = $weekStart->copy()->startOfMonth();
        while ($cursor->lte($weekEnd)) {
            $year = (int) $cursor->year;
            $month = (int) $cursor->month;
            $monthStart = $this->monthCalculator->monthStart($year, $month);
            $monthEnd = $this->monthCalculator->monthEnd($year, $month);
            $filterStart = $weekStart->greaterThan($monthStart) ? $weekStart->copy() : $monthStart->copy();
            $filterEnd = $weekEnd->lessThan($monthEnd) ? $weekEnd->copy() : $monthEnd->copy();

            if ($filterStart->lte($filterEnd)) {
                $slice = $this->compensation->classifyForDateFilter(
                    $employee,
                    $year,
                    $month,
                    $filterStart,
                    $filterEnd,
                );
                $regularHours += $slice['regular_hours'];
                $overtimeHours += $slice['overtime_hours'];
            }

            $cursor = $monthEnd->copy()->addDay()->startOfMonth();
        }

        $monthStart = $this->monthCalculator->monthStart((int) $weekStart->year, (int) $weekStart->month);
        $monthEnd = $this->monthCalculator->monthEnd((int) $weekStart->year, (int) $weekStart->month);
        $monthCalc = $this->compensation->computeForEmployee($employee, $monthStart, $monthEnd);

        $weekLogged = $regularHours + $overtimeHours;
        $monthLogged = (float) $monthCalc['logged_hours'];
        $multiplier = (float) $monthCalc['overtime_multiplier'];

        if ($monthLogged > 0 && $weekLogged > 0) {
            $regularPay = (int) round($monthCalc['regular_pay_piasters'] * ($regularHours / max($monthCalc['regular_hours'], 0.0001)));
            $overtimePay = (int) round($monthCalc['overtime_pay_piasters'] * ($overtimeHours / max($monthCalc['overtime_hours'], 0.0001)));
            if ($monthCalc['overtime_hours'] <= 0) {
                $overtimePay = 0;
            }
            if ($monthCalc['regular_hours'] <= 0) {
                $regularPay = (int) round($monthCalc['total_pay_piasters'] * ($weekLogged / $monthLogged));
                $overtimePay = 0;
            }
        } else {
            $regularPay = 0;
            $overtimePay = 0;
        }

        return [
            'regular_hours' => round($regularHours, 2),
            'overtime_hours' => round($overtimeHours, 2),
            'hourly_rate_piasters' => (int) ($monthCalc['hourly_rate_piasters'] ?? $employee->hourly_rate_piasters),
            'overtime_multiplier' => $multiplier,
            'regular_pay_piasters' => $regularPay,
            'overtime_pay_piasters' => $overtimePay,
            'total_pay_piasters' => $regularPay + $overtimePay,
        ];
    }

    /**
     * One row per employee with hours + pay totals for the given month.
     *
     * @return Collection<int, array<string, mixed>>
     */
    public function monthlySalaries(int $year, int $month): Collection
    {
        $start = $this->monthCalculator->monthStart($year, $month);
        $end = $this->monthCalculator->monthEnd($year, $month);

        $employeeIds = DB::table('timesheet_entries as te')
            ->join('timesheets as t', 't.id', '=', 'te.timesheet_id')
            ->whereBetween('te.work_date', [$start->toDateString(), $end->toDateString()])
            ->where('t.status', TimesheetStatus::Approved->value)
            ->distinct()
            ->pluck('t.employee_id');

        return $employeeIds->map(function (string $employeeId) use ($start, $end): array {
            $employee = Employee::with('employeeType')->find($employeeId);
            if (! $employee) {
                return [];
            }

            $calc = $this->compensation->computeForEmployee($employee, $start, $end);

            return [
                'employee_id' => $employee->id,
                'employee_name' => $employee->full_name_en,
                'regular_hours' => $calc['regular_hours'],
                'overtime_hours' => $calc['overtime_hours'],
                'hourly_rate_piasters' => $calc['hourly_rate_piasters'],
                'overtime_multiplier' => $calc['overtime_multiplier'],
                'regular_pay_piasters' => $calc['regular_pay_piasters'],
                'overtime_pay_piasters' => $calc['overtime_pay_piasters'],
                'total_pay_piasters' => $calc['total_pay_piasters'],
            ];
        })->filter()->values();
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

    private function isUniqueConstraintViolation(QueryException $exception): bool
    {
        $sqlState = $exception->errorInfo[0] ?? null;

        return $sqlState === '23000' || str_contains($exception->getMessage(), 'Duplicate entry');
    }
}
