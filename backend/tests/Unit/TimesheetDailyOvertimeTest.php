<?php

namespace Tests\Unit;

use App\Services\TimesheetDailyOvertime;
use Carbon\Carbon;
use PHPUnit\Framework\TestCase;

class TimesheetDailyOvertimeTest extends TestCase
{
    private TimesheetDailyOvertime $classifier;

    /** @var list<int> */
    private array $weekendDays = [5, 6];

    protected function setUp(): void
    {
        parent::setUp();
        $this->classifier = new TimesheetDailyOvertime();
    }

    public function test_weekday_under_cap_is_all_regular(): void
    {
        $splits = $this->classifier->splitDay(
            [8.0],
            Carbon::parse('2026-04-13'), // Monday
            8.0,
            $this->weekendDays,
        );

        $this->assertSame(8.0, $splits[0]['hours']);
        $this->assertSame(0.0, $splits[0]['overtime_hours']);
    }

    public function test_weekday_over_cap_spills_to_overtime(): void
    {
        $splits = $this->classifier->splitDay(
            [10.0],
            Carbon::parse('2026-04-13'),
            8.0,
            $this->weekendDays,
        );

        $this->assertSame(8.0, $splits[0]['hours']);
        $this->assertSame(2.0, $splits[0]['overtime_hours']);
    }

    public function test_two_rows_share_the_daily_cap_fifo(): void
    {
        $splits = $this->classifier->splitDay(
            [5.0, 5.0],
            Carbon::parse('2026-04-13'),
            8.0,
            $this->weekendDays,
        );

        $this->assertSame(5.0, $splits[0]['hours']);
        $this->assertSame(0.0, $splits[0]['overtime_hours']);
        $this->assertSame(3.0, $splits[1]['hours']);
        $this->assertSame(2.0, $splits[1]['overtime_hours']);
    }

    public function test_weekend_hours_are_all_overtime(): void
    {
        $splits = $this->classifier->splitDay(
            [6.0],
            Carbon::parse('2026-04-18'), // Saturday
            8.0,
            $this->weekendDays,
        );

        $this->assertSame(0.0, $splits[0]['hours']);
        $this->assertSame(6.0, $splits[0]['overtime_hours']);
    }

    public function test_friday_is_weekend_under_default_rules(): void
    {
        $splits = $this->classifier->splitDay(
            [5.5],
            Carbon::parse('2026-04-17'), // Friday
            8.0,
            $this->weekendDays,
        );

        $this->assertSame(0.0, $splits[0]['hours']);
        $this->assertSame(5.5, $splits[0]['overtime_hours']);
    }

    public function test_split_rows_groups_by_date_and_keeps_order(): void
    {
        $splits = $this->classifier->splitRows(
            [
                ['work_date' => '2026-04-13', 'hours' => 9.0], // Mon 8+1
                ['work_date' => '2026-04-18', 'hours' => 4.0], // Sat 0+4
                ['work_date' => '2026-04-13', 'hours' => 2.0], // Mon leftover all OT
            ],
            8.0,
            $this->weekendDays,
        );

        $this->assertSame(8.0, $splits[0]['hours']);
        $this->assertSame(1.0, $splits[0]['overtime_hours']);
        $this->assertSame(0.0, $splits[1]['hours']);
        $this->assertSame(4.0, $splits[1]['overtime_hours']);
        $this->assertSame(0.0, $splits[2]['hours']);
        $this->assertSame(2.0, $splits[2]['overtime_hours']);
    }

    public function test_backfill_combines_existing_hours_and_overtime(): void
    {
        $splits = $this->classifier->splitRows(
            [
                ['work_date' => '2026-04-13', 'hours' => 8.0, 'overtime_hours' => 2.5],
            ],
            8.0,
            $this->weekendDays,
        );

        $this->assertSame(8.0, $splits[0]['hours']);
        $this->assertSame(2.5, $splits[0]['overtime_hours']);
    }
}
