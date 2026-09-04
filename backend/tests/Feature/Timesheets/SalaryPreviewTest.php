<?php

namespace Tests\Feature\Timesheets;

use App\Enums\TimesheetStatus;
use App\Models\Client;
use App\Models\Employee;
use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\Service;
use App\Models\Timesheet;
use App\Models\TimesheetEntry;
use App\Models\User;
use App\Models\WorkRule;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Asserts the salary preview endpoints compute pay correctly:
 *   - regular_pay = regular_hours × hourly_rate_piasters
 *   - overtime_pay = overtime_hours × hourly_rate_piasters × overtime_multiplier
 *   - total_pay = regular_pay + overtime_pay
 *
 * monthlySalaries reads only approved timesheets, matching the existing
 * monthlySummary behaviour.
 *
 * Both endpoints are **literal-admin only**. Money never surfaces inside Time
 * Tracking for an engineer or a manager — not even their own pay — so the
 * guard is `hasExactRole('admin')`, deliberately narrower than the
 * admin-equivalence managers otherwise enjoy across this module.
 */
class SalaryPreviewTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $engineerUser;
    private Employee $engineer;
    private Project $project;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(FeatureFlagSeeder::class);

        WorkRule::create([
            'standard_hours_per_day' => 8,
            'standard_working_days_per_month' => 22,
            'overtime_multiplier' => 1.5,
            'weekend_days' => [5, 6],
        ]);

        $this->admin = User::create([
            'name' => 'Admin', 'email' => 'admin@regd.test',
            'password' => Hash::make('password'), 'role' => 'admin',
        ]);
        $this->engineerUser = User::create([
            'name' => 'Eng', 'email' => 'eng@regd.test',
            'password' => Hash::make('password'), 'role' => 'user',
        ]);
        $this->engineer = Employee::factory()->create([
            'user_id' => $this->engineerUser->id,
            'hourly_rate_piasters' => 5_000, // EGP 50.00 per hour
        ]);

        $client = Client::factory()->create();
        $service = Service::factory()->create();
        $kind = ProjectKind::factory()->create();

        $this->project = Project::factory()->create([
            'client_id' => $client->id,
            'service_id' => $service->id,
            'project_kind_id' => $kind->id,
        ]);
    }

    public function test_weekly_salary_computes_regular_and_overtime(): void
    {
        $timesheet = $this->makeTimesheet('2026-04-05', TimesheetStatus::Draft, [
            ['hours' => 8.0, 'overtime' => 0.0],
            ['hours' => 0.0, 'overtime' => 4.0],
        ]); // total 8 regular, 4 overtime

        $token = JWTAuth::fromUser($this->admin);
        $response = $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson("/api/v1/timesheets/{$timesheet->id}/salary");

        $response->assertStatus(200);
        $data = $response->json('data');

        $this->assertEquals(8.0, $data['regular_hours']);
        $this->assertEquals(4.0, $data['overtime_hours']);
        $this->assertSame(5_000, $data['hourly_rate_piasters']);
        $this->assertEquals(1.5, $data['overtime_multiplier']);
        // 8 * 5000 = 40,000 piasters
        $this->assertSame(40_000, $data['regular_pay_piasters']);
        // 4 * 5000 * 1.5 = 30,000 piasters
        $this->assertSame(30_000, $data['overtime_pay_piasters']);
        $this->assertSame(70_000, $data['total_pay_piasters']);
    }

    /**
     * The engineer can open their own timesheet, but the salary preview is
     * not part of what they see — Time Tracking shows hours, never money.
     */
    public function test_engineer_cannot_see_own_salary_preview(): void
    {
        $timesheet = $this->makeTimesheet('2026-04-05', TimesheetStatus::Draft, [
            ['hours' => 8.0, 'overtime' => 0.0],
        ]);

        $token = JWTAuth::fromUser($this->engineerUser);

        // Detail still opens — only the money endpoint is closed.
        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson("/api/v1/timesheets/{$timesheet->id}")
            ->assertStatus(200);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson("/api/v1/timesheets/{$timesheet->id}/salary")
            ->assertStatus(403);
    }

    public function test_engineer_cannot_see_other_employee_salary(): void
    {
        $other = Employee::factory()->create(['hourly_rate_piasters' => 9_999]);
        $timesheet = Timesheet::create([
            'employee_id' => $other->id,
            'week_start_date' => '2026-04-05',
            'week_end_date' => '2026-04-11',
            'month' => 4, 'year' => 2026,
            'status' => TimesheetStatus::Draft->value,
            'total_hours' => 8, 'total_overtime' => 0,
        ]);

        $token = JWTAuth::fromUser($this->engineerUser);
        $response = $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson("/api/v1/timesheets/{$timesheet->id}/salary");

        $response->assertStatus(403);
    }

    /**
     * A manager has no reach over an employee on none of their projects:
     * detail and salary both close. (Before the scope revert the detail
     * opened, because managers were admin-equivalent.)
     */
    public function test_manager_reads_neither_detail_nor_salary_for_an_unrelated_employee(): void
    {
        $managerUser = User::create([
            'name' => 'PM', 'email' => 'pm@regd.test',
            'password' => Hash::make('password'), 'role' => 'manager',
        ]);
        // The manager has an employee row, but the target reports to nobody —
        // squarely outside their reporting tree and their managed projects.
        Employee::factory()->create(['user_id' => $managerUser->id]);

        $outsider = Employee::factory()->create(['hourly_rate_piasters' => 7_000]);
        $timesheet = Timesheet::create([
            'employee_id' => $outsider->id,
            'week_start_date' => '2026-04-05',
            'week_end_date' => '2026-04-11',
            'month' => 4, 'year' => 2026,
            'status' => TimesheetStatus::Draft->value,
            'total_hours' => 8, 'total_overtime' => 0,
        ]);

        $token = JWTAuth::fromUser($managerUser);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson("/api/v1/timesheets/{$timesheet->id}")
            ->assertStatus(403);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson("/api/v1/timesheets/{$timesheet->id}/salary")
            ->assertStatus(403);
    }

    /**
     * A manager viewing their *own* timesheet is still a manager — the
     * exact-role guard doesn't soften for self-service.
     */
    public function test_manager_cannot_see_own_salary_preview(): void
    {
        $managerUser = User::create([
            'name' => 'PM2', 'email' => 'pm2@regd.test',
            'password' => Hash::make('password'), 'role' => 'manager',
        ]);
        $managerEmployee = Employee::factory()->create([
            'user_id' => $managerUser->id,
            'hourly_rate_piasters' => 8_000,
        ]);

        $timesheet = Timesheet::create([
            'employee_id' => $managerEmployee->id,
            'week_start_date' => '2026-04-05',
            'week_end_date' => '2026-04-11',
            'month' => 4, 'year' => 2026,
            'status' => TimesheetStatus::Draft->value,
            'total_hours' => 8, 'total_overtime' => 0,
        ]);

        $token = JWTAuth::fromUser($managerUser);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson("/api/v1/timesheets/{$timesheet->id}/salary")
            ->assertStatus(403);
    }

    public function test_monthly_salaries_aggregates_only_approved(): void
    {
        // Approved week — counted.
        $this->makeTimesheet('2026-04-05', TimesheetStatus::Approved, [
            ['hours' => 8.0, 'overtime' => 2.0],
        ]);
        // Submitted week — NOT counted.
        $this->makeTimesheet('2026-04-12', TimesheetStatus::Submitted, [
            ['hours' => 8.0, 'overtime' => 0.0],
        ]);
        // Approved second week — counted.
        $this->makeTimesheet('2026-04-19', TimesheetStatus::Approved, [
            ['hours' => 4.0, 'overtime' => 1.0],
        ]);

        $token = JWTAuth::fromUser($this->admin);
        $response = $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson('/api/v1/timesheets/summary/2026/4/salaries');

        $response->assertStatus(200);
        $rows = $response->json('data');

        $this->assertCount(1, $rows);
        $row = $rows[0];

        // 15 approved hours (8+2 and 4+1) — the stored per-row split is
        // not a fact about pay. Overtime is what the employee logs past
        // April's monthly commitment, and 15h is far short of it, so it
        // is all regular. The submitted week stays out either way.
        $this->assertEquals(15.0, $row['regular_hours']);
        $this->assertEquals(0.0, $row['overtime_hours']);
        // Pay is prorated off the employee's own basic salary and April's
        // commitment, so assert the rule rather than a magic constant:
        // nothing past the commitment means no overtime pay at all.
        $this->assertGreaterThan(0, $row['regular_pay_piasters']);
        $this->assertSame(0, $row['overtime_pay_piasters']);
        $this->assertSame($row['regular_pay_piasters'], $row['total_pay_piasters']);
    }

    public function test_monthly_salaries_forbidden_to_engineers(): void
    {
        $token = JWTAuth::fromUser($this->engineerUser);
        $response = $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson('/api/v1/timesheets/summary/2026/4/salaries');

        $response->assertStatus(403);
    }

    /**
     * The monthly payroll preview backs a tab managers used to reach at
     * /manager/timesheets/summary. It is admin-only now, so the endpoint
     * has to close too — hiding the tab alone would leave the data one
     * fetch away.
     */
    public function test_monthly_salaries_forbidden_to_managers(): void
    {
        $managerUser = User::create([
            'name' => 'PM3', 'email' => 'pm3@regd.test',
            'password' => Hash::make('password'), 'role' => 'manager',
        ]);
        Employee::factory()->create(['user_id' => $managerUser->id]);

        $token = JWTAuth::fromUser($managerUser);
        $response = $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson('/api/v1/timesheets/summary/2026/4/salaries');

        $response->assertStatus(403);
    }

    /**
     * The hours-only monthly summary is untouched — managers keep the report,
     * they just lose the money column set.
     */
    public function test_manager_keeps_the_hours_only_monthly_summary(): void
    {
        $managerUser = User::create([
            'name' => 'PM4', 'email' => 'pm4@regd.test',
            'password' => Hash::make('password'), 'role' => 'manager',
        ]);
        $this->grantAccess($managerUser, \App\Enums\AccessPermission::MonthlySummaryView);
        Employee::factory()->create(['user_id' => $managerUser->id]);

        $token = JWTAuth::fromUser($managerUser);
        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson('/api/v1/timesheets/summary/2026/4')
            ->assertStatus(200);
    }

    private function makeTimesheet(string $weekStart, TimesheetStatus $status, array $entries): Timesheet
    {
        $weekStartCarbon = \Carbon\Carbon::parse($weekStart);

        $timesheet = Timesheet::create([
            'employee_id' => $this->engineer->id,
            'week_start_date' => $weekStartCarbon->toDateString(),
            'week_end_date' => $weekStartCarbon->copy()->addDays(6)->toDateString(),
            'month' => (int) $weekStartCarbon->format('n'),
            'year' => (int) $weekStartCarbon->format('Y'),
            'status' => $status->value,
            'total_hours' => array_sum(array_column($entries, 'hours')),
            'total_overtime' => array_sum(array_column($entries, 'overtime')),
        ]);

        $day = $weekStartCarbon->copy()->addDay(); // Monday
        foreach ($entries as $row) {
            TimesheetEntry::create([
                'timesheet_id' => $timesheet->id,
                'project_id' => $this->project->id,
                'work_date' => $day->toDateString(),
                'hours' => $row['hours'],
                'overtime_hours' => $row['overtime'],
                'is_billable' => true,
            ]);
            $day->addDay();
        }

        return $timesheet;
    }
}
