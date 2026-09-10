<?php

namespace App\Services;

use App\Enums\LeaveRequestStatus;
use App\Enums\PayScheme;
use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Models\WorkRule;
use Carbon\Carbon;
use Carbon\CarbonPeriod;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Single authority for monthly regular/overtime classification and pay.
 *
 * Overtime is determined by calendar-month hour commitment (adjusted for
 * approved paid leave), not by daily 8h caps or weekend rules on entries.
 *
 * Exception: hours logged on a public holiday that falls on an otherwise-
 * working day are always overtime, and they still burn the monthly
 * commitment so working the holiday is never owed back later. For a
 * full-timer still under commitment that hour therefore lifts the
 * pro-rated base *and* earns the premium — effectively
 * `(1 + overtime_multiplier)` times the hourly equivalent. A part-timer
 * has no base to pro-rate, so the same hour is `rate × multiplier`.
 *
 * Exception: hours logged on a full paid-leave day are overtime and do
 * NOT burn remaining commitment — the day was already removed from
 * `adjusted_base`. A half-day of paid leave leaves a
 * `0.5 × dailyHours` regular cap that does burn remaining.
 * Freelance is untouched (never overtime). Keep
 * `src/utils/timesheetOvertime.ts` in step with `classifyEntries()`.
 */
class MonthlyCompensationService
{
    /**
     * Statuses that burn the monthly commitment in the Time Tracking
     * preview. Payroll stays approved-only; a rejected week never counts.
     */
    public function __construct(
        private readonly WorkRuleService $workRules,
        private readonly WorkingMonthCalculator $monthCalculator,
        private readonly PublicHolidayCalendar $holidays,
    ) {
    }

    /**
     * Aggregate classified hours + pay per (employee, project) for payroll.
     *
     * @param  list<string>|null  $employeeIds
     * @param  list<string>|null  $projectIds
     * @param  list<string>|null  $clientIds
     * @return Collection<int, array<string, mixed>>
     */
    public function aggregateForPayroll(
        Carbon $start,
        Carbon $end,
        ?array $employeeIds = null,
        ?array $projectIds = null,
        ?array $clientIds = null,
    ): Collection {
        $this->assertFullCalendarMonth($start, $end);

        $employeeIdList = $this->resolveEmployeeIds($start, $end, $employeeIds, $projectIds, $clientIds);
        $rows = collect();

        foreach ($employeeIdList as $employeeId) {
            $employee = Employee::with('employeeType')->find($employeeId);
            if (! $employee) {
                continue;
            }

            $calc = $this->computeForEmployee($employee, $start, $end);

            foreach ($calc['lines'] as $line) {
                if (! empty($projectIds) && $line['project_id'] && ! in_array($line['project_id'], $projectIds, true)) {
                    continue;
                }
                if (! empty($clientIds)) {
                    $clientId = $line['client_id'] ?? null;
                    if ($clientId === null || ! in_array($clientId, $clientIds, true)) {
                        continue;
                    }
                }

                $rows->push([
                    'employee_id' => $employee->id,
                    'employee_name_en' => $employee->full_name_en,
                    'employee_name_ar' => $employee->full_name_ar,
                    'employee_name' => app()->getLocale() === 'ar' && $employee->full_name_ar
                        ? $employee->full_name_ar
                        : $employee->full_name_en,
                    'project_id' => $line['project_id'],
                    'project_name' => $line['project_name'],
                    'project_code' => $line['project_code'],
                    'client_name' => $line['client_name'],
                    'client_id' => $line['client_id'] ?? null,
                    'regular_hours' => $line['regular_hours'],
                    'overtime_hours' => $line['overtime_hours'],
                    'regular_pay_piasters' => $line['regular_pay_piasters'],
                    'overtime_pay_piasters' => $line['overtime_pay_piasters'],
                    'total_pay_piasters' => $line['total_pay_piasters'],
                ]);
            }
        }

        return $rows;
    }

    /**
     * @return array<string, mixed>
     */
    public function computeForEmployee(Employee $employee, Carbon $start, Carbon $end): array
    {
        $year = (int) $start->year;
        $month = (int) $start->month;
        $rule = $this->workRules->current();
        $multiplier = (float) $rule->overtime_multiplier;
        $ctx = $this->monthContext($employee, $year, $month);

        $entries = $this->fetchApprovedEntries($employee->id, $start, $end);
        $classified = $this->classifyEntries(
            $entries,
            $ctx['scheme'],
            $ctx['adjusted_base'],
            $ctx['holiday_set'],
            $ctx['paid_leave_fractions'],
            $ctx['daily_hours'],
        );

        $pay = $this->computePay(
            $employee,
            $ctx['scheme'],
            $classified['regular_hours'],
            $classified['overtime_hours'],
            $ctx['adjusted_base'],
            $ctx['month_hours'],
            $multiplier,
            $classified['holiday_overtime_hours'],
        );

        $lines = $this->buildProjectLines($classified['entry_splits'], $employee, $ctx['scheme'], $ctx['adjusted_base'], $ctx['month_hours'], $multiplier);

        return array_merge($pay, [
            'month_base_hours' => $ctx['month_hours'],
            'adjusted_base_hours' => $ctx['adjusted_base'],
            'paid_leave_days' => $ctx['paid_leave_days'],
            'logged_hours' => $classified['logged_hours'],
            'holiday_overtime_hours' => $classified['holiday_overtime_hours'],
            'lines' => $lines,
            'pay_scheme' => $ctx['scheme']->value,
            'overtime_multiplier' => $multiplier,
        ]);
    }

    /**
     * Classify entries for a calendar month and return splits for entries
     * whose work_date falls within $filterStart..$filterEnd (for weekly views).
     *
     * @return array{regular_hours: float, overtime_hours: float, logged_hours: float}
     */
    public function classifyForDateFilter(
        Employee $employee,
        int $year,
        int $month,
        Carbon $filterStart,
        Carbon $filterEnd,
    ): array {
        $monthStart = $this->monthCalculator->monthStart($year, $month);
        $monthEnd = $this->monthCalculator->monthEnd($year, $month);
        $ctx = $this->monthContext($employee, $year, $month);

        $entries = $this->fetchApprovedEntries($employee->id, $monthStart, $monthEnd);
        $classified = $this->classifyEntries(
            $entries,
            $ctx['scheme'],
            $ctx['adjusted_base'],
            $ctx['holiday_set'],
            $ctx['paid_leave_fractions'],
            $ctx['daily_hours'],
        );

        $regular = 0.0;
        $overtime = 0.0;
        $logged = 0.0;

        foreach ($classified['entry_splits'] as $split) {
            $date = Carbon::parse($split['work_date']);
            if ($date->lt($filterStart) || $date->gt($filterEnd)) {
                continue;
            }

            $regular += $split['regular_hours'];
            $overtime += $split['overtime_hours'];
            $logged += $split['total_hours'];
        }

        return [
            'regular_hours' => round($regular, 2),
            'overtime_hours' => round($overtime, 2),
            'logged_hours' => round($logged, 2),
            'adjusted_base_hours' => $ctx['adjusted_base'],
        ];
    }

    /**
     * Classify regular/overtime for all approved entries in a date range,
     * applying monthly thresholds per calendar month touched.
     *
     * @return array{regular_hours: float, overtime_hours: float, logged_hours: float}
     */
    public function classifyForRange(
        Employee $employee,
        Carbon $start,
        Carbon $end,
    ): array {
        $regularHours = 0.0;
        $overtimeHours = 0.0;
        $loggedHours = 0.0;

        $cursor = $start->copy()->startOfMonth();
        while ($cursor->lte($end)) {
            $year = (int) $cursor->year;
            $month = (int) $cursor->month;
            $monthStart = $this->monthCalculator->monthStart($year, $month);
            $monthEnd = $this->monthCalculator->monthEnd($year, $month);
            $filterStart = $start->greaterThan($monthStart) ? $start->copy() : $monthStart->copy();
            $filterEnd = $end->lessThan($monthEnd) ? $end->copy() : $monthEnd->copy();

            if ($filterStart->lte($filterEnd)) {
                $slice = $this->classifyForDateFilter($employee, $year, $month, $filterStart, $filterEnd);
                $regularHours += $slice['regular_hours'];
                $overtimeHours += $slice['overtime_hours'];
                $loggedHours += $slice['logged_hours'];
            }

            $cursor = $monthEnd->copy()->addDay()->startOfMonth();
        }

        return [
            'regular_hours' => round($regularHours, 2),
            'overtime_hours' => round($overtimeHours, 2),
            'logged_hours' => round($loggedHours, 2),
        ];
    }

    /**
     * Classified splits for approved entries whose IDs already match report filters.
     * Applies the monthly OT model per employee/month, then keeps only listed entries.
     *
     * @param  list<string>  $entryIds
     * @return list<array{
     *     entry_id: string,
     *     employee_id: string,
     *     work_date: string,
     *     month: string,
     *     project_id: string|null,
     *     client_id: string|null,
     *     is_billable: bool,
     *     regular_hours: float,
     *     overtime_hours: float,
     *     total_hours: float
     * }>
     */
    public function classifiedSplitsForEntryIds(Carbon $from, Carbon $to, array $entryIds): array
    {
        if ($entryIds === []) {
            return [];
        }

        $entryIdSet = array_flip($entryIds);

        $employeeIds = DB::table('timesheet_entries as te')
            ->join('timesheets as t', 't.id', '=', 'te.timesheet_id')
            ->whereIn('te.id', $entryIds)
            ->distinct()
            ->pluck('t.employee_id')
            ->all();

        $results = [];

        foreach ($employeeIds as $employeeId) {
            $employee = Employee::with('employeeType')->find($employeeId);
            if (! $employee) {
                continue;
            }

            $cursor = $from->copy()->startOfMonth();
            while ($cursor->lte($to)) {
                $year = (int) $cursor->year;
                $month = (int) $cursor->month;
                $ctx = $this->monthContext($employee, $year, $month);

                $entries = $this->fetchApprovedEntries($employee->id, $ctx['month_start'], $ctx['month_end']);
                $classified = $this->classifyEntries(
                    $entries,
                    $ctx['scheme'],
                    $ctx['adjusted_base'],
                    $ctx['holiday_set'],
                    $ctx['paid_leave_fractions'],
                    $ctx['daily_hours'],
                );
                $monthKey = sprintf('%04d-%02d', $year, $month);

                foreach ($classified['entry_splits'] as $split) {
                    if (! isset($entryIdSet[$split['entry_id']])) {
                        continue;
                    }

                    $date = Carbon::parse($split['work_date']);
                    if ($date->lt($from) || $date->gt($to)) {
                        continue;
                    }

                    $results[] = [
                        'entry_id' => $split['entry_id'],
                        'employee_id' => $employee->id,
                        'work_date' => $split['work_date'],
                        'month' => $monthKey,
                        'project_id' => $split['project_id'],
                        'client_id' => $split['client_id'],
                        'is_billable' => $split['is_billable'],
                        'regular_hours' => $split['regular_hours'],
                        'overtime_hours' => $split['overtime_hours'],
                        'total_hours' => $split['total_hours'],
                    ];
                }

                $cursor = $ctx['month_end']->copy()->addDay()->startOfMonth();
            }
        }

        return $results;
    }

    /**
     * Month-classified regular/overtime split for a set of timesheets.
     *
     * Time Tracking shows the rule payroll actually pays on: an employee's
     * hours stay regular until that calendar month's commitment (working
     * days x hours-per-day, less approved paid leave) is filled, and only
     * hours beyond it are overtime. A week that straddles two months is
     * classified against each month separately, so filling August never
     * pushes September hours into overtime.
     *
     * Unlike payroll this preview burns the commitment with every
     * non-rejected sheet (draft + submitted + approved) so the split is
     * visible while the week is still being typed. Payroll re-runs the
     * same classification over approved hours only.
     *
     * @param  list<string>  $timesheetIds
     * @param  list<string>|null  $projectIds  Also return the split scoped to these projects.
     * @return array<string, array{
     *     regular_hours: float,
     *     overtime_hours: float,
     *     filtered_regular_hours: float,
     *     filtered_overtime_hours: float,
     *     entries: array<string, array{regular_hours: float, overtime_hours: float}>,
     *     months: list<array{month: string, adjusted_base_hours: float|null, prior_hours: float}>,
     *     holidays: list<array{date: string, name: string, name_ar: string|null, on_weekend: bool}>,
     *     leaves: list<array{date: string, name: string, name_ar: string|null, fraction: float, is_paid: bool}>
     * }>
     */
    public function classifyTimesheetHours(array $timesheetIds, ?array $projectIds = null): array
    {
        if ($timesheetIds === []) {
            return [];
        }

        $wanted = array_flip($timesheetIds);
        $projectFilter = is_array($projectIds) ? array_flip($projectIds) : null;

        $sheets = DB::table('timesheets')
            ->whereIn('id', $timesheetIds)
            ->select(['id', 'employee_id', 'week_start_date', 'week_end_date'])
            ->get();

        // employee id => 'Y-m' => [year, month]. A Sunday-Saturday week can
        // touch two months, so both are classified for that employee.
        $monthsByEmployee = [];
        // employee id => 'Y-m' => list of [timesheet id, week start] in that month.
        $sheetsByEmployeeMonth = [];
        $weekStarts = [];
        $weekEnds = [];

        foreach ($sheets as $sheet) {
            $weekStart = Carbon::parse($sheet->week_start_date)->startOfDay();
            $weekEnd = Carbon::parse($sheet->week_end_date)->startOfDay();
            $weekStarts[$sheet->id] = $weekStart->toDateString();
            $weekEnds[$sheet->id] = $weekEnd->toDateString();
            $cursor = $weekStart->copy()->startOfMonth();

            while ($cursor->lte($weekEnd)) {
                $key = sprintf('%04d-%02d', $cursor->year, $cursor->month);
                $monthsByEmployee[$sheet->employee_id][$key] = [(int) $cursor->year, (int) $cursor->month];
                $sheetsByEmployeeMonth[$sheet->employee_id][$key][] = $sheet->id;
                $cursor = $cursor->copy()->addMonthNoOverflow()->startOfMonth();
            }
        }

        $out = [];

        foreach ($monthsByEmployee as $employeeId => $months) {
            $employee = Employee::with('employeeType')->find($employeeId);
            if (! $employee) {
                continue;
            }

            foreach ($months as [$year, $month]) {
                $ctx = $this->monthContext($employee, $year, $month);

                $entries = $this->fetchEntries($employee->id, $ctx['month_start'], $ctx['month_end'], 'preview');
                $classified = $this->classifyEntries(
                    $entries,
                    $ctx['scheme'],
                    $ctx['adjusted_base'],
                    $ctx['holiday_set'],
                    $ctx['paid_leave_fractions'],
                    $ctx['daily_hours'],
                );
                $monthKey = sprintf('%04d-%02d', $year, $month);
                $monthHolidays = $this->holidays->forMonth($year, $month);
                $monthLeaves = $this->approvedLeaveByDate($employee, $ctx['month_start'], $ctx['month_end']);

                // How much of this month's commitment each requested week
                // inherits already spent. The grid needs it to burn the
                // same threshold locally while hours are still being typed.
                foreach ($sheetsByEmployeeMonth[$employeeId][$monthKey] ?? [] as $sheetId) {
                    $weekStart = $weekStarts[$sheetId] ?? null;
                    $weekEnd = $weekEnds[$sheetId] ?? null;
                    if ($weekStart === null || $weekEnd === null) {
                        continue;
                    }

                    $prior = 0.0;
                    foreach ($classified['entry_splits'] as $split) {
                        if ((string) $split['work_date'] < $weekStart) {
                            // Hours that filled the month, not raw logged
                            // totals: holiday hours burn remaining, full
                            // paid-leave hours do not.
                            $prior += ! empty($split['is_public_holiday'])
                                ? $split['total_hours']
                                : $split['regular_hours'];
                        }
                    }

                    $out[$sheetId] ??= $this->emptyClassifiedTotals();
                    $out[$sheetId]['months'][] = [
                        'month' => $monthKey,
                        // Freelance has no commitment and never earns OT,
                        // so it reports no threshold rather than a zero one.
                        'adjusted_base_hours' => $ctx['scheme'] === PayScheme::Freelance
                            ? null
                            : round($ctx['adjusted_base'], 2),
                        'prior_hours' => round($prior, 2),
                    ];

                    foreach ($monthHolidays as $holiday) {
                        if ($holiday['date'] < $weekStart || $holiday['date'] > $weekEnd) {
                            continue;
                        }
                        $out[$sheetId]['holidays'][$holiday['date']] = $holiday;
                    }

                    foreach ($monthLeaves as $date => $leave) {
                        if ($date < $weekStart || $date > $weekEnd) {
                            continue;
                        }
                        $out[$sheetId]['leaves'][$date] = [
                            'date' => $date,
                            'name' => $leave['name'],
                            'name_ar' => $leave['name_ar'],
                            'fraction' => $leave['fraction'],
                            'is_paid' => $leave['is_paid'],
                        ];
                    }
                }

                foreach ($classified['entry_splits'] as $split) {
                    $timesheetId = $split['timesheet_id'];
                    if ($timesheetId === null || ! isset($wanted[$timesheetId])) {
                        continue;
                    }

                    $out[$timesheetId] ??= $this->emptyClassifiedTotals();

                    $out[$timesheetId]['regular_hours'] += $split['regular_hours'];
                    $out[$timesheetId]['overtime_hours'] += $split['overtime_hours'];
                    $out[$timesheetId]['entries'][$split['entry_id']] = [
                        'regular_hours' => $split['regular_hours'],
                        'overtime_hours' => $split['overtime_hours'],
                    ];

                    if ($projectFilter !== null
                        && $split['project_id'] !== null
                        && isset($projectFilter[$split['project_id']])
                    ) {
                        $out[$timesheetId]['filtered_regular_hours'] += $split['regular_hours'];
                        $out[$timesheetId]['filtered_overtime_hours'] += $split['overtime_hours'];
                    }
                }
            }
        }

        foreach ($out as $id => $totals) {
            $out[$id]['regular_hours'] = round($totals['regular_hours'], 2);
            $out[$id]['overtime_hours'] = round($totals['overtime_hours'], 2);
            $out[$id]['filtered_regular_hours'] = round($totals['filtered_regular_hours'], 2);
            $out[$id]['filtered_overtime_hours'] = round($totals['filtered_overtime_hours'], 2);
            $out[$id]['holidays'] = array_values($totals['holidays']);
            $out[$id]['leaves'] = array_values($totals['leaves']);
        }

        return $out;
    }

    /**
     * @return array{regular_hours: float, overtime_hours: float, filtered_regular_hours: float, filtered_overtime_hours: float, entries: array<string, mixed>, months: list<array<string, mixed>>, holidays: array<string, array<string, mixed>>, leaves: array<string, array<string, mixed>>}
     */
    private function emptyClassifiedTotals(): array
    {
        return [
            'regular_hours' => 0.0,
            'overtime_hours' => 0.0,
            'filtered_regular_hours' => 0.0,
            'filtered_overtime_hours' => 0.0,
            'entries' => [],
            'months' => [],
            'holidays' => [],
            'leaves' => [],
        ];
    }

    /**
     * Classified hours and pay for approved entries on one project (optional date window).
     *
     * @return array{
     *     regular_hours: float,
     *     overtime_hours: float,
     *     total_hours: float,
     *     cost_piasters: int
     * }
     */
    public function summarizeApprovedProject(
        string $projectId,
        ?Carbon $from = null,
        ?Carbon $to = null,
    ): array {
        $boundsQuery = DB::table('timesheet_entries as te')
            ->join('timesheets as t', 't.id', '=', 'te.timesheet_id')
            ->where('te.project_id', $projectId)
            ->whereColumn('te.work_date', '<=', 't.approved_through');

        if ($from) {
            $boundsQuery->where('te.work_date', '>=', $from->toDateString());
        }
        if ($to) {
            $boundsQuery->where('te.work_date', '<=', $to->toDateString());
        }

        $employeeIds = (clone $boundsQuery)->distinct()->pluck('t.employee_id')->all();

        $regular = 0.0;
        $overtime = 0.0;
        $cost = 0;

        foreach ($employeeIds as $employeeId) {
            $employee = Employee::with('employeeType')->find($employeeId);
            if (! $employee) {
                continue;
            }

            $slice = $this->summarizeApprovedProjectForEmployee($employee, $projectId, $from, $to);
            $regular += $slice['regular_hours'];
            $overtime += $slice['overtime_hours'];
            $cost += $slice['cost_piasters'];
        }

        return [
            'regular_hours' => round($regular, 2),
            'overtime_hours' => round($overtime, 2),
            'total_hours' => round($regular + $overtime, 2),
            'cost_piasters' => $cost,
        ];
    }

    /**
     * @return array{
     *     regular_hours: float,
     *     overtime_hours: float,
     *     total_hours: float,
     *     cost_piasters: int
     * }
     */
    public function summarizeApprovedProjectForEmployee(
        Employee $employee,
        string $projectId,
        ?Carbon $from = null,
        ?Carbon $to = null,
    ): array {
        $boundsQuery = DB::table('timesheet_entries as te')
            ->join('timesheets as t', 't.id', '=', 'te.timesheet_id')
            ->where('te.project_id', $projectId)
            ->where('t.employee_id', $employee->id)
            ->whereColumn('te.work_date', '<=', 't.approved_through');

        if ($from) {
            $boundsQuery->where('te.work_date', '>=', $from->toDateString());
        }
        if ($to) {
            $boundsQuery->where('te.work_date', '<=', $to->toDateString());
        }

        $minDate = (clone $boundsQuery)->min('te.work_date');
        $maxDate = (clone $boundsQuery)->max('te.work_date');

        if ($minDate === null || $maxDate === null) {
            return [
                'regular_hours' => 0.0,
                'overtime_hours' => 0.0,
                'total_hours' => 0.0,
                'cost_piasters' => 0,
            ];
        }

        $rangeStart = Carbon::parse($minDate)->startOfDay();
        $rangeEnd = Carbon::parse($maxDate)->startOfDay();

        $regular = 0.0;
        $overtime = 0.0;
        $cost = 0;

        $cursor = $rangeStart->copy()->startOfMonth();
        while ($cursor->lte($rangeEnd)) {
            $year = (int) $cursor->year;
            $month = (int) $cursor->month;
            $monthStart = $this->monthCalculator->monthStart($year, $month);
            $monthEnd = $this->monthCalculator->monthEnd($year, $month);

            $calc = $this->computeForEmployee($employee, $monthStart, $monthEnd);

            foreach ($calc['lines'] as $line) {
                if (($line['project_id'] ?? null) !== $projectId) {
                    continue;
                }

                $lineRegular = (float) $line['regular_hours'];
                $lineOvertime = (float) $line['overtime_hours'];

                if ($from || $to) {
                    $monthSplits = $this->entrySplitsForProjectMonth(
                        $employee,
                        $projectId,
                        $year,
                        $month,
                        $from,
                        $to,
                    );
                    $lineRegular = $monthSplits['regular_hours'];
                    $lineOvertime = $monthSplits['overtime_hours'];
                }

                $regular += $lineRegular;
                $overtime += $lineOvertime;

                if ($from || $to) {
                    $payShare = $this->allocateLinePayByHours(
                        $lineRegular,
                        $lineOvertime,
                        (float) $line['regular_hours'],
                        (float) $line['overtime_hours'],
                        (int) $line['total_pay_piasters'],
                    );
                    $cost += $payShare;
                } else {
                    $cost += (int) $line['total_pay_piasters'];
                }
            }

            $cursor = $monthEnd->copy()->addDay()->startOfMonth();
        }

        return [
            'regular_hours' => round($regular, 2),
            'overtime_hours' => round($overtime, 2),
            'total_hours' => round($regular + $overtime, 2),
            'cost_piasters' => $cost,
        ];
    }

    /**
     * @return array{regular_hours: float, overtime_hours: float}
     */
    private function entrySplitsForProjectMonth(
        Employee $employee,
        string $projectId,
        int $year,
        int $month,
        ?Carbon $from,
        ?Carbon $to,
    ): array {
        $ctx = $this->monthContext($employee, $year, $month);

        $entries = $this->fetchApprovedEntries($employee->id, $ctx['month_start'], $ctx['month_end']);
        $classified = $this->classifyEntries(
            $entries,
            $ctx['scheme'],
            $ctx['adjusted_base'],
            $ctx['holiday_set'],
            $ctx['paid_leave_fractions'],
            $ctx['daily_hours'],
        );

        $regular = 0.0;
        $overtime = 0.0;

        foreach ($classified['entry_splits'] as $split) {
            if (($split['project_id'] ?? null) !== $projectId) {
                continue;
            }

            $date = Carbon::parse($split['work_date']);
            if ($from && $date->lt($from)) {
                continue;
            }
            if ($to && $date->gt($to)) {
                continue;
            }

            $regular += $split['regular_hours'];
            $overtime += $split['overtime_hours'];
        }

        return [
            'regular_hours' => round($regular, 2),
            'overtime_hours' => round($overtime, 2),
        ];
    }

    private function allocateLinePayByHours(
        float $sliceRegular,
        float $sliceOvertime,
        float $lineRegular,
        float $lineOvertime,
        int $lineTotalPay,
    ): int {
        $lineHours = $lineRegular + $lineOvertime;
        $sliceHours = $sliceRegular + $sliceOvertime;

        if ($lineTotalPay <= 0 || $lineHours <= 0 || $sliceHours <= 0) {
            return 0;
        }

        return (int) round($lineTotalPay * ($sliceHours / $lineHours));
    }

    public function assertFullCalendarMonth(Carbon $start, Carbon $end): void
    {
        $expectedStart = $start->copy()->startOfMonth();
        $expectedEnd = $start->copy()->endOfMonth()->startOfDay();

        if (! $start->isSameDay($expectedStart) || ! $end->isSameDay($expectedEnd)) {
            throw new \DomainException('Payroll periods must be a full calendar month (1st through last day).');
        }
    }

    private function resolvePayScheme(Employee $employee): PayScheme
    {
        $type = $employee->employeeType;

        if ($type && $type->pay_scheme) {
            return $type->pay_scheme instanceof PayScheme
                ? $type->pay_scheme
                : PayScheme::from($type->pay_scheme);
        }

        return match ($employee->employment_type?->value ?? 'full_time') {
            'part_time' => PayScheme::PartTime,
            'contract' => PayScheme::Freelance,
            default => PayScheme::FullTime,
        };
    }

    private function monthBaseHours(PayScheme $scheme, int $year, int $month): float
    {
        return match ($scheme) {
            PayScheme::FullTime => $this->monthCalculator->fullTimeMonthHours($year, $month),
            PayScheme::PartTime => $this->monthCalculator->partTimeMonthHours($year, $month),
            PayScheme::Freelance => 0.0,
        };
    }

    private function dailyHoursForScheme(PayScheme $scheme, WorkRule $rule): float
    {
        return match ($scheme) {
            PayScheme::FullTime => $this->monthCalculator->dailyHoursForFullTime($rule),
            PayScheme::PartTime => $this->monthCalculator->dailyHoursForPartTime($rule),
            PayScheme::Freelance => 0.0,
        };
    }

    /**
     * Hours-per-day the timesheet grid uses for its display OT column.
     * Freelance still sees the full-time day length; they just never
     * earn overtime on reports or payroll.
     */
    public function displayDailyHours(Employee $employee): float
    {
        $rule = $this->workRules->current();
        $scheme = $this->resolvePayScheme($employee);

        return $scheme === PayScheme::PartTime
            ? $this->monthCalculator->dailyHoursForPartTime($rule)
            : $this->monthCalculator->dailyHoursForFullTime($rule);
    }

    /**
     * Weekly Hours cap for the review table: working days in the sheet
     * (weekends, public holidays, and approved paid leave excluded)
     * × scheme daily hours. Null means freelance — no cap, never overtime.
     */
    public function weeklyHourCap(Employee $employee, Carbon $start, Carbon $end): ?float
    {
        $scheme = $this->resolvePayScheme($employee);
        if ($scheme === PayScheme::Freelance) {
            return null;
        }

        $rule = $this->workRules->current();
        $daily = $this->dailyHoursForScheme($scheme, $rule);
        $days = $this->monthCalculator->countWorkingDays($start, $end, $rule);
        $paidLeaveDays = array_sum($this->approvedLeaveFractions($employee, $start, $end, true));

        return round(max(0.0, $days - $paidLeaveDays) * $daily, 2);
    }

    /**
     * @return Collection<int, object>
     */
    private function fetchApprovedEntries(string $employeeId, Carbon $start, Carbon $end): Collection
    {
        return $this->fetchEntries($employeeId, $start, $end, 'approved');
    }

    /**
     * Entries an employee logged in a window, ordered so the monthly
     * commitment burns oldest-first.
     *
     * Since partial submit, "approved" is a property of the DAY, not the
     * sheet: a week can be approved through 31 Aug with its September tail
     * still in draft. So the filter is the watermark, not `t.status`.
     *
     * @param  'approved'|'preview'  $mode  'approved' counts only days that
     *         have actually been approved. 'preview' also counts days still
     *         being worked on — but a rejected sheet's approved prefix is
     *         real, already-approved time, so it stays in even though the
     *         sheet as a whole was sent back.
     * @return Collection<int, object>
     */
    private function fetchEntries(string $employeeId, Carbon $start, Carbon $end, string $mode): Collection
    {
        return DB::table('timesheet_entries as te')
            ->join('timesheets as t', 't.id', '=', 'te.timesheet_id')
            ->leftJoin('projects as p', 'p.id', '=', 'te.project_id')
            ->leftJoin('clients as c', 'c.id', '=', 'p.client_id')
            ->where('t.employee_id', $employeeId)
            ->when(
                $mode === 'preview',
                fn ($q) => $q->where(fn ($w) => $w
                    ->where('t.status', '!=', 'rejected')
                    ->orWhereColumn('te.work_date', '<=', 't.approved_through')),
                fn ($q) => $q->whereColumn('te.work_date', '<=', 't.approved_through'),
            )
            ->whereBetween('te.work_date', [$start->toDateString(), $end->toDateString()])
            ->orderBy('te.work_date')
            ->orderBy('te.id')
            ->select([
                'te.id',
                'te.timesheet_id',
                'te.work_date',
                'te.project_id',
                'te.hours',
                'te.overtime_hours',
                'te.is_billable',
                'p.name as project_name',
                'p.code as project_code',
                'c.name_en as client_name',
                'p.client_id',
            ])
            ->get();
    }

    /**
     * @param  Collection<int, object>  $entries
     * @param  array<string, true>  $holidaySet
     * @param  array<string, float>  $paidLeaveFractions  date => 1.0 or 0.5
     * @return array{logged_hours: float, regular_hours: float, overtime_hours: float, holiday_overtime_hours: float, entry_splits: list<array<string, mixed>>}
     */
    private function classifyEntries(
        Collection $entries,
        PayScheme $scheme,
        float $adjustedBase,
        array $holidaySet = [],
        array $paidLeaveFractions = [],
        float $dailyHours = 8.0,
    ): array {
        $remainingRegular = $scheme === PayScheme::Freelance ? PHP_FLOAT_MAX : $adjustedBase;
        $logged = 0.0;
        $regularTotal = 0.0;
        $overtimeTotal = 0.0;
        $holidayOvertimeTotal = 0.0;
        $splits = [];

        foreach ($entries as $entry) {
            $total = round((float) $entry->hours + (float) $entry->overtime_hours, 2);
            $logged += $total;
            $isHoliday = false;
            $date = substr((string) $entry->work_date, 0, 10);

            if ($scheme === PayScheme::Freelance) {
                $regular = $total;
                $overtime = 0.0;
            } elseif (isset($holidaySet[$date])) {
                // A public holiday is premium time: every hour on it is overtime. It
                // still BURNS the monthly commitment, so working the holiday is never
                // punished by owing the hours back later. Mirrored in
                // src/utils/timesheetOvertime.ts — keep both loops in step.
                $isHoliday = true;
                $regular = 0.0;
                $overtime = $total;
                $holidayOvertimeTotal += $total;
                $remainingRegular = max(0.0, $remainingRegular - $total);
            } elseif (isset($paidLeaveFractions[$date])) {
                // Full paid leave: all hours OT, do not burn remaining (the
                // day is already gone from adjusted_base). Half-day: regular
                // cap is (1 − fraction) × daily hours and those hours burn.
                $fraction = min(1.0, max(0.0, (float) $paidLeaveFractions[$date]));
                $dayRegularCap = round((1.0 - $fraction) * $dailyHours, 2);
                $regular = min($total, max(0.0, $dayRegularCap), max(0.0, $remainingRegular));
                $overtime = max(0.0, $total - $regular);
                $remainingRegular = max(0.0, $remainingRegular - $regular);
            } else {
                $regular = min($total, max(0.0, $remainingRegular));
                $overtime = max(0.0, $total - $regular);
                $remainingRegular = max(0.0, $remainingRegular - $regular);
            }

            $regularTotal += $regular;
            $overtimeTotal += $overtime;

            $splits[] = [
                'entry_id' => $entry->id,
                'timesheet_id' => $entry->timesheet_id ?? null,
                'work_date' => $entry->work_date,
                'project_id' => $entry->project_id,
                'project_name' => $entry->project_name,
                'project_code' => $entry->project_code,
                'client_name' => $entry->client_name,
                'client_id' => $entry->client_id,
                'is_billable' => (bool) $entry->is_billable,
                'total_hours' => $total,
                'regular_hours' => round($regular, 2),
                'overtime_hours' => round($overtime, 2),
                'holiday_overtime_hours' => round($isHoliday ? $total : 0.0, 2),
                'is_public_holiday' => $isHoliday,
            ];
        }

        return [
            'logged_hours' => round($logged, 2),
            'regular_hours' => round($regularTotal, 2),
            'overtime_hours' => round($overtimeTotal, 2),
            'holiday_overtime_hours' => round($holidayOvertimeTotal, 2),
            'entry_splits' => $splits,
        ];
    }

    /**
     * @return array{regular_hours: float, overtime_hours: float, regular_pay_piasters: int, overtime_pay_piasters: int, total_pay_piasters: int, hourly_rate_piasters: int, basic_salary_piasters: int}
     */
    private function computePay(
        Employee $employee,
        PayScheme $scheme,
        float $regularHours,
        float $overtimeHours,
        float $adjustedBase,
        float $unadjustedMonthHours,
        float $multiplier,
        float $holidayOvertimeHours = 0.0,
    ): array {
        $basicSalary = (int) $employee->basic_salary;
        $hourlyRate = (int) $employee->hourly_rate_piasters;

        return match ($scheme) {
            PayScheme::FullTime => $this->computeFullTimePay(
                $basicSalary,
                $regularHours,
                $overtimeHours,
                $adjustedBase,
                $unadjustedMonthHours,
                $multiplier,
                $holidayOvertimeHours,
            ),
            PayScheme::PartTime => $this->computeHourlyCommitmentPay(
                $hourlyRate,
                $regularHours,
                $overtimeHours,
                $multiplier,
            ),
            PayScheme::Freelance => $this->computeFreelancePay($hourlyRate, $regularHours),
        };
    }

    /**
     * @return array{regular_hours: float, overtime_hours: float, regular_pay_piasters: int, overtime_pay_piasters: int, total_pay_piasters: int, hourly_rate_piasters: int, basic_salary_piasters: int}
     */
    private function computeFullTimePay(
        int $basicSalary,
        float $regularHours,
        float $overtimeHours,
        float $adjustedBase,
        float $unadjustedMonthHours,
        float $multiplier,
        float $holidayOvertimeHours = 0.0,
    ): array {
        // Commitment-fill measure is regular + holiday overtime: a holiday
        // hour is premium AND still counts against the monthly base, so
        // working it never means owing the hours back later. With
        // holidayOvertimeHours === 0 this reproduces the three historical
        // branches byte-identically (over / equal / under).
        $filled = round($regularHours + $holidayOvertimeHours, 2);
        $logged = $regularHours + $overtimeHours;

        if ($adjustedBase <= 0 && $logged <= 0) {
            return $this->payResult($regularHours, $overtimeHours, $basicSalary, 0, 0, $basicSalary);
        }

        if ($adjustedBase <= 0) {
            $hourlyEquivalent = $unadjustedMonthHours > 0
                ? $basicSalary / $unadjustedMonthHours
                : 0.0;
            $overtimePay = (int) round($overtimeHours * $multiplier * $hourlyEquivalent);

            return $this->payResult($regularHours, $overtimeHours, $basicSalary, $overtimePay, 0, $basicSalary + $overtimePay);
        }

        $hourlyEquivalent = $basicSalary / $adjustedBase;
        $overtimePay = (int) round($overtimeHours * $multiplier * $hourlyEquivalent);
        $regularPay = $filled >= $adjustedBase
            ? $basicSalary
            : (int) round($basicSalary * ($filled / $adjustedBase));

        return $this->payResult($regularHours, $overtimeHours, $regularPay, $overtimePay, 0, $regularPay + $overtimePay);
    }

    /**
     * @return array{regular_hours: float, overtime_hours: float, regular_pay_piasters: int, overtime_pay_piasters: int, total_pay_piasters: int, hourly_rate_piasters: int, basic_salary_piasters: int}
     */
    private function computeHourlyCommitmentPay(
        int $hourlyRate,
        float $regularHours,
        float $overtimeHours,
        float $multiplier,
    ): array {
        $regularPay = (int) round($regularHours * $hourlyRate);
        $overtimePay = (int) round($overtimeHours * $hourlyRate * $multiplier);

        return $this->payResult($regularHours, $overtimeHours, $regularPay, $overtimePay, $hourlyRate, 0);
    }

    /**
     * @return array{regular_hours: float, overtime_hours: float, regular_pay_piasters: int, overtime_pay_piasters: int, total_pay_piasters: int, hourly_rate_piasters: int, basic_salary_piasters: int}
     */
    private function computeFreelancePay(int $hourlyRate, float $regularHours): array
    {
        $regularPay = (int) round($regularHours * $hourlyRate);

        return $this->payResult($regularHours, 0.0, $regularPay, 0, $hourlyRate, 0);
    }

    /**
     * @param  list<array<string, mixed>>  $entrySplits
     * @return list<array<string, mixed>>
     */
    private function buildProjectLines(
        array $entrySplits,
        Employee $employee,
        PayScheme $scheme,
        float $adjustedBase,
        float $unadjustedMonthHours,
        float $multiplier,
    ): array {
        $grouped = [];

        foreach ($entrySplits as $split) {
            $key = $split['project_id'] ?? '__none__';
            if (! isset($grouped[$key])) {
                $grouped[$key] = [
                    'project_id' => $split['project_id'],
                    'project_name' => $split['project_name'],
                    'project_code' => $split['project_code'],
                    'client_name' => $split['client_name'],
                    'client_id' => $split['client_id'],
                    'regular_hours' => 0.0,
                    'overtime_hours' => 0.0,
                    'holiday_overtime_hours' => 0.0,
                ];
            }

            $grouped[$key]['regular_hours'] += $split['regular_hours'];
            $grouped[$key]['overtime_hours'] += $split['overtime_hours'];
            $grouped[$key]['holiday_overtime_hours'] += $split['holiday_overtime_hours'] ?? 0.0;
        }

        $totalRegular = round(array_sum(array_column($grouped, 'regular_hours')), 2);
        $totalOvertime = round(array_sum(array_column($grouped, 'overtime_hours')), 2);
        $totalHolidayOvertime = round(array_sum(array_column($grouped, 'holiday_overtime_hours')), 2);

        $totalPay = $this->computePay(
            $employee,
            $scheme,
            $totalRegular,
            $totalOvertime,
            $adjustedBase,
            $unadjustedMonthHours,
            $multiplier,
            $totalHolidayOvertime,
        );

        $lines = [];

        foreach ($grouped as $row) {
            $lineRegular = round($row['regular_hours'], 2);
            $lineOvertime = round($row['overtime_hours'], 2);
            $lineHolidayOvertime = round($row['holiday_overtime_hours'], 2);

            if ($scheme === PayScheme::PartTime || $scheme === PayScheme::Freelance) {
                $linePay = $this->computePay(
                    $employee,
                    $scheme,
                    $lineRegular,
                    $lineOvertime,
                    $adjustedBase,
                    $unadjustedMonthHours,
                    $multiplier,
                    $lineHolidayOvertime,
                );
            } else {
                $linePay = $this->allocateFullTimeLinePay(
                    $lineRegular,
                    $lineOvertime,
                    $lineHolidayOvertime,
                    $totalRegular,
                    $totalOvertime,
                    $totalHolidayOvertime,
                    $totalPay,
                );
            }

            $lines[] = [
                'project_id' => $row['project_id'],
                'project_name' => $row['project_name'],
                'project_code' => $row['project_code'],
                'client_name' => $row['client_name'],
                'client_id' => $row['client_id'],
                'regular_hours' => $lineRegular,
                'overtime_hours' => $lineOvertime,
                'regular_pay_piasters' => $linePay['regular_pay_piasters'],
                'overtime_pay_piasters' => $linePay['overtime_pay_piasters'],
                'total_pay_piasters' => $linePay['total_pay_piasters'],
            ];
        }

        return $lines;
    }

    /**
     * @param  array{regular_pay_piasters: int, overtime_pay_piasters: int, total_pay_piasters: int}  $totalPay
     * @return array{regular_pay_piasters: int, overtime_pay_piasters: int, total_pay_piasters: int}
     */
    private function allocateFullTimeLinePay(
        float $lineRegular,
        float $lineOvertime,
        float $lineHolidayOvertime,
        float $totalRegular,
        float $totalOvertime,
        float $totalHolidayOvertime,
        array $totalPay,
    ): array {
        $lineFilled = $lineRegular + $lineHolidayOvertime;
        $totalFilled = $totalRegular + $totalHolidayOvertime;

        if ($totalFilled > 0) {
            $regularPay = (int) round($totalPay['regular_pay_piasters'] * ($lineFilled / $totalFilled));
        } elseif ($totalOvertime > 0) {
            $regularPay = (int) round($totalPay['regular_pay_piasters'] * ($lineOvertime / $totalOvertime));
        } else {
            $regularPay = 0;
        }

        $overtimePay = $totalOvertime > 0
            ? (int) round($totalPay['overtime_pay_piasters'] * ($lineOvertime / $totalOvertime))
            : 0;

        return [
            'regular_pay_piasters' => $regularPay,
            'overtime_pay_piasters' => $overtimePay,
            'total_pay_piasters' => $regularPay + $overtimePay,
        ];
    }

    /**
     * Approved (and cancellation-requested) leave on working days in [from, to].
     * Weekends and public holidays are omitted — they were never in the commitment.
     *
     * @return array<string, array{fraction: float, name: string, name_ar: string|null, is_paid: bool}>
     */
    private function approvedLeaveByDate(Employee $employee, Carbon $from, Carbon $to): array
    {
        $from = $from->copy()->startOfDay();
        $to = $to->copy()->startOfDay();
        $rule = $this->workRules->current();
        $holidaySet = $this->holidaySetBetween($from, $to);

        $requests = LeaveRequest::query()
            ->with('leaveType')
            ->where('employee_id', $employee->id)
            ->whereIn('status', [
                LeaveRequestStatus::Approved->value,
                LeaveRequestStatus::CancellationRequested->value,
            ])
            ->where('start_date', '<=', $to->toDateString())
            ->where('end_date', '>=', $from->toDateString())
            ->get();

        $out = [];

        foreach ($requests as $request) {
            $type = $request->leaveType;
            $overlapStart = $request->start_date->greaterThan($from)
                ? $request->start_date->copy()->startOfDay()
                : $from->copy();
            $overlapEnd = $request->end_date->lessThan($to)
                ? $request->end_date->copy()->startOfDay()
                : $to->copy();

            foreach (CarbonPeriod::create($overlapStart, $overlapEnd) as $day) {
                if ($rule->isWeekend($day) || isset($holidaySet[$day->toDateString()])) {
                    continue;
                }

                $value = 1.0;

                if ($day->isSameDay($request->start_date) && $request->start_half_day) {
                    $value -= 0.5;
                }

                if ($day->isSameDay($request->end_date) && $request->end_half_day && ! $request->start_date->isSameDay($request->end_date)) {
                    $value -= 0.5;
                }

                $value = max(0.0, $value);
                if ($value <= 0.0) {
                    continue;
                }

                $date = $day->toDateString();
                $row = [
                    'fraction' => $value,
                    'name' => $type?->name_en ?: 'Leave',
                    'name_ar' => $type?->name_ar,
                    'is_paid' => (bool) ($type?->is_paid ?? false),
                ];

                if (! isset($out[$date])) {
                    $out[$date] = $row;

                    continue;
                }

                $existing = $out[$date];
                $useNew = $row['is_paid'] && ! $existing['is_paid'];
                $out[$date] = [
                    'fraction' => max($existing['fraction'], $row['fraction']),
                    'name' => $useNew ? $row['name'] : $existing['name'],
                    'name_ar' => $useNew ? $row['name_ar'] : $existing['name_ar'],
                    'is_paid' => $existing['is_paid'] || $row['is_paid'],
                ];
            }
        }

        ksort($out);

        return $out;
    }

    /**
     * @return array<string, float>
     */
    private function approvedLeaveFractions(Employee $employee, Carbon $from, Carbon $to, bool $paidOnly = false): array
    {
        $out = [];

        foreach ($this->approvedLeaveByDate($employee, $from, $to) as $date => $row) {
            if ($paidOnly && ! $row['is_paid']) {
                continue;
            }

            $out[$date] = $row['fraction'];
        }

        return $out;
    }

    /**
     * @return array<string, true>
     */
    private function holidaySetBetween(Carbon $from, Carbon $to): array
    {
        $set = [];
        $cursor = $from->copy()->startOfMonth();
        $last = $to->copy()->startOfMonth();

        while ($cursor->lte($last)) {
            foreach ($this->holidays->effectiveSet((int) $cursor->year, (int) $cursor->month) as $date => $flag) {
                $set[$date] = $flag;
            }
            $cursor->addMonthNoOverflow()->startOfMonth();
        }

        return $set;
    }

    /**
     * Shared month arithmetic used by every classify/pay entry point.
     *
     * @return array{
     *     scheme: PayScheme,
     *     month_hours: float,
     *     daily_hours: float,
     *     paid_leave_days: float,
     *     paid_leave_fractions: array<string, float>,
     *     adjusted_base: float,
     *     holiday_set: array<string, true>,
     *     month_start: Carbon,
     *     month_end: Carbon
     * }
     */
    private function monthContext(Employee $employee, int $year, int $month): array
    {
        $rule = $this->workRules->current();
        $scheme = $this->resolvePayScheme($employee);
        $monthHours = $this->monthBaseHours($scheme, $year, $month);
        $dailyHours = $this->dailyHoursForScheme($scheme, $rule);
        $monthStart = $this->monthCalculator->monthStart($year, $month);
        $monthEnd = $this->monthCalculator->monthEnd($year, $month);
        $paidLeaveFractions = $this->approvedLeaveFractions($employee, $monthStart, $monthEnd, true);
        $paidLeaveDays = round(array_sum($paidLeaveFractions), 2);
        $adjustedBase = max(0.0, $monthHours - ($paidLeaveDays * $dailyHours));

        return [
            'scheme' => $scheme,
            'month_hours' => $monthHours,
            'daily_hours' => $dailyHours,
            'paid_leave_days' => $paidLeaveDays,
            'paid_leave_fractions' => $paidLeaveFractions,
            'adjusted_base' => $adjustedBase,
            'holiday_set' => $this->holidays->effectiveSet($year, $month),
            'month_start' => $monthStart,
            'month_end' => $monthEnd,
        ];
    }

    /**
     * @param  list<string>|null  $employeeIds
     * @param  list<string>|null  $projectIds
     * @param  list<string>|null  $clientIds
     * @return list<string>
     */
    private function resolveEmployeeIds(
        Carbon $start,
        Carbon $end,
        ?array $employeeIds,
        ?array $projectIds,
        ?array $clientIds,
    ): array {
        if (! empty($employeeIds)) {
            return $employeeIds;
        }

        $query = DB::table('timesheet_entries as te')
            ->join('timesheets as t', 't.id', '=', 'te.timesheet_id')
            ->leftJoin('projects as p', 'p.id', '=', 'te.project_id')
            ->whereBetween('te.work_date', [$start->toDateString(), $end->toDateString()])
            ->whereColumn('te.work_date', '<=', 't.approved_through')
            ->distinct()
            ->select('t.employee_id');

        if (! empty($projectIds)) {
            $query->whereIn('te.project_id', $projectIds);
        }

        if (! empty($clientIds)) {
            $query->whereIn('p.client_id', $clientIds);
        }

        return $query->pluck('employee_id')->all();
    }

    /**
     * @return array{regular_hours: float, overtime_hours: float, regular_pay_piasters: int, overtime_pay_piasters: int, total_pay_piasters: int, hourly_rate_piasters: int, basic_salary_piasters: int}
     */
    private function payResult(
        float $regularHours,
        float $overtimeHours,
        int $regularPay,
        int $overtimePay,
        int $hourlyRate,
        int $basicSalary,
    ): array {
        return [
            'regular_hours' => round($regularHours, 2),
            'overtime_hours' => round($overtimeHours, 2),
            'regular_pay_piasters' => $regularPay,
            'overtime_pay_piasters' => $overtimePay,
            'total_pay_piasters' => $regularPay + $overtimePay,
            'hourly_rate_piasters' => $hourlyRate,
            'basic_salary_piasters' => $basicSalary,
        ];
    }
}
