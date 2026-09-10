<?php

namespace App\Services;

use App\Enums\TimesheetStatus;
use App\Exceptions\LockedTimesheetDateException;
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
use App\Notifications\TimesheetReopenedNotification;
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
    ) {
    }

    /**
     * Get the timesheet segment that owns the given day, creating one if it
     * doesn't exist yet. Idempotent.
     *
     * `$date` is the day the engineer wants to log, NOT a week start — a
     * timesheet row is a week clipped to a calendar month, so 3 Sep resolves
     * to the 1–5 Sep segment rather than snapping back to the 30 Aug Sunday.
     * See {@see TimesheetWeekSegment}.
     */
    public function createOrGetForWeek(Employee $employee, Carbon $date): Timesheet
    {
        $segment = TimesheetWeekSegment::containing($date);
        $weekStartDate = $segment->startDate();

        try {
            return Timesheet::firstOrCreate(
                [
                    'employee_id' => $employee->id,
                    'week_start_date' => $weekStartDate,
                ],
                [
                    'week_end_date' => $segment->endDate(),
                    'month' => $segment->month(),
                    'year' => $segment->year(),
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
     * row and is stored as-is. Regular vs overtime is NOT a property of
     * a stored row — it depends on how much of the employee's calendar
     * month commitment is already filled — so it is classified at read
     * time by MonthlyCompensationService::classifyTimesheetHours() and
     * `overtime_hours` is persisted as 0. Any inbound `overtime_hours`
     * is silently ignored.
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
        if (! $timesheet->hasOpenDays()) {
            throw new DomainException(
                "Timesheet is locked through {$timesheet->submitted_through?->toDateString()} — "
                . 'the whole week is under review or approved.',
            );
        }

        // Task allocations only ride along when the tasks module is on AND
        // we know who is saving (RACI scope needs the actor). When tasks is
        // off the grid sends no allocations and we persist none — the
        // timesheet behaves exactly as it did pre-tasks.
        $allocationsEnabled = $actor !== null && $this->features->isEnabled('tasks');

        $this->validateRows($timesheet, $rows, $allocationsEnabled ? $actor : null);

        // Budget-breach detection only runs when the projects module is
        // on. With it off the grid still saves exactly as before — no
        // warnings, no notifications (CLAUDE.md cross-module rule).
        $budgetEnabled = $this->features->isEnabled('projects');

        // Populated inside the transaction, consumed after it commits.
        $warnings = [];
        $pendingNotifications = [];

        $saved = DB::transaction(function () use ($timesheet, $rows, $allocationsEnabled, $actor, $budgetEnabled, &$warnings, &$pendingNotifications): Timesheet {
            // Capture the projects that had entries BEFORE the wipe, so a
            // save that removes or shrinks a project's hours can clear a
            // stale breach marker too — not just the projects in the new
            // row set.
            $priorProjectIds = $budgetEnabled
                ? $timesheet->entries()->whereNotNull('project_id')->pluck('project_id')->all()
                : [];

            // Wipe-and-replace, but only across the OPEN range. The grid
            // has ~30 rows so the overhead is trivial and it sidesteps the
            // entry-id tracking a diff would need — yet everything on or
            // before `submitted_through` is under review or already paid,
            // so it must survive untouched. validateRows has already
            // refused any incoming row that targets a locked day, so the
            // delete and the insert below cover exactly the same dates.
            $openFrom = $timesheet->openFrom()->toDateString();
            $timesheet->entries()->where('work_date', '>=', $openFrom)->delete();

            $persistable = [];
            foreach ($rows as $row) {
                $total = (float) ($row['hours'] ?? 0);
                if ($total <= 0) {
                    continue;
                }
                $persistable[] = $row;
            }

            foreach ($persistable as $row) {
                $logged = round((float) ($row['hours'] ?? 0), 2);

                $projectId = $row['project_id'] ?? null;
                $category = $row['non_billable_category'] ?? null;
                $isBillable = $projectId !== null;

                $entry = TimesheetEntry::create([
                    'timesheet_id' => $timesheet->id,
                    'project_id' => $projectId,
                    'work_date' => $row['work_date'],
                    'hours' => $logged,
                    'overtime_hours' => 0,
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

            }

            // Summed from the DB rather than the rows we just inserted:
            // with a partial save those rows are only the open range, and
            // the locked entries that survived the delete are just as much
            // part of the week's total.
            //
            // `total_overtime` is a read-time classification, not a stored
            // fact — see classifyTimesheetHours(). The column keeps the
            // zero so nothing reads a stale daily split out of the DB.
            $storedHours = (float) $timesheet->entries()->sum('hours');

            $timesheet->update([
                'total_hours' => round($storedHours, 2),
                'total_overtime' => 0,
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
     * Fold any stored overtime split back into `hours` so a row holds the
     * plain logged total again. Sheets written under the old daily/weekend
     * split model carry a split that no longer means anything — regular vs
     * overtime is classified at read time against the monthly commitment
     * (MonthlyCompensationService::classifyTimesheetHours).
     */
    public function collapseStoredSplit(Timesheet $timesheet): Timesheet
    {
        $entries = $timesheet->entries()
            ->orderBy('work_date')
            ->orderBy('id')
            ->get();

        $totalHours = 0.0;

        foreach ($entries as $entry) {
            $logged = round((float) $entry->hours + (float) $entry->overtime_hours, 2);

            if ((float) $entry->hours !== $logged || (float) $entry->overtime_hours !== 0.0) {
                $entry->update([
                    'hours' => $logged,
                    'overtime_hours' => 0,
                ]);
            }

            $totalHours += $logged;
        }

        $timesheet->update([
            'total_hours' => round($totalHours, 2),
            'total_overtime' => 0,
        ]);

        return $timesheet->fresh(['entries']);
    }

    /**
     * Stamp the month-classified regular/overtime split onto timesheets
     * (and their loaded entries) so the resources can emit it.
     *
     * Used by show / salary / employee-detail — the review list uses
     * attachWeeklyListHours instead.
     *
     * @param  iterable<Timesheet>|Timesheet  $timesheets
     * @param  list<string>|null  $projectIds  Scope for `filtered_*` hours.
     */
    public function attachClassifiedHours(iterable|Timesheet $timesheets, ?array $projectIds = null): void
    {
        $sheets = $timesheets instanceof Timesheet ? [$timesheets] : $timesheets;
        $sheets = $sheets instanceof Collection ? $sheets->all() : (is_array($sheets) ? $sheets : iterator_to_array($sheets));

        if ($sheets === []) {
            return;
        }

        $ids = array_values(array_filter(array_map(
            fn (Timesheet $sheet): ?string => $sheet->id,
            $sheets,
        )));

        $classified = $this->compensation->classifyTimesheetHours($ids, $projectIds);

        foreach ($sheets as $sheet) {
            $split = $classified[$sheet->id] ?? [
                'regular_hours' => round((float) $sheet->total_hours + (float) $sheet->total_overtime, 2),
                'overtime_hours' => 0.0,
                'filtered_regular_hours' => 0.0,
                'filtered_overtime_hours' => 0.0,
                'entries' => [],
                'months' => [],
                'holidays' => [],
                'leaves' => [],
            ];

            $sheet->setAttribute('classified_regular_hours', $split['regular_hours']);
            $sheet->setAttribute('classified_overtime_hours', $split['overtime_hours']);
            $sheet->setAttribute('classified_months', $split['months']);
            $sheet->setAttribute('classified_holidays', $split['holidays'] ?? []);
            $sheet->setAttribute('classified_leaves', $split['leaves'] ?? []);
            $this->attachDisplayHoursPerDay($sheet);

            if ($projectIds !== null) {
                $sheet->setAttribute('classified_filtered_regular_hours', $split['filtered_regular_hours']);
                $sheet->setAttribute('classified_filtered_overtime_hours', $split['filtered_overtime_hours']);
            }

            if (! $sheet->relationLoaded('entries')) {
                continue;
            }

            foreach ($sheet->entries as $entry) {
                $entrySplit = $split['entries'][$entry->id] ?? null;
                $logged = round((float) $entry->hours + (float) $entry->overtime_hours, 2);

                $entry->setAttribute(
                    'classified_regular_hours',
                    $entrySplit['regular_hours'] ?? $logged,
                );
                $entry->setAttribute(
                    'classified_overtime_hours',
                    $entrySplit['overtime_hours'] ?? 0.0,
                );
            }
        }
    }

    /**
     * Stamp a weekly working-days Hours / OT split onto list rows.
     *
     * Unlike attachClassifiedHours this does not burn the monthly
     * commitment: Hours = min(logged, working_days × hours_per_day)
     * after weekends, public holidays, and approved paid leave, and
     * OT is the remainder. Freelance has no cap. A project filter applies
     * the cap to those project hours only.
     *
     * @param  iterable<Timesheet>|Timesheet  $timesheets
     * @param  list<string>|null  $projectIds
     */
    public function attachWeeklyListHours(iterable|Timesheet $timesheets, ?array $projectIds = null): void
    {
        $sheets = $timesheets instanceof Timesheet ? [$timesheets] : $timesheets;
        $sheets = $sheets instanceof Collection ? $sheets->all() : (is_array($sheets) ? $sheets : iterator_to_array($sheets));

        if ($sheets === []) {
            return;
        }

        $filter = is_array($projectIds) ? array_flip($projectIds) : null;

        $ids = array_values(array_filter(array_map(
            fn (Timesheet $sheet): ?string => $sheet->id,
            $sheets,
        )));

        $entriesBySheet = DB::table('timesheet_entries')
            ->whereIn('timesheet_id', $ids)
            ->get(['timesheet_id', 'project_id', 'hours', 'overtime_hours'])
            ->groupBy('timesheet_id');

        foreach ($sheets as $sheet) {
            $sheet->loadMissing(['employee.employeeType']);
            $this->attachDisplayHoursPerDay($sheet);

            $employee = $sheet->employee;
            $loggedAll = 0.0;
            $loggedFiltered = 0.0;

            // Always read from the table, not the eager-loaded relation —
            // a manager list constrains `entries` to led projects, but
            // `total_hours` is still the whole week.
            foreach ($entriesBySheet->get($sheet->id, collect()) as $entry) {
                $total = round((float) $entry->hours + (float) $entry->overtime_hours, 2);
                $loggedAll += $total;
                if ($filter !== null
                    && $entry->project_id !== null
                    && isset($filter[$entry->project_id])
                ) {
                    $loggedFiltered += $total;
                }
            }

            $cap = $employee
                ? $this->compensation->weeklyHourCap(
                    $employee,
                    $sheet->week_start_date->copy()->startOfDay(),
                    $sheet->week_end_date->copy()->startOfDay(),
                )
                : null;

            $allSplit = $this->splitAgainstWeeklyCap($loggedAll, $cap);
            $sheet->setAttribute('classified_regular_hours', $allSplit['regular']);
            $sheet->setAttribute('classified_overtime_hours', $allSplit['overtime']);

            if ($filter !== null) {
                $filteredSplit = $this->splitAgainstWeeklyCap($loggedFiltered, $cap);
                $sheet->setAttribute('classified_filtered_regular_hours', $filteredSplit['regular']);
                $sheet->setAttribute('classified_filtered_overtime_hours', $filteredSplit['overtime']);
            }
        }
    }

    /**
     * Monthly working / overtime KPIs for the full filtered timesheet set
     * (not one page). Same classification payroll uses.
     *
     * @param  list<string>  $timesheetIds
     * @param  list<string>|null  $projectIds
     * @return array{
     *     working_hours: float,
     *     overtime_hours: float,
     *     total_hours: float,
     *     submitted: int,
     *     approved: int,
     *     rejected: int,
     *     review_total: int,
     *     draft_hours: float,
     *     submitted_hours: float,
     *     approved_hours: float,
     *     rejected_hours: float
     * }
     */
    public function listHoursKpis(array $timesheetIds, ?array $projectIds = null): array
    {
        $empty = [
            'working_hours' => 0.0,
            'overtime_hours' => 0.0,
            'total_hours' => 0.0,
            'submitted' => 0,
            'approved' => 0,
            'rejected' => 0,
            'review_total' => 0,
            'draft_hours' => 0.0,
            'submitted_hours' => 0.0,
            'approved_hours' => 0.0,
            'rejected_hours' => 0.0,
        ];

        if ($timesheetIds === []) {
            return $empty;
        }

        $classified = $this->compensation->classifyTimesheetHours($timesheetIds, $projectIds);
        $sheets = Timesheet::query()
            ->whereIn('id', $timesheetIds)
            ->get(['id', 'status']);

        $useFilter = $projectIds !== null;
        $working = 0.0;
        $overtime = 0.0;
        $submitted = 0;
        $approved = 0;
        $rejected = 0;
        $draftHours = 0.0;
        $submittedHours = 0.0;
        $approvedHours = 0.0;
        $rejectedHours = 0.0;

        foreach ($sheets as $sheet) {
            $split = $classified[$sheet->id] ?? [
                'regular_hours' => 0.0,
                'overtime_hours' => 0.0,
                'filtered_regular_hours' => 0.0,
                'filtered_overtime_hours' => 0.0,
            ];

            $regular = $useFilter
                ? (float) $split['filtered_regular_hours']
                : (float) $split['regular_hours'];
            $ot = $useFilter
                ? (float) $split['filtered_overtime_hours']
                : (float) $split['overtime_hours'];
            $logged = $regular + $ot;

            $working += $regular;
            $overtime += $ot;

            $status = $sheet->status instanceof TimesheetStatus
                ? $sheet->status
                : TimesheetStatus::tryFrom((string) $sheet->status);

            if ($status === TimesheetStatus::Draft) {
                $draftHours += $logged;
            } elseif ($status === TimesheetStatus::Submitted) {
                $submitted++;
                $submittedHours += $logged;
            } elseif ($status === TimesheetStatus::Approved) {
                $approved++;
                $approvedHours += $logged;
            } elseif ($status === TimesheetStatus::Rejected) {
                $rejected++;
                $rejectedHours += $logged;
            }
        }

        return [
            'working_hours' => round($working, 2),
            'overtime_hours' => round($overtime, 2),
            'total_hours' => round($working + $overtime, 2),
            'submitted' => $submitted,
            'approved' => $approved,
            'rejected' => $rejected,
            'review_total' => $submitted + $approved + $rejected,
            'draft_hours' => round($draftHours, 2),
            'submitted_hours' => round($submittedHours, 2),
            'approved_hours' => round($approvedHours, 2),
            'rejected_hours' => round($rejectedHours, 2),
        ];
    }

    /**
     * @return array{regular: float, overtime: float}
     */
    private function splitAgainstWeeklyCap(float $logged, ?float $cap): array
    {
        $logged = round($logged, 2);
        if ($cap === null) {
            return ['regular' => $logged, 'overtime' => 0.0];
        }

        $regular = round(min($logged, max(0.0, $cap)), 2);

        return [
            'regular' => $regular,
            'overtime' => round(max(0.0, $logged - $regular), 2),
        ];
    }

    private function attachDisplayHoursPerDay(Timesheet $sheet): void
    {
        $employee = $sheet->employee;
        if (! $employee) {
            $sheet->loadMissing('employee.employeeType');
            $employee = $sheet->employee;
        } else {
            $employee->loadMissing('employeeType');
        }

        $sheet->setAttribute(
            'display_hours_per_day',
            $employee
                ? $this->compensation->displayDailyHours($employee)
                : (float) $this->workRules->current()->standard_hours_per_day,
        );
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
     * Engineer marks part (or all) of the week ready for review.
     *
     * `$through` is the cut-off: days up to and including it lock, days
     * after it stay editable. Null means the whole week, which is what the
     * endpoint did before partial submit existed — the parameter is
     * additive so an older client keeps working unchanged.
     *
     * Deliberately NOT allowed while a submission is already pending. The
     * engineer can keep logging the open tail; letting the range grow under
     * a reviewer who has the sheet open is a review-integrity problem, and
     * the pain this feature fixes (being unable to LOG the rest of the week)
     * is already gone.
     */
    public function submit(Timesheet $timesheet, ?Carbon $through = null, ?User $actor = null): Timesheet
    {
        $submitted = DB::transaction(function () use ($timesheet, $through): Timesheet {
            // Re-read under a row lock: a double-clicked Submit must not
            // walk the watermark forward twice.
            $sheet = Timesheet::whereKey($timesheet->id)->lockForUpdate()->firstOrFail();

            // Gate on the WATERMARKS, not on the status.
            //
            // After a partial approval the sheet is `approved` while the tail
            // is still the engineer's to finish — submitting that tail is the
            // whole point of the feature, so status alone cannot decide. Only
            // two states block a new submission:
            //
            //   - one is already awaiting review (extending a range a
            //     reviewer has open would move the goalposts under them), and
            //   - there is nothing left open to submit.
            if ($sheet->status === TimesheetStatus::Submitted) {
                throw new DomainException(
                    'This timesheet is already awaiting review'
                    . ($sheet->submitted_through ? " through {$sheet->submitted_through->toDateString()}" : '')
                    . '. You can keep logging the days after it and submit them once your manager decides.',
                );
            }

            if (! $sheet->hasOpenDays()) {
                throw new DomainException(
                    'The whole week is already submitted or approved — there is nothing left to submit.',
                );
            }

            $weekEnd = $sheet->week_end_date->copy()->startOfDay();
            $cutoff = ($through ? $through->copy() : $weekEnd->copy())->startOfDay();
            $openFrom = $sheet->openFrom();

            if ($cutoff->lt($openFrom)) {
                throw new DomainException(
                    "Nothing to submit — {$openFrom->toDateString()} onward is the open range, "
                    . "and {$cutoff->toDateString()} is already submitted or approved.",
                );
            }

            if ($cutoff->gt($weekEnd)) {
                throw new DomainException(
                    "Cannot submit past {$weekEnd->toDateString()} — a timesheet only covers its own week.",
                );
            }

            if ($sheet->entries()->count() === 0) {
                throw new DomainException('Cannot submit an empty timesheet — add at least one entry first.');
            }

            // Hours are required in the range being submitted, EXCEPT when
            // the cut-off is the end of the week. Without that exemption a
            // week whose tail is genuinely empty could never reach
            // `approved_through = week_end_date`, so nothing downstream
            // could ever call the week closed.
            $hasHoursInRange = $sheet->entries()
                ->whereBetween('work_date', [$openFrom->toDateString(), $cutoff->toDateString()])
                ->exists();

            if (! $hasHoursInRange && ! $cutoff->isSameDay($weekEnd)) {
                throw new DomainException(
                    "No hours logged between {$openFrom->toDateString()} and {$cutoff->toDateString()} — "
                    . 'pick a later cut-off or log some hours first.',
                );
            }

            $sheet->update([
                'status' => TimesheetStatus::Submitted->value,
                'submitted_through' => $cutoff->toDateString(),
                'submitted_at' => now(),
                'rejection_reason' => null,
            ]);

            Log::info('TimesheetSubmitted', [
                'timesheet_id' => $sheet->id,
                'through' => $cutoff->toDateString(),
            ]);

            return $sheet;
        });

        // notifyReviewersOfSubmission defers its send via DB::afterCommit,
        // so it is safe either side of the transaction boundary.
        $this->notifyReviewersOfSubmission($submitted, $actor);

        return $submitted->fresh();
    }

    /**
     * Manager / admin approves the submitted range.
     *
     * Locks exactly `[open_from, submitted_through]` — anything after the
     * watermark stays the engineer's to edit and submit separately.
     */
    public function approve(Timesheet $timesheet, User $approver): Timesheet
    {
        if ($timesheet->status !== TimesheetStatus::Submitted) {
            throw new DomainException("Only submitted timesheets can be approved (current: {$timesheet->status?->value}).");
        }

        $timesheet->update([
            'status' => TimesheetStatus::Approved->value,
            // Non-null for anything submitted; the fallback covers a row
            // written before the watermarks existed.
            'approved_through' => ($timesheet->submitted_through ?? $timesheet->week_end_date)->toDateString(),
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
     * Manager / admin sends the submitted range back with a reason.
     *
     * Only the range under review reopens: `submitted_through` falls back to
     * `approved_through` (null when nothing was ever approved). An approved
     * prefix survives a rejection of the tail — that asymmetry is the point,
     * since those days may already have been paid.
     */
    public function reject(Timesheet $timesheet, User $approver, string $reason): Timesheet
    {
        if ($timesheet->status !== TimesheetStatus::Submitted) {
            throw new DomainException("Only submitted timesheets can be rejected (current: {$timesheet->status?->value}).");
        }

        $timesheet->update([
            'status' => TimesheetStatus::Rejected->value,
            'submitted_through' => $timesheet->approved_through?->toDateString(),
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
     * Reviewer walks the watermarks back so the engineer can fix a day.
     *
     * The escape hatch for a mis-picked cut-off. Before partial submit,
     * approval always meant "the week is done" and being terminal was
     * harmless; now a typo in the submit dialog could strand an engineer
     * outside their own week with no recovery short of a DB edit.
     *
     * Everything from `$from` onward reopens. Nothing is deleted — the
     * hours stay, they just become editable again. Status follows the
     * watermarks: fully reopened is a Draft, partially reopened is still an
     * Approved sheet with an open tail (a state the model already carries
     * after any ordinary partial approval).
     */
    public function reopen(Timesheet $timesheet, User $actor, Carbon $from, string $reason): Timesheet
    {
        $reopened = DB::transaction(function () use ($timesheet, $from): Timesheet {
            $sheet = Timesheet::whereKey($timesheet->id)->lockForUpdate()->firstOrFail();

            $weekStart = $sheet->week_start_date->copy()->startOfDay();
            $weekEnd = $sheet->week_end_date->copy()->startOfDay();
            $target = $from->copy()->startOfDay();

            if ($target->lt($weekStart) || $target->gt($weekEnd)) {
                throw new DomainException(
                    "Reopen date {$target->toDateString()} is outside the week "
                    . "{$weekStart->toDateString()}–{$weekEnd->toDateString()}.",
                );
            }

            if ($sheet->openFrom()->lte($target)) {
                throw new DomainException(
                    "{$target->toDateString()} is already open for editing — nothing to reopen.",
                );
            }

            // The new watermark is the day before the one being reopened.
            $watermark = $target->copy()->subDay();
            $fullyReopened = $watermark->lt($weekStart);

            $sheet->update([
                'submitted_through' => $fullyReopened ? null : $watermark->toDateString(),
                'approved_through' => $fullyReopened ? null : $watermark->toDateString(),
                'status' => $fullyReopened
                    ? TimesheetStatus::Draft->value
                    : TimesheetStatus::Approved->value,
                'approved_by' => $fullyReopened ? null : $sheet->approved_by,
                'approved_at' => $fullyReopened ? null : $sheet->approved_at,
                'rejection_reason' => null,
            ]);

            return $sheet;
        });

        Log::info('TimesheetReopened', [
            'timesheet_id' => $reopened->id,
            'actor_id' => $actor->id,
            'from' => $from->copy()->startOfDay()->toDateString(),
            'reason' => $reason,
        ]);

        $this->notifyEmployee(
            $reopened,
            $actor,
            new TimesheetReopenedNotification($reopened, $actor, $from->copy()->startOfDay(), $reason),
        );

        return $reopened->fresh();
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
            // Filtered on the day the hours were WORKED, not on the
            // denormalised t.month (which comes from the week's Sunday and
            // so files a whole straddling week under one month). Payroll
            // has always worked this way; this brings the summary in line.
            //
            // The watermark is the approval test: a week approved only
            // through 31 Aug contributes its August days here and nothing
            // to September until the tail is approved too.
            ->whereBetween('te.work_date', [
                $this->monthCalculator->monthStart($year, $month)->toDateString(),
                $this->monthCalculator->monthEnd($year, $month)->toDateString(),
            ])
            ->whereColumn('te.work_date', '<=', 't.approved_through');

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
        $openFrom = $timesheet->openFrom();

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

            // ...and must not be a day that is already submitted or
            // approved. A distinct exception type so the client can tell
            // "you are out of date, refetch" from "your data is invalid".
            if ($workDate->lt($openFrom)) {
                throw new LockedTimesheetDateException(
                    "Row {$index}: {$workDate->toDateString()} is locked — hours through "
                    . "{$timesheet->submitted_through?->toDateString()} are submitted or approved.",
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
            ->whereColumn('te.work_date', '<=', 't.approved_through')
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

    private function isUniqueConstraintViolation(QueryException $exception): bool
    {
        $sqlState = $exception->errorInfo[0] ?? null;

        return $sqlState === '23000' || str_contains($exception->getMessage(), 'Duplicate entry');
    }
}
