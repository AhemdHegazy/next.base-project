<?php

namespace Tests\Feature\Reporting;

use App\Enums\TimesheetStatus;
use App\Models\Client;
use App\Models\Employee;
use App\Models\FeatureFlag;
use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\Service;
use App\Models\Timesheet;
use App\Models\TimesheetEntry;
use App\Models\User;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class TimeTrackingReportTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $engineer;

    private Project $alphaProject;
    private Project $betaProject;
    private Client $acme;
    private Client $globex;

    protected function setUp(): void
    {
        parent::setUp();

        // Feature flags must exist for `feature:reports` middleware to
        // resolve. The seeder is idempotent so it's safe to call here.
        $this->seed(FeatureFlagSeeder::class);

        $this->admin = $this->makeUser('admin');
        $this->engineer = $this->makeUser('user');

        $this->acme = Client::factory()->create(['name_en' => 'Acme Corp']);
        $this->globex = Client::factory()->create(['name_en' => 'Globex']);

        $sectorBuildings = ProjectKind::factory()->create(['name' => 'Buildings']);
        $sectorIndustrial = ProjectKind::factory()->create(['name' => 'Industrial']);

        $serviceStructural = Service::factory()->create(['name_en' => 'Structural design']);
        $serviceCivil = Service::factory()->create(['name_en' => 'Civil works']);

        $this->alphaProject = Project::factory()->create([
            'code' => '26-BLD1',
            'name' => 'Acme HQ Tower',
            'client_id' => $this->acme->id,
            'service_id' => $serviceStructural->id,
            'project_kind_id' => $sectorBuildings->id,
        ]);

        $this->betaProject = Project::factory()->create([
            'code' => '26-IND2',
            'name' => 'Globex Plant',
            'client_id' => $this->globex->id,
            'service_id' => $serviceCivil->id,
            'project_kind_id' => $sectorIndustrial->id,
        ]);

        // Two approved timesheets, one rejected (rejected hours must be
        // ignored by the report — the test asserts on absolute totals).
        $employee1 = Employee::factory()->create();
        $employee2 = Employee::factory()->create();

        $this->approvedTimesheet($employee1, '2026-04-05', [
            ['project' => $this->alphaProject, 'date' => '2026-04-06', 'hours' => 8.0, 'overtime' => 1.0],
            ['project' => $this->alphaProject, 'date' => '2026-04-07', 'hours' => 7.5, 'overtime' => 0.0],
            ['project' => $this->betaProject, 'date' => '2026-04-08', 'hours' => 4.0, 'overtime' => 0.0],
        ]);

        $this->approvedTimesheet($employee2, '2026-04-12', [
            ['project' => $this->betaProject, 'date' => '2026-04-13', 'hours' => 6.0, 'overtime' => 2.0],
        ]);

        // Rejected — should be excluded.
        $rejected = Timesheet::create([
            'employee_id' => $employee2->id,
            'week_start_date' => '2026-04-19',
            'week_end_date' => '2026-04-25',
            'month' => 4,
            'year' => 2026,
            'status' => TimesheetStatus::Rejected->value,
            'total_hours' => 8.0,
            'total_overtime' => 0.0,
        ]);
        TimesheetEntry::create([
            'timesheet_id' => $rejected->id,
            'project_id' => $this->alphaProject->id,
            'work_date' => '2026-04-20',
            'hours' => 8.0,
            'overtime_hours' => 0.0,
            'is_billable' => true,
        ]);
    }

    public function test_admin_gets_aggregated_time_tracking_report(): void
    {
        $response = $this->getReport($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
        ]);

        $response->assertStatus(200);
        $response->assertJsonStructure([
            'data' => [
                'range' => ['from', 'to'],
                'kpis' => [
                    'total_hours',
                    'overtime_hours',
                    'billable_hours',
                    'non_billable_hours',
                    'billable_pct',
                    'distinct_projects',
                    'distinct_employees',
                ],
                'active_projects',
                'active_employees',
                'by_client',
                'by_project',
                'by_sector',
                'by_service',
                'overtime_trend',
            ],
        ]);

        $kpis = $response->json('data.kpis');
        // Logged hours include stored regular + overtime columns (28.5 total).
        $this->assertEquals(28.5, $kpis['total_hours']);
        // Monthly classifier: all hours sit under April commitment → 0 OT.
        $this->assertEquals(0.0, $kpis['overtime_hours']);
        $this->assertEquals(2, $kpis['distinct_projects']);
        $this->assertEquals(2, $kpis['distinct_employees']);

        $this->assertEqualsCanonicalizing(
            [
                '26-BLD1 — Acme HQ Tower',
                '26-IND2 — Globex Plant',
            ],
            array_column($response->json('data.active_projects'), 'label'),
        );
        $this->assertCount(2, $response->json('data.active_employees'));
        $this->assertNotEmpty($response->json('data.active_employees.0.label'));

        // Acme should be the bigger client (15.5h on alpha vs 10h on beta).
        $byClient = collect($response->json('data.by_client'));
        $acmeRow = $byClient->firstWhere('client_name', 'Acme Corp');
        $globexRow = $byClient->firstWhere('client_name', 'Globex');
        $this->assertEquals(16.5, $acmeRow['hours']);
        $this->assertEquals(12.0, $globexRow['hours']);
    }

    public function test_engineer_role_is_forbidden(): void
    {
        $response = $this->getReport($this->engineer, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
        ]);

        $response->assertStatus(403);
        $response->assertJson(['success' => false, 'error' => ['code' => 'UNAUTHORIZED']]);
    }

    public function test_validation_fails_without_date_range(): void
    {
        $response = $this->getReport($this->admin, []);
        $response->assertStatus(422);
    }

    public function test_returns_503_when_reports_flag_is_off(): void
    {
        FeatureFlag::where('key', 'reports')->update(['is_enabled' => false]);
        // Bust the FeatureFlagService cache so the middleware picks up
        // the change inside this test run.
        cache()->flush();

        $response = $this->getReport($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
        ]);

        $response->assertStatus(503);
        $response->assertJson(['error' => ['code' => 'FEATURE_DISABLED']]);
    }

    public function test_filter_by_client_narrows_results(): void
    {
        $response = $this->getReport($this->admin, [
            'from' => '2026-04-01',
            'to' => '2026-04-30',
            'client_ids' => [$this->acme->id],
        ]);

        $response->assertStatus(200);
        $kpis = $response->json('data.kpis');
        // Only alpha project — 8 + 1 + 7.5 = 16.5 logged hours; monthly OT = 0.
        $this->assertEquals(16.5, $kpis['total_hours']);
        $this->assertEquals(0.0, $kpis['overtime_hours']);
        $this->assertEquals(1, $kpis['distinct_projects']);
    }

    /**
     * A manager's report is scoped to `ManagerScopeService` reach (own row +
     * members of projects they lead) — `ReportingController::timeTracking()`
     * intersects any requested `employee_ids` with that set. The setUp()
     * employees (25.5h on alpha/beta) have no project link to this manager
     * and must not be counted.
     */
    public function test_manager_report_is_scoped_to_led_projects(): void
    {
        $managerUser     = $this->makeUser('manager');
        $managerEmployee = Employee::factory()->create(['user_id' => $managerUser->id]);

        // A project the manager leads, with one team member who logs hours.
        // `project_manager_id` is a legacy mirror column only — the scope
        // reads the `project_manager` pivot, so attach there too.
        $managedProject = Project::factory()->create([
            'client_id'          => $this->acme->id,
            'project_manager_id' => $managerEmployee->id,
        ]);
        $managedProject->managers()->attach($managerEmployee->id);
        $teamMember = Employee::factory()->create();
        $managedProject->employees()->attach($teamMember->id, [
            'role'        => 'member',
            'assigned_at' => now()->toDateString(),
        ]);

        $this->approvedTimesheet($teamMember, '2026-04-05', [
            ['project' => $managedProject, 'date' => '2026-04-06', 'hours' => 5.0, 'overtime' => 0.0],
        ]);

        // The setUp() employees (25.5h on alpha/beta) are outside this
        // manager's reach and must not be counted — only the 5.0h logged
        // above by the in-reach team member.
        $response = $this->getReport($managerUser, [
            'from' => '2026-04-01',
            'to'   => '2026-04-30',
        ]);

        $response->assertStatus(200);
        $this->assertEquals(5.0, $response->json('data.kpis.total_hours'));
        $this->assertEquals(1, $response->json('data.kpis.distinct_employees'));
    }

    /**
     * Roster reach is not enough: hours the team member logged on a
     * project this manager does not lead must not appear in the KPIs
     * or the project breakdown.
     */
    public function test_manager_report_counts_hours_on_led_projects_only(): void
    {
        $managerUser     = $this->makeUser('manager');
        $managerEmployee = Employee::factory()->create(['user_id' => $managerUser->id]);
        $managedProject  = Project::factory()->create([
            'client_id'          => $this->acme->id,
            'project_manager_id' => $managerEmployee->id,
        ]);
        $managedProject->managers()->attach($managerEmployee->id);

        $teamMember = Employee::factory()->create();
        $managedProject->employees()->attach($teamMember->id, [
            'role'        => 'member',
            'assigned_at' => now()->toDateString(),
        ]);

        $this->approvedTimesheet($teamMember, '2026-04-05', [
            ['project' => $managedProject, 'date' => '2026-04-06', 'hours' => 5.0, 'overtime' => 0.0],
            ['project' => $this->alphaProject, 'date' => '2026-04-07', 'hours' => 9.0, 'overtime' => 0.0],
        ]);

        $response = $this->getReport($managerUser, [
            'from' => '2026-04-01',
            'to'   => '2026-04-30',
        ]);

        $response->assertStatus(200);
        $this->assertEquals(5.0, $response->json('data.kpis.total_hours'));
        $this->assertEquals(1, $response->json('data.kpis.distinct_projects'));
        $projectIds = array_column($response->json('data.active_projects'), 'id');
        $this->assertContains($managedProject->id, $projectIds);
        $this->assertNotContains($this->alphaProject->id, $projectIds);
    }

    public function test_manager_cannot_filter_report_by_a_project_they_do_not_lead(): void
    {
        $managerUser     = $this->makeUser('manager');
        $managerEmployee = Employee::factory()->create(['user_id' => $managerUser->id]);
        $managedProject  = Project::factory()->create([
            'project_manager_id' => $managerEmployee->id,
        ]);
        $managedProject->managers()->attach($managerEmployee->id);
        $teamMember = Employee::factory()->create();
        $managedProject->employees()->attach($teamMember->id, [
            'role'        => 'member',
            'assigned_at' => now()->toDateString(),
        ]);

        $this->approvedTimesheet($teamMember, '2026-04-05', [
            ['project' => $managedProject, 'date' => '2026-04-06', 'hours' => 5.0, 'overtime' => 0.0],
            ['project' => $this->alphaProject, 'date' => '2026-04-07', 'hours' => 9.0, 'overtime' => 0.0],
        ]);

        $response = $this->getReport($managerUser, [
            'from'        => '2026-04-01',
            'to'          => '2026-04-30',
            'project_ids' => [$this->alphaProject->id],
        ]);

        $response->assertStatus(200);
        $this->assertEquals(0, $response->json('data.kpis.total_hours'));
    }

    /**
     * An explicit `employee_ids` filter is intersected with the manager's
     * reach, not honoured verbatim — requesting an out-of-scope employee
     * resolves to an empty (never "all employees") result.
     */
    public function test_manager_cannot_read_out_of_scope_employee_via_filter(): void
    {
        $managerUser     = $this->makeUser('manager');
        $managerEmployee = Employee::factory()->create(['user_id' => $managerUser->id]);
        // Manager leads a project but has no team activity of their own.
        $managedProject = Project::factory()->create(['project_manager_id' => $managerEmployee->id]);
        $managedProject->managers()->attach($managerEmployee->id);

        // An out-of-scope employee with approved hours.
        $outsider = Employee::factory()->create();
        $this->approvedTimesheet($outsider, '2026-04-05', [
            ['project' => $this->alphaProject, 'date' => '2026-04-06', 'hours' => 9.0, 'overtime' => 0.0],
        ]);

        // Explicitly requesting the outsider resolves to nothing — the
        // manager can never read outside their reach via the filter.
        $response = $this->getReport($managerUser, [
            'from'         => '2026-04-01',
            'to'           => '2026-04-30',
            'employee_ids' => [$outsider->id],
        ]);

        $response->assertStatus(200);
        $this->assertEquals(0, $response->json('data.kpis.total_hours'));
    }

    // -----------------------------------------------------------------
    // Helpers
    // -----------------------------------------------------------------

    private function makeUser(string $role): User
    {
        $user = User::create([
            'name' => ucfirst($role).' User',
            'email' => $role.'-'.uniqid().'@example.com',
            'password' => Hash::make('password'),
            'role' => $role,
        ]);
        if ($role === 'manager') {
            $this->grantAccess($user, \App\Enums\AccessPermission::TimeTrackingReportingView);
        }

        return $user;
    }

    private function approvedTimesheet(Employee $employee, string $weekStart, array $entries): Timesheet
    {
        $weekStartCarbon = \Carbon\Carbon::parse($weekStart);

        $timesheet = Timesheet::create([
            'employee_id' => $employee->id,
            'week_start_date' => $weekStartCarbon->toDateString(),
            'week_end_date' => $weekStartCarbon->copy()->addDays(6)->toDateString(),
            'month' => (int) $weekStartCarbon->format('n'),
            'year' => (int) $weekStartCarbon->format('Y'),
            'status' => TimesheetStatus::Approved->value,
            'total_hours' => array_sum(array_column($entries, 'hours')),
            'total_overtime' => array_sum(array_column($entries, 'overtime')),
            'submitted_at' => now(),
            'approved_at' => now(),
        ]);

        foreach ($entries as $row) {
            TimesheetEntry::create([
                'timesheet_id' => $timesheet->id,
                'project_id' => $row['project']->id,
                'work_date' => $row['date'],
                'hours' => $row['hours'],
                'overtime_hours' => $row['overtime'],
                'is_billable' => true,
            ]);
        }

        return $timesheet;
    }

    private function getReport(User $user, array $params)
    {
        $token = JWTAuth::fromUser($user);

        return $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson('/api/v1/reports/time-tracking?'.http_build_query($params));
    }
}
