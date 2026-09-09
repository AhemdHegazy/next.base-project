<?php

namespace App\Services;

use App\Models\WorkRule;
use Carbon\Carbon;
use Carbon\CarbonPeriod;

/**
 * Counts working days in a calendar month using the same rules as leave:
 * not a configured weekend day and not a public holiday.
 */
class WorkingMonthCalculator
{
    /**
     * Per-instance memo keyed `Y-m`. A timesheet list classifies many
     * employees against the same handful of months, and each miss costs
     * a public-holiday query plus a day-by-day walk. Scoped to the
     * request, so an admin editing work rules still sees fresh numbers
     * on the next one.
     *
     * @var array<string, array{working_days: int, full_time_hours: float, part_time_hours: float}>
     */
    private array $monthSummaryCache = [];

    public function __construct(
        private readonly WorkRuleService $workRules,
        private readonly PublicHolidayCalendar $holidays,
    ) {
    }

    public function monthStart(int $year, int $month): Carbon
    {
        return Carbon::createFromDate($year, $month, 1)->startOfDay();
    }

    public function monthEnd(int $year, int $month): Carbon
    {
        return Carbon::createFromDate($year, $month, 1)->endOfMonth()->startOfDay();
    }

    /**
     * @return array{working_days: int, full_time_hours: float, part_time_hours: float}
     */
    public function monthSummary(int $year, int $month): array
    {
        $cacheKey = sprintf('%04d-%02d', $year, $month);
        if (isset($this->monthSummaryCache[$cacheKey])) {
            return $this->monthSummaryCache[$cacheKey];
        }

        $rule = $this->workRules->current();
        $start = $this->monthStart($year, $month);
        $end = $this->monthEnd($year, $month);
        $workingDays = $this->countWorkingDays($start, $end, $rule);
        $fullDay = (float) $rule->standard_hours_per_day;
        $partDay = $fullDay / 2;

        return $this->monthSummaryCache[$cacheKey] = [
            'working_days' => $workingDays,
            'full_time_hours' => round($workingDays * $fullDay, 2),
            'part_time_hours' => round($workingDays * $partDay, 2),
        ];
    }

    /**
     * Every calendar month of a year as a payroll period.
     *
     * Same numbers payroll and the overtime classification use, so the
     * Work rules page can show an admin exactly what commitment any
     * month carries — not just the current one.
     *
     * @return list<array{
     *     year: int,
     *     month: int,
     *     key: string,
     *     label: string,
     *     short_label: string,
     *     start_date: string,
     *     end_date: string,
     *     working_days: int,
     *     full_time_hours: float,
     *     part_time_hours: float,
     *     public_holidays: int,
     *     holidays: list<array{date: string, name: string, name_ar: string|null, on_weekend: bool}>,
     *     is_current: bool
     * }>
     */
    public function yearSummary(int $year, ?Carbon $today = null): array
    {
        $today ??= Carbon::today();
        $rule = $this->workRules->current();
        $this->holidays->warmYear($year);
        $months = [];

        for ($month = 1; $month <= 12; $month++) {
            $start = $this->monthStart($year, $month);
            $end = $this->monthEnd($year, $month);
            $summary = $this->monthSummary($year, $month);

            $months[] = [
                'year' => $year,
                'month' => $month,
                'key' => sprintf('%04d-%02d', $year, $month),
                'label' => $start->format('F Y'),
                'short_label' => $start->format('M'),
                'start_date' => $start->toDateString(),
                'end_date' => $end->toDateString(),
                'working_days' => $summary['working_days'],
                'full_time_hours' => $summary['full_time_hours'],
                'part_time_hours' => $summary['part_time_hours'],
                'public_holidays' => $this->countPublicHolidays($start, $end),
                'holidays' => $this->monthHolidayDetail($year, $month, $rule),
                'is_current' => (int) $today->year === $year && (int) $today->month === $month,
            ];
        }

        return $months;
    }

    /**
     * Holidays that land on a day the month would otherwise have worked.
     * Weekend-landing holidays are listed in `holidays` with `on_weekend`
     * but do not count here — they do not shrink the commitment.
     */
    public function countPublicHolidays(Carbon $start, Carbon $end, ?WorkRule $rule = null): int
    {
        return count($this->holidays->effectiveSetBetween($start, $end));
    }

    /**
     * @return list<array{date: string, name: string, name_ar: string|null, on_weekend: bool}>
     */
    private function monthHolidayDetail(int $year, int $month, WorkRule $rule): array
    {
        unset($rule);

        return $this->holidays->forMonth($year, $month);
    }

    public function fullTimeMonthHours(int $year, int $month): float
    {
        return $this->monthSummary($year, $month)['full_time_hours'];
    }

    public function partTimeMonthHours(int $year, int $month): float
    {
        return $this->monthSummary($year, $month)['part_time_hours'];
    }

    public function countWorkingDays(Carbon $start, Carbon $end, ?WorkRule $rule = null): int
    {
        $rule ??= $this->workRules->current();
        $holidaySet = $this->holidays->effectiveSetBetween($start, $end);

        $count = 0;

        foreach (CarbonPeriod::create($start, $end) as $day) {
            if ($rule->isWeekend($day)) {
                continue;
            }

            if (isset($holidaySet[$day->toDateString()])) {
                continue;
            }

            $count++;
        }

        return $count;
    }

    public function dailyHoursForFullTime(?WorkRule $rule = null): float
    {
        return (float) ($rule ?? $this->workRules->current())->standard_hours_per_day;
    }

    public function dailyHoursForPartTime(?WorkRule $rule = null): float
    {
        return $this->dailyHoursForFullTime($rule) / 2;
    }
}
