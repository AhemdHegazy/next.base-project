<?php

namespace Tests\Feature\Payroll;

use App\Enums\PayScheme;
use App\Models\Client;
use App\Models\Employee;
use App\Models\EmployeeType;
use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\PublicHoliday;
use App\Models\Service;
use App\Models\WorkRule;
use App\Services\MonthlyCompensationService;
use App\Services\WorkRuleService;
use App\Services\WorkingMonthCalculator;
use Carbon\Carbon;
use Database\Seeders\EmployeeTypeSeeder;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Hours logged on a public holiday that falls on an otherwise-working
 * day are always overtime, and they still burn the monthly commitment.
 *
 * Headline: a full-timer well under commitment, 8h on a holiday, used
 * to be paid 0 overtime (commitment-only classification). Now those 8h
 * are OT *and* fill the base so the salary is not pro-rated to zero.
 *
 * Do not seed PublicHolidaySeeder here — August 2026's 176h commitment
 * must stay put so MonthlyCompensationTest's hardcoded figures remain.
 */
class HolidayOvertimeTest extends TestCase
{
    use RefreshDatabase;

    /** Wednesday — a working day under the Fri/Sat weekend. */
    private const HOLIDAY = '2026-08-05';

    /** Last working day of August 2026 — enough prior days to fill the base. */
    private const LATE_HOLIDAY = '2026-08-31';

    /** Friday — a configured weekend day. */
    private const WEEKEND_HOLIDAY = '2026-08-07';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(FeatureFlagSeeder::class);
        $this->seed(EmployeeTypeSeeder::class);

        WorkRule::create([
            'standard_hours_per_day' => 8,
            'standard_working_days_per_month' => 22,
            'overtime_multiplier' => 1.25,
            'weekend_days' => [5, 6],
            'payday' => 1,
        ]);
    }

    public function test_full_time_holiday_hours_are_overtime_and_still_fill_the_commitment(): void
    {
        PublicHoliday::factory()->on(self::HOLIDAY)->create(['name' => 'Test holiday']);

        $employee = $this->fullTimer();
        $this->seedSingleDayHours($employee, self::HOLIDAY, 8.0);

        $calc = $this->computeAugust($employee);
        $base = $calc['adjusted_base_hours'];

        // August 2026 drops from 22 to 21 working days (168h) because of
        // the Wednesday holiday. 8h on it are overtime, but they still
        // fill 8h of the 168h so the salary is pro-rated from 8, not 0.
        $this->assertSame(168.0, $base);
        $this->assertSame(0.0, $calc['regular_hours']);
        $this->assertSame(8.0, $calc['overtime_hours']);
        $this->assertSame(8.0, $calc['holiday_overtime_hours']);
        $this->assertSame((int) round(1_500_000 * 8 / $base), $calc['regular_pay_piasters']);
        $this->assertSame((int) round(8 * 1.25 * (1_500_000 / $base)), $calc['overtime_pay_piasters']);
        $this->assertGreaterThan(0, $calc['overtime_pay_piasters']);
        $this->assertInvariants($calc);
    }

    public function test_full_time_already_over_commitment_still_pays_holiday_as_overtime(): void
    {
        PublicHoliday::factory()->on(self::LATE_HOLIDAY)->create(['name' => 'Test holiday']);

        $employee = $this->fullTimer();
        $base = app(WorkingMonthCalculator::class)->fullTimeMonthHours(2026, 8);
        $this->seedApprovedHoursSkipping($employee, $base, [self::LATE_HOLIDAY]);
        $this->seedSingleDayHours($employee, self::LATE_HOLIDAY, 8.0);

        $calc = $this->computeAugust($employee);

        $this->assertSame($base, $calc['regular_hours']);
        $this->assertEqualsWithDelta(8.0, $calc['overtime_hours'], 0.01);
        $this->assertSame(8.0, $calc['holiday_overtime_hours']);
        $this->assertSame(1_500_000, $calc['regular_pay_piasters']);
        $this->assertSame((int) round(8 * 1.25 * (1_500_000 / $base)), $calc['overtime_pay_piasters']);
        $this->assertGreaterThanOrEqual($calc['holiday_overtime_hours'], $calc['overtime_hours']);
    }

    public function test_part_time_holiday_hour_is_rate_times_multiplier(): void
    {
        PublicHoliday::factory()->on(self::HOLIDAY)->create(['name' => 'Test holiday']);

        $type = EmployeeType::where('code', 'part_time')->firstOrFail();
        $employee = Employee::factory()->create([
            'employee_type_id' => $type->id,
            'employment_type' => 'part_time',
            'basic_salary' => 0,
            'hourly_rate_piasters' => 20_000,
        ]);
        $this->seedSingleDayHours($employee, self::HOLIDAY, 8.0);

        $calc = $this->computeAugust($employee);

        $this->assertSame(0.0, $calc['regular_hours']);
        $this->assertSame(8.0, $calc['overtime_hours']);
        $this->assertSame(0, $calc['regular_pay_piasters']);
        $this->assertSame((int) round(8 * 20_000 * 1.25), $calc['overtime_pay_piasters']);
        $this->assertInvariants($calc);
    }

    public function test_freelance_holiday_hours_stay_regular(): void
    {
        PublicHoliday::factory()->on(self::HOLIDAY)->create(['name' => 'Test holiday']);

        $type = EmployeeType::where('code', 'contract')->firstOrFail();
        $this->assertSame(PayScheme::Freelance, $type->pay_scheme);

        $employee = Employee::factory()->create([
            'employee_type_id' => $type->id,
            'employment_type' => 'contract',
            'basic_salary' => 0,
            'hourly_rate_piasters' => 20_000,
        ]);
        $this->seedSingleDayHours($employee, self::HOLIDAY, 8.0);

        $calc = $this->computeAugust($employee);

        $this->assertSame(8.0, $calc['regular_hours']);
        $this->assertSame(0.0, $calc['overtime_hours']);
        $this->assertSame(0.0, $calc['holiday_overtime_hours']);
        $this->assertSame(8 * 20_000, $calc['total_pay_piasters']);
    }

    public function test_holiday_on_a_weekend_day_is_ordinary_regular_hours(): void
    {
        PublicHoliday::factory()->on(self::WEEKEND_HOLIDAY)->create(['name' => 'Friday feast']);

        $employee = $this->fullTimer();
        $this->seedSingleDayHours($employee, self::WEEKEND_HOLIDAY, 8.0);

        $calc = $this->computeAugust($employee);

        // Friday does not shrink the 176h commitment, and the hours are
        // regular while the month is unfilled (decision 3).
        $this->assertSame(176.0, $calc['adjusted_base_hours']);
        $this->assertSame(8.0, $calc['regular_hours']);
        $this->assertSame(0.0, $calc['overtime_hours']);
        $this->assertSame(0.0, $calc['holiday_overtime_hours']);
    }

    public function test_zero_adjusted_base_does_not_divide_by_zero(): void
    {
        WorkRule::query()->first()->update(['weekend_days' => [0, 1, 2, 3, 4, 5, 6]]);
        app(WorkRuleService::class)->flush();

        $employee = $this->fullTimer();
        $this->seedSingleDayHours($employee, self::HOLIDAY, 8.0);

        $calc = $this->computeAugust($employee);

        $this->assertSame(0.0, $calc['adjusted_base_hours']);
        $this->assertIsInt($calc['overtime_pay_piasters']);
        $this->assertIsInt($calc['regular_pay_piasters']);
    }

    public function test_holiday_only_month_still_allocates_regular_pay_to_the_project_line(): void
    {
        PublicHoliday::factory()->on(self::HOLIDAY)->create(['name' => 'Test holiday']);

        $employee = $this->fullTimer();
        $project = Project::factory()->create([
            'client_id' => Client::factory()->create()->id,
            'service_id' => Service::factory()->create()->id,
            'project_kind_id' => ProjectKind::factory()->create()->id,
        ]);
        $this->seedSingleDayHours($employee, self::HOLIDAY, 8.0, $project->id);

        $calc = $this->computeAugust($employee);

        $this->assertCount(1, $calc['lines']);
        $line = $calc['lines'][0];
        $this->assertSame(0.0, $line['regular_hours']);
        $this->assertSame(8.0, $line['overtime_hours']);
        $this->assertSame($calc['regular_pay_piasters'], $line['regular_pay_piasters']);
        $this->assertGreaterThan(0, $line['regular_pay_piasters']);
        $this->assertSame($calc['overtime_pay_piasters'], $line['overtime_pay_piasters']);
    }

    /**
     * @param  array<string, mixed>  $calc
     */
    private function assertInvariants(array $calc): void
    {
        $this->assertGreaterThanOrEqual($calc['holiday_overtime_hours'], $calc['overtime_hours']);
        $this->assertLessThanOrEqual(
            $calc['adjusted_base_hours'],
            round($calc['regular_hours'] + $calc['holiday_overtime_hours'], 2),
        );
    }

    private function fullTimer(): Employee
    {
        $type = EmployeeType::where('code', 'full_time')->firstOrFail();

        return Employee::factory()->create([
            'employee_type_id' => $type->id,
            'employment_type' => 'full_time',
            'basic_salary' => 1_500_000,
            'hourly_rate_piasters' => 0,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function computeAugust(Employee $employee): array
    {
        return app(MonthlyCompensationService::class)->computeForEmployee(
            $employee->fresh('employeeType'),
            Carbon::parse('2026-08-01'),
            Carbon::parse('2026-08-31'),
        );
    }

    /**
     * @param  list<string>  $skipDates
     */
    private function seedApprovedHoursSkipping(Employee $employee, float $hours, array $skipDates): void
    {
        $remaining = $hours;
        $day = Carbon::parse('2026-08-01')->startOfMonth();
        $end = $day->copy()->endOfMonth();
        $rule = app(WorkRuleService::class)->current();
        $skip = array_flip($skipDates);

        while ($remaining > 0 && $day->lte($end)) {
            if ($rule->isWeekend($day) || isset($skip[$day->toDateString()])) {
                $day->addDay();

                continue;
            }

            $chunk = min(8.0, $remaining);
            $this->seedSingleDayHours($employee, $day->toDateString(), $chunk);
            $remaining -= $chunk;
            $day->addDay();
        }
    }

    private function seedSingleDayHours(Employee $employee, string $date, float $hours, ?string $projectId = null): void
    {
        $day = Carbon::parse($date);
        $weekStart = $day->copy()->startOfWeek();

        $timesheet = \App\Models\Timesheet::firstOrCreate(
            [
                'employee_id' => $employee->id,
                'week_start_date' => $weekStart->toDateString(),
            ],
            [
                'week_end_date' => $weekStart->copy()->addDays(6)->toDateString(),
                'month' => (int) $day->format('n'),
                'year' => (int) $day->format('Y'),
                'status' => 'approved',
                'total_hours' => 0,
                'total_overtime' => 0,
            ],
        );

        \App\Models\TimesheetEntry::create([
            'timesheet_id' => $timesheet->id,
            'project_id' => $projectId,
            'work_date' => $day->toDateString(),
            'hours' => $hours,
            'overtime_hours' => 0,
            'is_billable' => false,
        ]);

        $timesheet->increment('total_hours', $hours);
    }
}
