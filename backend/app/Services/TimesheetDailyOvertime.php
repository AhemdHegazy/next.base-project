<?php

namespace App\Services;

use App\Models\WorkRule;
use Carbon\Carbon;

/**
 * Splits logged cell totals into regular vs overtime for timesheet display.
 *
 * Payroll still classifies OT by monthly hour commitment — this helper is
 * only the weekly Hours / OT columns and the grid OT column:
 *   - weekend (work_rules.weekend_days) → every hour is overtime
 *   - other days → first standard_hours_per_day across all rows that day
 *     are regular; the rest are overtime, allocated FIFO in row order
 */
class TimesheetDailyOvertime
{
    /**
     * Split one day's row totals (FIFO). Each value is the cell total
     * (regular + overtime combined).
     *
     * @param  list<float>  $rowTotals
     * @param  list<int>  $weekendDays  Carbon / JS day-of-week (0 = Sunday)
     * @return list<array{hours: float, overtime_hours: float}>
     */
    public function splitDay(
        array $rowTotals,
        Carbon $date,
        float $hoursPerDay,
        array $weekendDays,
    ): array {
        $isWeekend = in_array((int) $date->dayOfWeek, $weekendDays, true);
        $remainingRegular = $isWeekend ? 0.0 : max(0.0, $hoursPerDay);
        $splits = [];

        foreach ($rowTotals as $raw) {
            $total = round((float) $raw, 2);
            if ($total <= 0) {
                $splits[] = ['hours' => 0.0, 'overtime_hours' => 0.0];

                continue;
            }

            $regular = round(min($total, $remainingRegular), 2);
            $overtime = round($total - $regular, 2);
            $remainingRegular = round(max(0.0, $remainingRegular - $regular), 2);

            $splits[] = [
                'hours' => $regular,
                'overtime_hours' => $overtime,
            ];
        }

        return $splits;
    }

    /**
     * Split a mixed-date row list. Output is the same length and order
     * as `$rows`. Cell total is `hours + overtime_hours` so a backfill
     * of already-split (or unsplit) entries is safe.
     *
     * @param  list<array{work_date: string, hours?: float, overtime_hours?: float}>  $rows
     * @param  list<int>  $weekendDays
     * @return list<array{hours: float, overtime_hours: float}>
     */
    public function splitRows(array $rows, float $hoursPerDay, array $weekendDays): array
    {
        $byDate = [];
        foreach ($rows as $index => $row) {
            $date = (string) ($row['work_date'] ?? '');
            $byDate[$date][] = $index;
        }

        $out = array_fill(0, count($rows), ['hours' => 0.0, 'overtime_hours' => 0.0]);

        foreach ($byDate as $dateStr => $indices) {
            if ($dateStr === '') {
                continue;
            }

            $totals = [];
            foreach ($indices as $index) {
                $row = $rows[$index];
                $totals[] = (float) ($row['hours'] ?? 0) + (float) ($row['overtime_hours'] ?? 0);
            }

            $splits = $this->splitDay(
                $totals,
                Carbon::parse($dateStr)->startOfDay(),
                $hoursPerDay,
                $weekendDays,
            );

            foreach ($indices as $i => $index) {
                $out[$index] = $splits[$i];
            }
        }

        return $out;
    }

    /**
     * @return list<int>
     */
    public function weekendDays(?WorkRule $rule): array
    {
        $days = $rule?->weekend_days;

        return is_array($days) && $days !== [] ? $days : WorkRule::DEFAULT_WEEKEND_DAYS;
    }
}
