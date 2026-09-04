<?php

namespace Tests\Unit;

use App\Services\TimesheetWeekSegment;
use Carbon\Carbon;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * A timesheet row is a *week segment*: one Sunday–Saturday week clipped to a
 * single calendar month. The week of 30 Aug 2026 straddles a month end, so it
 * yields two segments — 30–31 Aug and 1–5 Sep — and that pair is the worked
 * example throughout these tests.
 */
class TimesheetWeekSegmentTest extends TestCase
{
    /** @return array<string, array{string, string, string}> */
    public static function segments(): array
    {
        return [
            // Straddling week: 30 Aug 2026 (Sun) – 5 Sep 2026 (Sat).
            'sunday in the head month' => ['2026-08-30', '2026-08-30', '2026-08-31'],
            'monday in the head month' => ['2026-08-31', '2026-08-30', '2026-08-31'],
            'tuesday in the tail month' => ['2026-09-01', '2026-09-01', '2026-09-05'],
            'thursday in the tail month' => ['2026-09-03', '2026-09-01', '2026-09-05'],
            'saturday closes the tail' => ['2026-09-05', '2026-09-01', '2026-09-05'],

            // A week wholly inside one month is unchanged by the clip.
            'whole week inside a month' => ['2026-08-05', '2026-08-02', '2026-08-08'],
            'week start inside a month' => ['2026-08-02', '2026-08-02', '2026-08-08'],

            // 1 Nov 2026 is itself a Sunday — clip is a no-op at both ends.
            'month beginning on a sunday' => ['2026-11-03', '2026-11-01', '2026-11-07'],

            // 31 Jan 2027 is a Sunday, so the head segment is a single day.
            'month ending on a saturday' => ['2027-01-30', '2027-01-24', '2027-01-30'],
            'one day head segment' => ['2027-01-31', '2027-01-31', '2027-01-31'],

            // February, and a leap year.
            'leap february tail' => ['2028-02-29', '2028-02-27', '2028-02-29'],
        ];
    }

    #[DataProvider('segments')]
    public function test_it_clips_the_week_to_the_month(
        string $date,
        string $expectedStart,
        string $expectedEnd,
    ): void {
        $segment = TimesheetWeekSegment::containing(Carbon::parse($date));

        $this->assertSame($expectedStart, $segment->start->toDateString());
        $this->assertSame($expectedEnd, $segment->end->toDateString());
    }

    #[DataProvider('segments')]
    public function test_a_segment_never_spans_two_months(string $date): void
    {
        $segment = TimesheetWeekSegment::containing(Carbon::parse($date));

        $this->assertSame($segment->start->format('Y-m'), $segment->end->format('Y-m'));
        $this->assertTrue($segment->start->lte($segment->end));
    }

    #[DataProvider('segments')]
    public function test_the_queried_date_falls_inside_its_own_segment(string $date): void
    {
        $day = Carbon::parse($date)->startOfDay();
        $segment = TimesheetWeekSegment::containing($day);

        $this->assertTrue($day->betweenIncluded($segment->start, $segment->end));
    }

    public function test_it_reports_the_day_count(): void
    {
        $this->assertSame(2, TimesheetWeekSegment::containing(Carbon::parse('2026-08-31'))->dayCount());
        $this->assertSame(5, TimesheetWeekSegment::containing(Carbon::parse('2026-09-03'))->dayCount());
        $this->assertSame(7, TimesheetWeekSegment::containing(Carbon::parse('2026-08-05'))->dayCount());
        $this->assertSame(1, TimesheetWeekSegment::containing(Carbon::parse('2027-01-31'))->dayCount());
    }

    /** The resolver must not mutate the Carbon it is handed. */
    public function test_it_does_not_mutate_the_input(): void
    {
        $date = Carbon::parse('2026-09-03 14:30:00');
        TimesheetWeekSegment::containing($date);

        $this->assertSame('2026-09-03 14:30:00', $date->format('Y-m-d H:i:s'));
    }

    /**
     * Every day of a straddling week belongs to exactly one of the two
     * segments, and together they tile the week with no gap and no overlap.
     */
    public function test_the_two_segments_tile_the_straddling_week(): void
    {
        $covered = [];

        for ($i = 0; $i < 7; $i++) {
            $day = Carbon::parse('2026-08-30')->addDays($i);
            $segment = TimesheetWeekSegment::containing($day);
            $covered[$segment->start->toDateString()][] = $day->toDateString();
        }

        $this->assertSame([
            '2026-08-30' => ['2026-08-30', '2026-08-31'],
            '2026-09-01' => ['2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04', '2026-09-05'],
        ], $covered);
    }
}
