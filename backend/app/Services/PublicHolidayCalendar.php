<?php

namespace App\Services;

use App\Models\PublicHoliday;
use Carbon\Carbon;

/**
 * Request-scoped public-holiday lookup.
 *
 * One set definition serves everything: holiday dates that do **not**
 * land on a configured weekend day (a Friday holiday behaves like any
 * Friday — it is not holiday-overtime). Bound as a singleton so
 * `warmYear()` actually pays off across WorkingMonthCalculator and
 * MonthlyCompensationService in the same request.
 */
class PublicHolidayCalendar
{
    /**
     * @var array<int, list<array{date: string, name: string, name_ar: string|null}>>
     */
    private array $yearCache = [];

    public function __construct(
        private readonly WorkRuleService $workRules,
    ) {
    }

    public function warmYear(int $year): void
    {
        if (isset($this->yearCache[$year])) {
            return;
        }

        $this->yearCache[$year] = PublicHoliday::query()
            ->forYear($year)
            ->orderBy('date')
            ->get(['date', 'name', 'name_ar'])
            ->map(fn (PublicHoliday $holiday): array => [
                'date' => $holiday->date->toDateString(),
                'name' => $holiday->name,
                'name_ar' => $holiday->name_ar,
            ])
            ->all();
    }

    /**
     * @return list<array{date: string, name: string, name_ar: string|null, on_weekend: bool}>
     */
    public function forMonth(int $year, int $month): array
    {
        $this->warmYear($year);
        $rule = $this->workRules->current();
        $prefix = sprintf('%04d-%02d', $year, $month);
        $out = [];

        foreach ($this->yearCache[$year] as $row) {
            if (! str_starts_with($row['date'], $prefix)) {
                continue;
            }

            $out[] = [
                'date' => $row['date'],
                'name' => $row['name'],
                'name_ar' => $row['name_ar'],
                'on_weekend' => $rule->isWeekend(Carbon::parse($row['date'])),
            ];
        }

        return $out;
    }

    /**
     * Holiday dates in the month that fall on an otherwise-working day.
     *
     * @return array<string, true>
     */
    public function effectiveSet(int $year, int $month): array
    {
        $set = [];

        foreach ($this->forMonth($year, $month) as $holiday) {
            if ($holiday['on_weekend']) {
                continue;
            }

            $set[$holiday['date']] = true;
        }

        return $set;
    }

    /**
     * @return array<string, true>
     */
    public function effectiveSetBetween(Carbon $start, Carbon $end): array
    {
        $set = [];
        $from = $start->toDateString();
        $to = $end->toDateString();
        $cursor = $start->copy()->startOfMonth();
        $last = $end->copy()->startOfMonth();

        while ($cursor->lte($last)) {
            foreach ($this->effectiveSet((int) $cursor->year, (int) $cursor->month) as $date => $_) {
                if ($date >= $from && $date <= $to) {
                    $set[$date] = true;
                }
            }

            $cursor = $cursor->copy()->addMonthNoOverflow()->startOfMonth();
        }

        return $set;
    }

    public function flush(): void
    {
        $this->yearCache = [];
    }
}
