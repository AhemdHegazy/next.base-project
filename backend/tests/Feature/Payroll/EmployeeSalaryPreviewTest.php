<?php

namespace Tests\Feature\Payroll;

use App\Enums\TimesheetStatus;
use App\Models\Client;
use App\Models\Employee;
use App\Models\PayrollPeriod;
use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\SalarySlip;
use App\Models\Service;
use App\Models\Timesheet;
use App\Models\TimesheetEntry;
use App\Models\User;
use App\Models\WorkRule;
use App\Services\PayrollService;
use Carbon\Carbon;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * FEAT-003 — the employee profile Salary tab is a read-only "mini payroll"
 * preview. It must (a) reconcile exactly with what a real payroll run would
 * store for the same employee/period and (b) persist nothing.
 */
class EmployeeSalaryPreviewTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $engineer;
    private Employee $employee;
    private Project $project;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(FeatureFlagSeeder::class);

        WorkRule::create([
            'standard_hours_per_day' => 8,
            'standard_working_days_per_month' => 22,
            'overtime_multiplier' => 1.5,
            'payday' => 1,
            'weekend_days' => [5, 6],
        ]);

        $this->admin = User::create([
            'name' => 'Admin', 'email' => 'admin@cyclecraft.test',
            'password' => Hash::make('password'), 'role' => 'admin',
        ]);
        $this->engineer = User::create([
            'name' => 'Eng', 'email' => 'eng@cyclecraft.test',
            'password' => Hash::make('password'), 'role' => 'user',
        ]);

        $this->employee = Employee::factory()->create([
            'full_name_en' => 'Jane Preview',
            'hourly_rate_piasters' => 5_000, // EGP 50/hr
        ]);

        $service = Service::factory()->create();
        $kind = ProjectKind::factory()->create();
        $client = Client::factory()->create(['name_en' => 'Client Alpha']);
        $this->project = Project::factory()->create([
            'client_id' => $client->id, 'service_id' => $service->id, 'project_kind_id' => $kind->id,
        ]);
    }

    private function tokenFor(User $user): string
    {
        return 'Bearer '.JWTAuth::fromUser($user);
    }

    private function makeTimesheet(string $date, float $hours, float $overtime, TimesheetStatus $status = TimesheetStatus::Approved): void
    {
        $day = Carbon::parse($date);
        $weekStart = $day->copy()->startOfWeek();

        $timesheet = Timesheet::create([
            'employee_id' => $this->employee->id,
            'week_start_date' => $weekStart->toDateString(),
            'week_end_date' => $weekStart->copy()->addDays(6)->toDateString(),
            'month' => (int) $day->format('n'),
            'year' => (int) $day->format('Y'),
            'status' => $status->value,
            'total_hours' => $hours,
            'total_overtime' => $overtime,
        ]);

        TimesheetEntry::create([
            'timesheet_id' => $timesheet->id,
            'project_id' => $this->project->id,
            'work_date' => $day->toDateString(),
            'hours' => $hours,
            'overtime_hours' => $overtime,
            'is_billable' => true,
        ]);
    }

    public function test_preview_reconciles_with_payroll_and_persists_nothing(): void
    {
        // 10 regular + 2 overtime @ 5000/hr, 1.5x OT.
        $this->makeTimesheet('2026-04-06', 10, 2);
        // A submitted (non-approved) sheet must NOT be counted.
        $this->makeTimesheet('2026-04-13', 4, 0, TimesheetStatus::Submitted);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson("/api/v1/admin/payroll/employees/{$this->employee->id}/salary-preview?date_from=2026-04-01&date_to=2026-04-30")
            ->assertStatus(200);

        // Numbers: 10 * 5000 = 50,000 ; 2 * 5000 * 1.5 = 15,000 ; total 65,000.
        $response
            ->assertJsonPath('data.regular_hours', 10)
            ->assertJsonPath('data.overtime_hours', 2)
            ->assertJsonPath('data.regular_pay_piasters', 50_000)
            ->assertJsonPath('data.overtime_pay_piasters', 15_000)
            ->assertJsonPath('data.total_pay_piasters', 65_000)
            ->assertJsonCount(1, 'data.lines');

        // Viewing the preview must create no payroll rows.
        $this->assertSame(0, PayrollPeriod::count());
        $this->assertSame(0, SalarySlip::count());

        // Now generate a real period for the same range and confirm the
        // persisted slip reconciles with the preview.
        $period = app(PayrollService::class)->generatePeriod(
            Carbon::parse('2026-04-01'),
            Carbon::parse('2026-04-30'),
            $this->admin,
        );
        $slip = $period->slips()->where('employee_id', $this->employee->id)->firstOrFail();

        $this->assertEquals($response->json('data.regular_pay_piasters'), $slip->regular_pay_piasters);
        $this->assertEquals($response->json('data.overtime_pay_piasters'), $slip->overtime_pay_piasters);
        $this->assertEquals($response->json('data.total_pay_piasters'), $slip->total_pay_piasters);
    }

    public function test_preview_accepts_month_param(): void
    {
        $this->makeTimesheet('2026-04-06', 8, 0);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson("/api/v1/admin/payroll/employees/{$this->employee->id}/salary-preview?month=2026-04")
            ->assertStatus(200)
            ->assertJsonPath('data.regular_hours', 8)
            ->assertJsonPath('data.total_pay_piasters', 40_000)
            ->assertJsonPath('data.date_from', '2026-04-01')
            ->assertJsonPath('data.date_to', '2026-04-30');
    }

    public function test_preview_denied_to_non_admin(): void
    {
        $this->withHeaders(['Authorization' => $this->tokenFor($this->engineer)])
            ->getJson("/api/v1/admin/payroll/employees/{$this->employee->id}/salary-preview?month=2026-04")
            ->assertStatus(403);
    }

    public function test_preview_requires_month_or_date_range(): void
    {
        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson("/api/v1/admin/payroll/employees/{$this->employee->id}/salary-preview")
            ->assertStatus(422);
    }
}
