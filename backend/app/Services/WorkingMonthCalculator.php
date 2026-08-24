<?php

namespace App\Services;

use App\Models\PublicHoliday;
use App\Models\WorkRule;
use Carbon\Carbon;
use Carbon\CarbonPeriod;

/**
 * Counts working days in a calendar month using the same rules as leave:
 * not a configured weekend day and not a public holiday.
 */
class WorkingMonthCalculator
{
    public function __construct(
        private readonly WorkRuleService $workRules,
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
        $rule = $this->workRules->current();
        $start = $this->monthStart($year, $month);
        $end = $this->monthEnd($year, $month);
        $workingDays = $this->countWorkingDays($start, $end, $rule);
        $fullDay = (float) $rule->standard_hours_per_day;
        $partDay = $fullDay / 2;

        return [
            'working_days' => $workingDays,
            'full_time_hours' => round($workingDays * $fullDay, 2),
            'part_time_hours' => round($workingDays * $partDay, 2),
        ];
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
        $holidaySet = PublicHoliday::query()
            ->between($start->toDateString(), $end->toDateString())
            ->pluck('date')
            ->map(fn ($date) => $date->toDateString())
            ->flip()
            ->all();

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
