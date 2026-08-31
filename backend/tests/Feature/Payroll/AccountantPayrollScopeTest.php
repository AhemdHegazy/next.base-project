<?php

namespace Tests\Feature\Payroll;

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
use App\Services\PayrollService;
use Carbon\Carbon;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * FEAT-010 — accountants get read-only payroll, force-scoped to the projects
 * assigned to them (projects.accountant_id). Mutations and exports stay
 * admin-only. A zero-project accountant sees nothing, never everything.
 */
class AccountantPayrollScopeTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $accountant;
    private User $emptyAccountant; // assigned no projects
    private Employee $empA;        // works on the accountant's project
    private Employee $empB;        // works on an unrelated project
    private Project $projectA;
    private Project $projectB;
    private Client $clientA;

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

        $this->admin = $this->user('admin');
        $this->accountant = $this->user('accountant');
        $this->emptyAccountant = $this->user('accountant');
        $this->grantAccess($this->accountant, \App\Enums\AccessPermission::PayrollView);
        $this->grantAccess($this->emptyAccountant, \App\Enums\AccessPermission::PayrollView);

        $this->empA = Employee::factory()->create(['hourly_rate_piasters' => 5_000]);
        $this->empB = Employee::factory()->create(['hourly_rate_piasters' => 10_000]);

        $service = Service::factory()->create();
        $kind = ProjectKind::factory()->create();
        $this->clientA = Client::factory()->create(['name_en' => 'Client Alpha']);
        $clientB = Client::factory()->create(['name_en' => 'Client Beta']);

        $this->projectA = Project::factory()->create([
            'client_id' => $this->clientA->id, 'service_id' => $service->id,
            'project_kind_id' => $kind->id, 'accountant_id' => $this->accountant->id,
        ]);
        $this->projectB = Project::factory()->create([
            'client_id' => $clientB->id, 'service_id' => $service->id,
            'project_kind_id' => $kind->id,
        ]);
    }

    private function user(string $role): User
    {
        return User::create([
            'name' => ucfirst($role).'-'.fake()->unique()->userName(),
            'email' => fake()->unique()->safeEmail(),
            'password' => Hash::make('password'),
            'role' => $role,
        ]);
    }

    private function token(User $user): string
    {
        return 'Bearer '.JWTAuth::fromUser($user);
    }

    private function logHours(Employee $employee, Project $project, string $date, float $hours): void
    {
        $day = Carbon::parse($date);
        $weekStart = $day->copy()->startOfWeek();

        $timesheet = Timesheet::create([
            'employee_id' => $employee->id,
            'week_start_date' => $weekStart->toDateString(),
            'week_end_date' => $weekStart->copy()->addDays(6)->toDateString(),
            'month' => (int) $day->format('n'),
            'year' => (int) $day->format('Y'),
            'status' => TimesheetStatus::Approved->value,
            'total_hours' => $hours,
            'total_overtime' => 0,
        ]);
        TimesheetEntry::create([
            'timesheet_id' => $timesheet->id,
            'project_id' => $project->id,
            'work_date' => $day->toDateString(),
            'hours' => $hours,
            'overtime_hours' => 0,
            'is_billable' => true,
        ]);
    }

    /** Generate a period covering both employees' hours. */
    private function generatePeriod()
    {
        $this->logHours($this->empA, $this->projectA, '2026-04-06', 10); // 10 * 5000 = 50,000
        $this->logHours($this->empB, $this->projectB, '2026-04-07', 8);  // 8 * 10000 = 80,000

        return app(PayrollService::class)->generatePeriod(
            Carbon::parse('2026-04-01'),
            Carbon::parse('2026-04-30'),
            $this->admin,
        );
    }

    public function test_accountant_can_list_periods(): void
    {
        $this->generatePeriod();

        $this->withHeaders(['Authorization' => $this->token($this->accountant)])
            ->getJson('/api/v1/admin/payroll/periods')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data');
    }

    public function test_accountant_period_show_total_is_scoped_to_their_lines(): void
    {
        $period = $this->generatePeriod();

        $this->withHeaders(['Authorization' => $this->token($this->accountant)])
            ->getJson("/api/v1/admin/payroll/periods/{$period->id}")
            ->assertStatus(200)
            // Only empA's project-A pay (50,000), not the company-wide 130,000.
            ->assertJsonPath('data.slips_sum_total_pay_piasters', 50_000)
            ->assertJsonPath('data.slips_count', 1);
    }

    public function test_accountant_slips_only_include_their_projects(): void
    {
        $period = $this->generatePeriod();

        $response = $this->withHeaders(['Authorization' => $this->token($this->accountant)])
            ->getJson("/api/v1/admin/payroll/periods/{$period->id}/slips")
            ->assertStatus(200)
            ->assertJsonCount(1, 'data');

        $this->assertSame($this->empA->id, $response->json('data.0.employee_id'));
    }

    public function test_accountant_breakdowns_only_include_their_projects(): void
    {
        $period = $this->generatePeriod();
        $headers = ['Authorization' => $this->token($this->accountant)];

        $projects = $this->withHeaders($headers)
            ->getJson("/api/v1/admin/payroll/periods/{$period->id}/breakdown")
            ->assertStatus(200)
            ->json('data');
        $this->assertCount(1, $projects);
        $this->assertSame($this->projectA->id, $projects[0]['project_id']);

        $clients = $this->withHeaders($headers)
            ->getJson("/api/v1/admin/payroll/periods/{$period->id}/breakdown/clients")
            ->assertStatus(200)
            ->json('data');
        $this->assertCount(1, $clients);
        $this->assertSame('Client Alpha', $clients[0]['client_name']);
    }

    public function test_accountant_403_on_out_of_scope_slip(): void
    {
        $period = $this->generatePeriod();
        $strangerSlip = $period->slips()->where('employee_id', $this->empB->id)->firstOrFail();
        $ownSlip = $period->slips()->where('employee_id', $this->empA->id)->firstOrFail();

        $headers = ['Authorization' => $this->token($this->accountant)];

        $this->withHeaders($headers)
            ->getJson("/api/v1/admin/payroll/periods/{$period->id}/slips/{$ownSlip->id}")
            ->assertStatus(200);

        $this->withHeaders($headers)
            ->getJson("/api/v1/admin/payroll/periods/{$period->id}/slips/{$strangerSlip->id}")
            ->assertStatus(403);
    }

    public function test_zero_project_accountant_sees_empty_payroll(): void
    {
        $period = $this->generatePeriod();
        $headers = ['Authorization' => $this->token($this->emptyAccountant)];

        $this->withHeaders($headers)
            ->getJson("/api/v1/admin/payroll/periods/{$period->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.slips_sum_total_pay_piasters', 0)
            ->assertJsonPath('data.slips_count', 0);

        $this->withHeaders($headers)
            ->getJson("/api/v1/admin/payroll/periods/{$period->id}/slips")
            ->assertStatus(200)
            ->assertJsonCount(0, 'data');

        $this->withHeaders($headers)
            ->getJson("/api/v1/admin/payroll/periods/{$period->id}/breakdown")
            ->assertStatus(200)
            ->assertJsonCount(0, 'data');
    }

    public function test_accountant_denied_on_mutations_and_exports(): void
    {
        $period = $this->generatePeriod();
        $headers = ['Authorization' => $this->token($this->accountant)];

        // Generate a new period.
        $this->withHeaders($headers)
            ->postJson('/api/v1/admin/payroll/periods', [
                'period_start' => '2026-05-01', 'period_end' => '2026-05-31',
            ])->assertStatus(403);

        // Mark the period paid.
        $this->withHeaders($headers)
            ->postJson("/api/v1/admin/payroll/periods/{$period->id}/mark-paid")
            ->assertStatus(403);

        // Bulk export.
        $this->withHeaders($headers)
            ->get("/api/v1/admin/payroll/periods/{$period->id}/export/bulk")
            ->assertStatus(403);
    }

    public function test_admin_still_sees_company_wide_totals(): void
    {
        $period = $this->generatePeriod();

        $this->withHeaders(['Authorization' => $this->token($this->admin)])
            ->getJson("/api/v1/admin/payroll/periods/{$period->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.slips_sum_total_pay_piasters', 130_000)
            ->assertJsonPath('data.slips_count', 2);
    }
}
