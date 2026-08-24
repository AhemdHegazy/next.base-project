<?php

namespace Tests\Feature\Payroll;

use App\Enums\PayScheme;
use App\Models\Employee;
use App\Models\EmployeeType;
use App\Models\WorkRule;
use App\Services\MonthlyCompensationService;
use App\Services\WorkingMonthCalculator;
use Carbon\Carbon;
use Database\Seeders\EmployeeTypeSeeder;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MonthlyCompensationTest extends TestCase
{
    use RefreshDatabase;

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

    public function test_august_2026_working_days_with_fri_sat_weekend(): void
    {
        $calculator = app(WorkingMonthCalculator::class);

        $summary = $calculator->monthSummary(2026, 8);

        $this->assertSame(22, $summary['working_days']);
        $this->assertSame(176.0, $summary['full_time_hours']);
        $this->assertSame(88.0, $summary['part_time_hours']);
    }

    public function test_full_time_overtime_after_month_commitment(): void
    {
        $type = EmployeeType::where('code', 'full_time')->firstOrFail();
        $employee = Employee::factory()->create([
            'employee_type_id' => $type->id,
            'employment_type' => 'full_time',
            'basic_salary' => 1_500_000,
            'hourly_rate_piasters' => 0,
        ]);

        $base = app(WorkingMonthCalculator::class)->fullTimeMonthHours(2026, 8);
        $this->seedApprovedHours($employee, '2026-08-01', $base);
        $this->seedSingleDayHours($employee, '2026-08-01', 10.0); // Saturday — counts toward logged, not base days

        $calc = app(MonthlyCompensationService::class)->computeForEmployee(
            $employee->fresh('employeeType'),
            Carbon::parse('2026-08-01'),
            Carbon::parse('2026-08-31'),
        );

        $this->assertSame($base, $calc['adjusted_base_hours']);
        $this->assertSame($base, $calc['regular_hours']);
        $this->assertSame(10.0, $calc['overtime_hours']);
        $this->assertSame(1_500_000, $calc['regular_pay_piasters']);
        $expectedOt = (int) round(10 * 1.25 * (1_500_000 / $base));
        $this->assertSame($expectedOt, $calc['overtime_pay_piasters']);
    }

    public function test_full_time_prorates_when_under_commitment(): void
    {
        $type = EmployeeType::where('code', 'full_time')->firstOrFail();
        $employee = Employee::factory()->create([
            'employee_type_id' => $type->id,
            'employment_type' => 'full_time',
            'basic_salary' => 1_500_000,
        ]);

        $base = app(WorkingMonthCalculator::class)->fullTimeMonthHours(2026, 8);
        $this->seedApprovedHours($employee, '2026-08-01', 150);

        $calc = app(MonthlyCompensationService::class)->computeForEmployee(
            $employee->fresh('employeeType'),
            Carbon::parse('2026-08-01'),
            Carbon::parse('2026-08-31'),
        );

        $this->assertSame(150.0, $calc['regular_hours']);
        $this->assertSame(0.0, $calc['overtime_hours']);
        $this->assertSame((int) round(1_500_000 * 150 / $base), $calc['total_pay_piasters']);
    }

    public function test_part_time_overtime_after_half_commitment(): void
    {
        $type = EmployeeType::where('code', 'part_time')->firstOrFail();
        $employee = Employee::factory()->create([
            'employee_type_id' => $type->id,
            'employment_type' => 'part_time',
            'basic_salary' => 0,
            'hourly_rate_piasters' => 20_000,
        ]);

        $base = app(WorkingMonthCalculator::class)->partTimeMonthHours(2026, 8);
        $this->seedApprovedHours($employee, '2026-08-01', $base + 2);

        $calc = app(MonthlyCompensationService::class)->computeForEmployee(
            $employee->fresh('employeeType'),
            Carbon::parse('2026-08-01'),
            Carbon::parse('2026-08-31'),
        );

        $this->assertSame($base, $calc['adjusted_base_hours']);
        $this->assertSame($base, $calc['regular_hours']);
        $this->assertSame(2.0, $calc['overtime_hours']);
        $this->assertSame((int) round($base * 20_000), $calc['regular_pay_piasters']);
        $this->assertSame((int) round(2 * 20_000 * 1.25), $calc['overtime_pay_piasters']);
    }

    public function test_freelance_has_no_overtime(): void
    {
        $type = EmployeeType::where('code', 'contract')->firstOrFail();
        $this->assertSame(PayScheme::Freelance, $type->pay_scheme);

        $employee = Employee::factory()->create([
            'employee_type_id' => $type->id,
            'employment_type' => 'contract',
            'basic_salary' => 0,
            'hourly_rate_piasters' => 20_000,
        ]);

        $this->seedApprovedHours($employee, '2026-08-01', 90);

        $calc = app(MonthlyCompensationService::class)->computeForEmployee(
            $employee->fresh('employeeType'),
            Carbon::parse('2026-08-01'),
            Carbon::parse('2026-08-31'),
        );

        $this->assertSame(90.0, $calc['regular_hours']);
        $this->assertSame(0.0, $calc['overtime_hours']);
        $this->assertSame(90 * 20_000, $calc['total_pay_piasters']);
    }

    private function seedApprovedHours(Employee $employee, string $startDate, float $hours): void
    {
        $remaining = $hours;
        $day = Carbon::parse($startDate)->startOfMonth();
        $end = $day->copy()->endOfMonth();
        $rule = app(\App\Services\WorkRuleService::class)->current();

        while ($remaining > 0 && $day->lte($end)) {
            if ($rule->isWeekend($day)) {
                $day->addDay();

                continue;
            }

            $chunk = min(8.0, $remaining);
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
                'project_id' => null,
                'work_date' => $day->toDateString(),
                'hours' => $chunk,
                'overtime_hours' => 0,
                'is_billable' => false,
            ]);

            $timesheet->increment('total_hours', $chunk);
            $remaining -= $chunk;
            $day->addDay();
        }
    }

    private function seedSingleDayHours(Employee $employee, string $date, float $hours): void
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
            'project_id' => null,
            'work_date' => $day->toDateString(),
            'hours' => $hours,
            'overtime_hours' => 0,
            'is_billable' => false,
        ]);

        $timesheet->increment('total_hours', $hours);
    }
}
