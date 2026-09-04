<?php

namespace Tests\Feature\ManagerScope;

use App\Models\Employee;
use App\Models\User;
use App\Services\ManagerScopeService;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

/**
 * The manager reach contract every module scopes through: engineers on
 * projects the manager leads, plus the manager themselves. HR direct
 * reports are deliberately NOT included.
 */
class ManagerScopeServiceTest extends TestCase
{
    use RefreshDatabase;

    private ManagerScopeService $service;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(FeatureFlagSeeder::class);
        $this->service = app(ManagerScopeService::class);
    }

    public function test_reach_includes_engineers_on_managed_projects_and_self(): void
    {
        $managerUser = User::create([
            'name' => 'PM', 'email' => 'pm@cyclecraft.test',
            'password' => Hash::make('password'), 'role' => 'manager',
        ]);
        $manager = Employee::factory()->create(['user_id' => $managerUser->id]);

        $onProject = Employee::factory()->create();
        $project = \App\Models\Project::factory()->create();
        $project->managers()->attach($manager->id);
        $project->employees()->attach($onProject->id, [
            'role' => 'member', 'assigned_at' => now()->toDateString(),
        ]);

        $reach = $this->service->scopedEmployeeIds($managerUser);

        $this->assertContains($manager->id, $reach);
        $this->assertContains($onProject->id, $reach);
    }

    public function test_reach_excludes_hr_direct_reports_not_on_a_managed_project(): void
    {
        $managerUser = User::create([
            'name' => 'PM', 'email' => 'pm2@cyclecraft.test',
            'password' => Hash::make('password'), 'role' => 'manager',
        ]);
        $manager = Employee::factory()->create(['user_id' => $managerUser->id]);

        // Reports to the manager on the org chart, but on none of their projects.
        $directReport = Employee::factory()->create(['manager_id' => $manager->id]);

        $reach = $this->service->scopedEmployeeIds($managerUser);

        $this->assertNotContains($directReport->id, $reach);
        $this->assertContains($manager->id, $reach);
    }

    public function test_reach_excludes_engineers_on_projects_the_manager_only_belongs_to(): void
    {
        $managerUser = User::create([
            'name' => 'PM', 'email' => 'pm3@cyclecraft.test',
            'password' => Hash::make('password'), 'role' => 'manager',
        ]);
        $manager = Employee::factory()->create(['user_id' => $managerUser->id]);

        // Manager is a *member* of this project, not one of its managers.
        $other = Employee::factory()->create();
        $project = \App\Models\Project::factory()->create();
        $pivot = ['role' => 'member', 'assigned_at' => now()->toDateString()];
        $project->employees()->attach($manager->id, $pivot);
        $project->employees()->attach($other->id, $pivot);

        $reach = $this->service->scopedEmployeeIds($managerUser);

        $this->assertNotContains($other->id, $reach);
    }

    public function test_user_without_an_employee_row_has_empty_reach(): void
    {
        $accountant = User::create([
            'name' => 'Acc', 'email' => 'acc@cyclecraft.test',
            'password' => Hash::make('password'), 'role' => 'accountant',
        ]);

        $this->assertSame([], $this->service->scopedEmployeeIds($accountant));
    }

    /**
     * `scopedEmployeeIds()` used to run two uncached queries on every call.
     * Now on the per-row `can()` hot path (e.g. LeaveRequestResource), a
     * repeat call for the same user within the same request must be free —
     * that's the whole point of the per-user memo.
     */
    public function test_scoped_employee_ids_is_memoized_per_user_within_a_request(): void
    {
        $managerUser = User::create([
            'name' => 'PM', 'email' => 'pm-memo@cyclecraft.test',
            'password' => Hash::make('password'), 'role' => 'manager',
        ]);
        $manager = Employee::factory()->create(['user_id' => $managerUser->id]);
        $onProject = Employee::factory()->create();
        $project = \App\Models\Project::factory()->create();
        $project->managers()->attach($manager->id);
        $project->employees()->attach($onProject->id, [
            'role' => 'member', 'assigned_at' => now()->toDateString(),
        ]);

        DB::enableQueryLog();

        $first = $this->service->scopedEmployeeIds($managerUser);
        $queriesAfterFirstCall = count(DB::getQueryLog());
        $this->assertGreaterThan(0, $queriesAfterFirstCall, 'The first call should hit the database.');

        $second = $this->service->scopedEmployeeIds($managerUser);
        $queriesAfterSecondCall = count(DB::getQueryLog());

        DB::disableQueryLog();

        $this->assertSame(
            $queriesAfterFirstCall,
            $queriesAfterSecondCall,
            'A repeat call for the same user must not re-run the reach queries.',
        );
        $this->assertSame($first, $second);
    }

    /**
     * The per-user memo only helps if every consumer that injects
     * ManagerScopeService (policies resolved fresh per `can()` call,
     * services, controllers) shares the SAME instance within a request —
     * otherwise each injection starts with an empty memo. That requires
     * the container binding to be a singleton (see AppServiceProvider).
     */
    public function test_manager_scope_service_is_bound_as_a_singleton(): void
    {
        $this->assertSame(app(ManagerScopeService::class), app(ManagerScopeService::class));
    }
}
