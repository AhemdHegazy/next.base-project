<?php

namespace Tests\Feature\Access;

use App\Enums\AccessPermission;
use App\Enums\TimesheetStatus;
use App\Models\Client;
use App\Models\Employee;
use App\Models\PayrollPeriod;
use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\Service;
use App\Models\Timesheet;
use App\Models\TimesheetEntry;
use App\Models\User;
use App\Models\WorkRule;
use Carbon\Carbon;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class AccessSettingsTest extends TestCase
{
    use RefreshDatabase;

    private User $primary;
    private User $otherAdmin;
    private User $accountant;
    private User $manager;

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

        $this->primary = $this->makeUser('admin', 'primary@regd.test');
        $this->otherAdmin = $this->makeUser('admin', 'other-admin@regd.test');
        $this->accountant = $this->makeUser('accountant', 'acc@regd.test');
        $this->manager = $this->makeUser('manager', 'pm@regd.test');

        $this->assertTrue($this->primary->fresh()->is_primary);
        $this->assertFalse($this->otherAdmin->fresh()->is_primary);
    }

    public function test_primary_can_read_catalog(): void
    {
        $this->asJwt($this->primary)
            ->getJson('/api/v1/admin/access')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonStructure(['data' => ['permissions', 'users']]);
    }

    public function test_catalog_includes_projects_view_actual_cost_for_accountants(): void
    {
        $permissions = $this->asJwt($this->primary)
            ->getJson('/api/v1/admin/access')
            ->assertOk()
            ->json('data.permissions');

        $row = collect($permissions)->firstWhere('key', AccessPermission::ProjectsViewActualCost->value);
        $this->assertNotNull($row);
        $this->assertSame('projects', $row['group']);
        $this->assertSame(['accountant'], $row['eligible_roles']);
    }

    public function test_granting_actual_cost_to_a_manager_is_rejected(): void
    {
        $this->asJwt($this->primary)
            ->putJson('/api/v1/admin/access/projects.view_actual_cost', [
                'user_ids' => [$this->manager->id],
            ])
            ->assertStatus(422);
    }

    public function test_non_primary_cannot_read_catalog(): void
    {
        $this->asJwt($this->otherAdmin)
            ->getJson('/api/v1/admin/access')
            ->assertForbidden();
    }

    public function test_ineligible_role_is_rejected(): void
    {
        $this->asJwt($this->primary)
            ->putJson('/api/v1/admin/access/payroll.view', [
                'user_ids' => [$this->manager->id],
            ])
            ->assertStatus(422);
    }

    public function test_accountant_is_denied_payroll_without_grant(): void
    {
        $this->asJwt($this->accountant)
            ->getJson('/api/v1/admin/payroll/periods')
            ->assertForbidden();
    }

    public function test_granting_payroll_view_opens_the_module_for_an_accountant(): void
    {
        $this->grantAccess($this->accountant, AccessPermission::PayrollView);

        $this->asJwt($this->accountant)
            ->getJson('/api/v1/admin/payroll/periods')
            ->assertOk();
    }

    public function test_salary_fields_are_omitted_without_compensation_access(): void
    {
        $employee = Employee::factory()->create([
            'basic_salary' => 1_250_000,
            'hourly_rate_piasters' => 5_000,
        ]);

        $this->grantAccess($this->otherAdmin, AccessPermission::EmployeesView);

        $without = $this->asJwt($this->otherAdmin)
            ->getJson("/api/v1/employees/{$employee->id}")
            ->assertOk()
            ->json('data');

        $this->assertArrayNotHasKey('basic_salary_egp', $without);
        $this->assertArrayNotHasKey('hourly_rate_piasters', $without);

        $this->grantAccess($this->otherAdmin, AccessPermission::EmployeesViewSalary);

        $with = $this->asJwt($this->otherAdmin)
            ->getJson("/api/v1/employees/{$employee->id}")
            ->assertOk()
            ->json('data');

        $this->assertArrayHasKey('basic_salary_egp', $with);
        $this->assertArrayHasKey('hourly_rate_piasters', $with);
    }

    public function test_manager_cannot_review_timesheets_without_grant(): void
    {
        $this->asJwt($this->manager)
            ->getJson('/api/v1/timesheets')
            ->assertForbidden();

        $this->grantAccess($this->manager, AccessPermission::TimesheetsView);

        $this->asJwt($this->manager)
            ->getJson('/api/v1/timesheets')
            ->assertOk();
    }

    public function test_adding_an_employee_slip_to_an_existing_unpaid_period(): void
    {
        $empA = Employee::factory()->create(['hourly_rate_piasters' => 5_000]);
        $empB = Employee::factory()->create(['hourly_rate_piasters' => 6_000]);
        $project = $this->makeProject();
        $this->logHours($empA, $project, '2026-04-06', 8);
        $this->logHours($empB, $project, '2026-04-07', 8);

        $this->asJwt($this->primary)
            ->postJson('/api/v1/admin/payroll/periods', [
                'period_start' => '2026-04-01',
                'period_end' => '2026-04-30',
                'employee_ids' => [$empA->id],
            ])
            ->assertCreated();

        $this->assertSame(1, PayrollPeriod::query()->count());
        $this->assertSame(1, PayrollPeriod::query()->first()->slips()->count());

        $this->asJwt($this->primary)
            ->postJson('/api/v1/admin/payroll/periods', [
                'period_start' => '2026-04-01',
                'period_end' => '2026-04-30',
                'employee_ids' => [$empB->id],
            ])
            ->assertCreated();

        $this->assertSame(1, PayrollPeriod::query()->count());
        $this->assertSame(2, PayrollPeriod::query()->first()->slips()->count());
    }

    public function test_accountant_generate_is_scoped_to_assigned_projects(): void
    {
        $empA = Employee::factory()->create(['hourly_rate_piasters' => 5_000]);
        $empB = Employee::factory()->create(['hourly_rate_piasters' => 6_000]);
        $projectA = $this->makeProject();
        $projectB = $this->makeProject();
        $projectA->accountants()->sync([$this->accountant->id]);
        $projectA->employees()->syncWithoutDetaching([
            $empA->id => ['role' => 'member', 'assigned_at' => now()->toDateString()],
        ]);
        $projectB->employees()->syncWithoutDetaching([
            $empB->id => ['role' => 'member', 'assigned_at' => now()->toDateString()],
        ]);

        $this->logHours($empA, $projectA, '2026-04-06', 8);
        $this->logHours($empB, $projectB, '2026-04-07', 8);

        $this->grantAccess(
            $this->accountant,
            AccessPermission::PayrollView,
            AccessPermission::PayrollCreate,
        );

        $this->asJwt($this->accountant)
            ->postJson('/api/v1/admin/payroll/periods', [
                'period_start' => '2026-04-01',
                'period_end' => '2026-04-30',
            ])
            ->assertCreated();

        $period = PayrollPeriod::query()->first();
        $this->assertNotNull($period);
        $this->assertSame(1, $period->slips()->count());
        $this->assertTrue($period->slips()->where('employee_id', $empA->id)->exists());
        $this->assertFalse($period->slips()->where('employee_id', $empB->id)->exists());
    }

    public function test_non_primary_cannot_put_access_grants(): void
    {
        $this->asJwt($this->otherAdmin)
            ->putJson('/api/v1/admin/access/payroll.view', [
                'user_ids' => [$this->accountant->id],
            ])
            ->assertForbidden();
    }

    public function test_primary_admin_cannot_be_revoked(): void
    {
        $this->asJwt($this->primary)
            ->putJson('/api/v1/admin/access/payroll.view', [
                'user_ids' => [$this->accountant->id],
            ])
            ->assertOk();

        $this->asJwt($this->primary)
            ->getJson('/api/v1/admin/payroll/periods')
            ->assertOk();

        $userIds = $this->asJwt($this->primary)
            ->getJson('/api/v1/admin/access')
            ->json('data.permissions');

        $payrollView = collect($userIds)->firstWhere('key', AccessPermission::PayrollView->value);
        $this->assertContains($this->primary->id, $payrollView['user_ids']);
        $this->assertContains($this->accountant->id, $payrollView['user_ids']);
    }

    public function test_auth_me_exposes_primary_permissions(): void
    {
        $this->asJwt($this->primary)
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.user.is_primary', true);

        $permissions = $this->asJwt($this->primary)
            ->getJson('/api/v1/auth/me')
            ->json('data.user.permissions');
        $this->assertContains(AccessPermission::PayrollView->value, $permissions);
    }

    public function test_auth_me_exposes_empty_permissions_without_grants(): void
    {
        $this->asJwt($this->accountant)
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.user.is_primary', false)
            ->assertJsonPath('data.user.permissions', []);
    }

    private function makeUser(string $role, string $email): User
    {
        return User::create([
            'name' => ucfirst($role),
            'email' => $email,
            'password' => Hash::make('password'),
            'role' => $role,
        ]);
    }

    private function asJwt(User $user)
    {
        return $this->withToken(JWTAuth::fromUser($user));
    }

    private function makeProject(): Project
    {
        return Project::factory()->create([
            'client_id' => Client::factory()->create()->id,
            'service_id' => Service::factory()->create()->id,
            'project_kind_id' => ProjectKind::factory()->create()->id,
        ]);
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
}
