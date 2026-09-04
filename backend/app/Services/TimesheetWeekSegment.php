<?php

namespace App\Services;

use Carbon\Carbon;

/**
 * One Sunday–Saturday week clipped to a single calendar month.
 *
 * A `timesheets` row used to be a whole week, so the week of 30 Aug 2026 held
 * two months' days behind one status and one Submit button — and August could
 * not be closed until a sheet that is mostly September had been dealt with.
 * A row is now a *segment* instead: 30–31 Aug and 1–5 Sep are two sheets, each
 * submitted and approved on its own.
 *
 * The invariant every caller may rely on:
 *
 *   start and end fall in the SAME calendar month, and the segment is the
 *   intersection of one Sunday–Saturday week with one month.
 *
 * That is what makes the denormalised `month` / `year` columns truthful rather
 * than "whichever month the Sunday happened to fall in", and it is why the
 * partial-submit watermarks (which are a prefix of the row's date range) still
 * mean exactly what they meant before.
 *
 * Segments never overlap and always tile the week, so `containing()` is total:
 * every date belongs to exactly one segment.
 */
final class TimesheetWeekSegment
{
    private function __construct(
        public readonly Carbon $start,
        public readonly Carbon $end,
    ) {
    }

    /**
     * The segment that owns `$date`.
     *
     * Callers pass the day the engineer wants to log, NOT a week start — the
     * clip is what turns 3 Sep into the 1–5 Sep segment rather than snapping
     * it back to the 30 Aug Sunday.
     */
    public static function containing(Carbon $date): self
    {
        // `copy()` on every derivation: Carbon mutates in place, and callers
        // hand us dates they still hold a reference to.
        $day = $date->copy()->startOfDay();

        // Carbon's startOfWeek defaults to Monday. The customer's Excel files
        // run Sunday to Saturday and we have to match.
        $weekStart = $day->copy()->startOfWeek(Carbon::SUNDAY);
        $weekEnd = $day->copy()->endOfWeek(Carbon::SATURDAY)->startOfDay();

        $monthStart = $day->copy()->startOfMonth();
        $monthEnd = $day->copy()->endOfMonth()->startOfDay();

        return new self(
            $weekStart->max($monthStart),
            $weekEnd->min($monthEnd),
        );
    }

    /** The segment starting on a stored `week_start_date`. */
    public static function startingAt(Carbon $start): self
    {
        return self::containing($start);
    }

    /** Inclusive, so a full week is 7 and a one-day head segment is 1. */
    public function dayCount(): int
    {
        return (int) $this->start->diffInDays($this->end) + 1;
    }

    /** True when the clip actually bit — i.e. the week straddles a month end. */
    public function isPartialWeek(): bool
    {
        return $this->dayCount() < 7;
    }

    /** @return list<string> Every date in the segment, as `Y-m-d`. */
    public function dates(): array
    {
        $dates = [];
        $cursor = $this->start->copy();

        while ($cursor->lte($this->end)) {
            $dates[] = $cursor->toDateString();
            $cursor->addDay();
        }

        return $dates;
    }

    public function startDate(): string
    {
        return $this->start->toDateString();
    }

    public function endDate(): string
    {
        return $this->end->toDateString();
    }

    public function month(): int
    {
        return (int) $this->start->format('n');
    }

    public function year(): int
    {
        return (int) $this->start->format('Y');
    }
}
