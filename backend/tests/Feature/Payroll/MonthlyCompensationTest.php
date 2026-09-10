<?php

namespace Tests\Feature\Payroll;

use App\Enums\PayScheme;
use App\Models\Employee;
use App\Models\EmployeeType;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\WorkRule;
use App\Services\MonthlyCompensationService;
use App\Services\WorkingMonthCalculator;
use Carbon\Carbon;
use Database\Seeders\EmployeeTypeSeeder;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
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

    public function test_three_paid_leave_days_reduce_commitment_and_pay_full_salary_when_adjusted_base_is_met(): void
    {
        $employee = $this->fullTimeEmployee();
        $base = app(WorkingMonthCalculator::class)->fullTimeMonthHours(2026, 8);
        $adjusted = $base - 24.0;

        $this->createApprovedLeave($employee, '2026-08-03', '2026-08-05');
        $this->seedApprovedHours($employee, '2026-08-01', $adjusted, ['2026-08-03', '2026-08-04', '2026-08-05']);

        $calc = app(MonthlyCompensationService::class)->computeForEmployee(
            $employee->fresh('employeeType'),
            Carbon::parse('2026-08-01'),
            Carbon::parse('2026-08-31'),
        );

        $this->assertSame($adjusted, $calc['adjusted_base_hours']);
        $this->assertSame($adjusted, $calc['regular_hours']);
        $this->assertSame(0.0, $calc['overtime_hours']);
        $this->assertSame(1_500_000, $calc['regular_pay_piasters']);
        $this->assertSame(0, $calc['overtime_pay_piasters']);
    }

    public function test_hours_above_leave_adjusted_base_are_overtime_with_full_salary(): void
    {
        $employee = $this->fullTimeEmployee();
        $base = app(WorkingMonthCalculator::class)->fullTimeMonthHours(2026, 8);
        $adjusted = $base - 24.0;

        $this->createApprovedLeave($employee, '2026-08-03', '2026-08-05');
        $this->seedApprovedHours($employee, '2026-08-01', $adjusted + 14.0, ['2026-08-03', '2026-08-04', '2026-08-05']);

        $calc = app(MonthlyCompensationService::class)->computeForEmployee(
            $employee->fresh('employeeType'),
            Carbon::parse('2026-08-01'),
            Carbon::parse('2026-08-31'),
        );

        $this->assertSame($adjusted, $calc['adjusted_base_hours']);
        $this->assertSame($adjusted, $calc['regular_hours']);
        $this->assertSame(14.0, $calc['overtime_hours']);
        $this->assertSame(1_500_000, $calc['regular_pay_piasters']);
        $expectedOt = (int) round(14 * 1.25 * (1_500_000 / $adjusted));
        $this->assertSame($expectedOt, $calc['overtime_pay_piasters']);
    }

    public function test_unpaid_leave_does_not_reduce_the_monthly_commitment(): void
    {
        $employee = $this->fullTimeEmployee();
        $base = app(WorkingMonthCalculator::class)->fullTimeMonthHours(2026, 8);

        $this->createApprovedLeave($employee, '2026-08-03', '2026-08-05', paid: false);
        $this->seedApprovedHours($employee, '2026-08-01', $base);

        $calc = app(MonthlyCompensationService::class)->computeForEmployee(
            $employee->fresh('employeeType'),
            Carbon::parse('2026-08-01'),
            Carbon::parse('2026-08-31'),
        );

        $this->assertSame($base, $calc['adjusted_base_hours']);
        $this->assertSame($base, $calc['regular_hours']);
        $this->assertSame(0.0, $calc['overtime_hours']);
        $this->assertSame(1_500_000, $calc['regular_pay_piasters']);
    }

    public function test_pending_leave_does_not_reduce_the_monthly_commitment(): void
    {
        $employee = $this->fullTimeEmployee();
        $base = app(WorkingMonthCalculator::class)->fullTimeMonthHours(2026, 8);

        $this->createApprovedLeave($employee, '2026-08-03', '2026-08-05', paid: true, status: 'pending');
        $this->seedApprovedHours($employee, '2026-08-01', $base);

        $calc = app(MonthlyCompensationService::class)->computeForEmployee(
            $employee->fresh('employeeType'),
            Carbon::parse('2026-08-01'),
            Carbon::parse('2026-08-31'),
        );

        $this->assertSame($base, $calc['adjusted_base_hours']);
        $this->assertSame($base, $calc['regular_hours']);
        $this->assertSame(1_500_000, $calc['regular_pay_piasters']);
    }

    public function test_hours_logged_on_a_paid_leave_day_are_overtime_and_do_not_fill_the_commitment(): void
    {
        $employee = $this->fullTimeEmployee();
        $base = app(WorkingMonthCalculator::class)->fullTimeMonthHours(2026, 8);
        $adjusted = $base - 24.0;

        $this->createApprovedLeave($employee, '2026-08-03', '2026-08-05');
        $this->seedApprovedHours($employee, '2026-08-01', $adjusted, ['2026-08-03', '2026-08-04', '2026-08-05']);
        $this->seedSingleDayHours($employee, '2026-08-03', 8.0);

        $calc = app(MonthlyCompensationService::class)->computeForEmployee(
            $employee->fresh('employeeType'),
            Carbon::parse('2026-08-01'),
            Carbon::parse('2026-08-31'),
        );

        $this->assertSame($adjusted, $calc['adjusted_base_hours']);
        $this->assertSame($adjusted, $calc['regular_hours']);
        $this->assertSame(8.0, $calc['overtime_hours']);
        $this->assertSame(1_500_000, $calc['regular_pay_piasters']);
    }

    private function fullTimeEmployee(): Employee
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
     * @param  list<string>  $skipDates
     */
    private function seedApprovedHours(Employee $employee, string $startDate, float $hours, array $skipDates = []): void
    {
        $remaining = $hours;
        $day = Carbon::parse($startDate)->startOfMonth();
        $end = $day->copy()->endOfMonth();
        $rule = app(\App\Services\WorkRuleService::class)->current();
        $skip = array_flip($skipDates);
        $lastWorking = null;

        while ($remaining > 0 && $day->lte($end)) {
            if ($rule->isWeekend($day) || isset($skip[$day->toDateString()])) {
                $day->addDay();

                continue;
            }

            $lastWorking = $day->copy();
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

        if ($remaining > 0 && $lastWorking !== null) {
            $this->seedSingleDayHours($employee, $lastWorking->toDateString(), $remaining);
        }
    }

    private function createApprovedLeave(
        Employee $employee,
        string $start,
        string $end,
        bool $paid = true,
        string $status = 'approved',
        string $name = 'Annual Leave',
        bool $startHalfDay = false,
    ): LeaveRequest {
        $type = LeaveType::factory()->create([
            'is_paid' => $paid,
            'deduct_from_balance' => $paid,
            'name_en' => $name,
            'name_ar' => $paid ? 'إجازة سنوية' : 'إجازة بدون راتب',
        ]);

        $days = $start === $end ? ($startHalfDay ? 0.5 : 1.0) : 3.0;

        return LeaveRequest::create([
            'request_number' => 'LR-'.substr(str_replace('-', '', (string) Str::uuid()), 0, 16),
            'employee_id' => $employee->id,
            'leave_type_id' => $type->id,
            'start_date' => $start,
            'end_date' => $end,
            'start_half_day' => $startHalfDay,
            'total_days' => $days,
            'days_by_year' => ['2026' => $days],
            'reason' => 'Test leave.',
            'status' => $status,
            'deducts_balance' => $paid,
        ]);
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
