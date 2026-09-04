<?php

namespace Tests\Feature\Project;

use App\Models\Employee;
use App\Models\Project;
use App\Models\User;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class ProjectManagerScopingTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $managerUser;
    private Employee $managerEmployee;
    private User $engineerUser;
    private Employee $engineerEmployee;

    protected function setUp(): void
    {
        parent::setUp();

        // Projects routes are gated by feature:projects, which fails closed in
        // tests — seed the flags so the endpoint is reachable (matches the
        // Task/Employee/Payroll feature tests).
        $this->seed(FeatureFlagSeeder::class);

        $this->admin = User::create([
            'name' => 'Admin',
            'email' => 'admin@cyclecraft.test',
            'password' => Hash::make('password'),
            'role' => 'admin',
        ]);

        $this->managerUser = User::create([
            'name' => 'PM',
            'email' => 'pm@cyclecraft.test',
            'password' => Hash::make('password'),
            'role' => 'manager',
        ]);
        $this->managerEmployee = Employee::factory()->create([
            'user_id' => $this->managerUser->id,
        ]);

        $this->engineerUser = User::create([
            'name' => 'Engineer',
            'email' => 'eng@cyclecraft.test',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);
        $this->engineerEmployee = Employee::factory()->create([
            'user_id' => $this->engineerUser->id,
        ]);
    }

    private function tokenFor(User $user): string
    {
        return 'Bearer '.JWTAuth::fromUser($user);
    }

    /**
     * A manager's project list is scoped to projects they lead (the
     * `project_manager` pivot, via `Project::scopeManagedBy`) — matching
     * `ProjectPolicy::view()`'s detail scoping. This used to return every
     * project under the (now-revoked) admin-equivalence grant.
     */
    public function test_manager_sees_only_projects_they_manage(): void
    {
        $managed = Project::factory()->create([
            'project_manager_id' => $this->managerEmployee->id,
        ]);
        // `project_manager_id` is a legacy mirror column only — the list
        // scope reads the `project_manager` pivot, so attach there too.
        $managed->managers()->attach($this->managerEmployee->id);
        $others = Project::factory()->count(3)->create();

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->getJson('/api/v1/projects?per_page=100');

        $response->assertStatus(200);
        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertContains($managed->id, $ids);
        foreach ($others as $other) {
            $this->assertNotContains($other->id, $ids);
        }
    }

    public function test_engineer_only_sees_projects_they_are_assigned_to(): void
    {
        $assigned = Project::factory()->create();
        Project::factory()->count(2)->create();

        $assigned->employees()->attach($this->engineerEmployee->id, [
            'role' => 'member',
            'assigned_at' => now()->toDateString(),
        ]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->engineerUser)])
            ->getJson('/api/v1/projects');

        $response->assertStatus(200);
        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertSame([$assigned->id], $ids);
    }

    public function test_admin_sees_every_project(): void
    {
        Project::factory()->count(4)->create();

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson('/api/v1/projects');

        $response->assertStatus(200);
        $this->assertCount(4, $response->json('data'));
    }

    public function test_accountant_only_sees_projects_assigned_to_them(): void
    {
        // FEAT-009 — the accountant projects list relies on the index
        // force-narrowing to projects.accountant_id = the caller.
        $accountant = User::create([
            'name' => 'Accountant',
            'email' => 'acc@cyclecraft.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);

        $mine = Project::factory()->create(['accountant_id' => $accountant->id]);
        Project::factory()->count(3)->create(); // other/unassigned — must not leak

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($accountant)])
            ->getJson('/api/v1/projects');

        $response->assertStatus(200);
        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertSame([$mine->id], $ids);
    }

    public function test_manager_view_endpoint_includes_team_metadata(): void
    {
        $project = Project::factory()->create([
            'project_manager_id' => $this->managerEmployee->id,
        ]);
        // `project_manager_id` is a legacy mirror column only — the `view()`
        // scope reads the `project_manager` pivot, so the fixture must
        // attach there too or the manager gets a 403 below.
        $project->managers()->attach($this->managerEmployee->id);
        $project->employees()->attach($this->engineerEmployee->id, [
            'role' => 'member',
            'assigned_at' => now()->toDateString(),
        ]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->getJson("/api/v1/projects/{$project->id}");

        $response->assertStatus(200);
        $response->assertJsonPath('data.project_manager.id', $this->managerEmployee->id);
        $assignedIds = collect($response->json('data.assigned_employees'))->pluck('id')->all();
        $this->assertContains($this->engineerEmployee->id, $assignedIds);
    }

    /**
     * A project the manager neither leads nor is rostered on stays out of
     * reach. This used to pass at 200 under the (now-revoked)
     * admin-equivalence grant.
     */
    public function test_manager_cannot_view_someone_elses_project(): void
    {
        $other = Project::factory()->create();

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->getJson("/api/v1/projects/{$other->id}");

        $response->assertStatus(403);
    }

    /**
     * Managers fill their own timesheets on projects they're assigned to
     * even when they aren't the PM — view() (and thus the task picker)
     * must admit roster membership.
     */
    public function test_manager_can_view_project_they_are_only_a_member_of(): void
    {
        $memberOnly = Project::factory()->create();
        $memberOnly->employees()->attach($this->managerEmployee->id, [
            'role' => 'member',
            'assigned_at' => now()->toDateString(),
        ]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->getJson("/api/v1/projects/{$memberOnly->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.id', $memberOnly->id);
    }

    public function test_engineer_cannot_view_unassigned_project(): void
    {
        $other = Project::factory()->create();

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->engineerUser)])
            ->getJson("/api/v1/projects/{$other->id}");

        $response->assertStatus(403);
    }
}
