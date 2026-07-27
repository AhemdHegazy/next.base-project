<?php

namespace App\Services;

use App\Models\PublicHoliday;
use Carbon\Carbon;
use Carbon\CarbonPeriod;

/**
 * Computes leave duration in working days.
 *
 * Working day = not a weekend (configurable `work_rules.weekend_days`,
 * integers 0=Sunday…6=Saturday — never hardcode Fri/Sat) and not a
 * `public_holidays` date. Half-day boundaries subtract 0.5 when the
 * boundary date is itself a working day.
 *
 * The result carries a per-calendar-year split so requests spanning a
 * year boundary reserve against each year's balance row. The split is
 * PERSISTED on the request at submit time — later config changes never
 * re-shape an existing reservation.
 */
class LeaveDurationCalculator
{
    public function __construct(
        private readonly WorkRuleService $workRules,
    ) {}

    /**
     * @return array{total: float, by_year: array<string, float>, calendar_days: int, holidays: int, weekend_days: int}
     */
    public function calculate(Carbon $start, Carbon $end, bool $startHalfDay = false, bool $endHalfDay = false): array
    {
        $start = $start->copy()->startOfDay();
        $end = $end->copy()->startOfDay();

        $rule = $this->workRules->current();

        $holidaySet = PublicHoliday::query()
            ->between($start->toDateString(), $end->toDateString())
            ->pluck('date')
            ->map(fn ($date) => $date->toDateString())
            ->flip()
            ->all();

        $byYear = [];
        $calendarDays = 0;
        $holidayCount = 0;
        $weekendCount = 0;

        foreach (CarbonPeriod::create($start, $end) as $day) {
            $calendarDays++;

            if ($rule->isWeekend($day)) {
                $weekendCount++;

                continue;
            }

            if (isset($holidaySet[$day->toDateString()])) {
                $holidayCount++;

                continue;
            }

            $year = (string) $day->year;
            $byYear[$year] = ($byYear[$year] ?? 0.0) + 1.0;
        }

        // Half-day boundaries only bite when the boundary date actually
        // counts as a working day (a half-day flag on a Friday or a
        // public holiday changes nothing).
        if ($startHalfDay && $this->isCountedDay($start, $rule, $holidaySet)) {
            $byYear[(string) $start->year] -= 0.5;
        }

        // On a single-day request only start_half_day applies —
        // validation rejects end_half_day for single days.
        if ($endHalfDay && ! $start->isSameDay($end) && $this->isCountedDay($end, $rule, $holidaySet)) {
            $byYear[(string) $end->year] -= 0.5;
        }

        $byYear = array_map(fn (float $days) => round($days, 2), $byYear);
        // Drop years that netted out to zero (e.g. a half-day flag on
        // the only working day of that year's slice).
        $byYear = array_filter($byYear, fn (float $days) => $days > 0);

        return [
            'total' => round(array_sum($byYear), 2),
            'by_year' => $byYear,
            'calendar_days' => $calendarDays,
            'holidays' => $holidayCount,
            'weekend_days' => $weekendCount,
        ];
    }

    /**
     * @param  array<string, int>  $holidaySet  date-string keyed set
     */
    private function isCountedDay(Carbon $day, \App\Models\WorkRule $rule, array $holidaySet): bool
    {
        return ! $rule->isWeekend($day) && ! isset($holidaySet[$day->toDateString()]);
    }
}
