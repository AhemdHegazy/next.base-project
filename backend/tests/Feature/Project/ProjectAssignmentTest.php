<?php

namespace Tests\Feature\Project;

use App\Models\Employee;
use App\Models\Project;
use App\Models\User;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class ProjectAssignmentTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $managerUser;
    private Employee $managerEmployee;
    private User $otherManagerUser;
    private Employee $otherManagerEmployee;
    private User $engineerUser;
    private Employee $engineerEmployee;

    protected function setUp(): void
    {
        parent::setUp();

        // The `feature:projects` middleware is fail-closed, so without the
        // flag rows every request in this class 503s. Matches every other
        // class in tests/Feature/Project.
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

        $this->otherManagerUser = User::create([
            'name' => 'Other PM',
            'email' => 'pm2@cyclecraft.test',
            'password' => Hash::make('password'),
            'role' => 'manager',
        ]);
        $this->otherManagerEmployee = Employee::factory()->create([
            'user_id' => $this->otherManagerUser->id,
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

    public function test_admin_can_sync_engineers_to_a_project(): void
    {
        $project = Project::factory()->create([
            'project_manager_id' => $this->managerEmployee->id,
        ]);

        $extra = Employee::factory()->count(2)->create();
        $ids = [$this->engineerEmployee->id, $extra[0]->id, $extra[1]->id];

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}/members", [
                'employee_ids' => $ids,
            ]);

        $response->assertStatus(200);
        $this->assertDatabaseCount('project_employee', 3);
        foreach ($ids as $id) {
            $this->assertDatabaseHas('project_employee', [
                'project_id' => $project->id,
                'employee_id' => $id,
            ]);
        }
    }

    public function test_resyncing_with_smaller_set_drops_old_members(): void
    {
        $project = Project::factory()->create();
        $extra = Employee::factory()->count(3)->create();

        // First sync — 3 members
        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}/members", [
                'employee_ids' => [$extra[0]->id, $extra[1]->id, $extra[2]->id],
            ])->assertStatus(200);

        // Second sync — only 1 of the original 3
        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}/members", [
                'employee_ids' => [$extra[1]->id],
            ])->assertStatus(200);

        $this->assertDatabaseCount('project_employee', 1);
        $this->assertDatabaseHas('project_employee', [
            'project_id' => $project->id,
            'employee_id' => $extra[1]->id,
        ]);
    }

    public function test_empty_array_removes_all_members(): void
    {
        $project = Project::factory()->create();
        $extra = Employee::factory()->count(2)->create();

        $project->employees()->attach([
            $extra[0]->id => ['role' => 'member', 'assigned_at' => now()->toDateString()],
            $extra[1]->id => ['role' => 'member', 'assigned_at' => now()->toDateString()],
        ]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}/members", [
                'employee_ids' => [],
            ])->assertStatus(200);

        $this->assertDatabaseCount('project_employee', 0);
    }

    public function test_pm_employee_in_roster_gets_lead_role(): void
    {
        $project = Project::factory()->create([
            'project_manager_id' => $this->managerEmployee->id,
        ]);

        $extra = Employee::factory()->create();

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}/members", [
                'employee_ids' => [$this->managerEmployee->id, $extra->id],
            ])->assertStatus(200);

        $leadRow = DB::table('project_employee')
            ->where('project_id', $project->id)
            ->where('employee_id', $this->managerEmployee->id)
            ->first();
        $memberRow = DB::table('project_employee')
            ->where('project_id', $project->id)
            ->where('employee_id', $extra->id)
            ->first();

        $this->assertSame('lead', $leadRow->role);
        $this->assertSame('member', $memberRow->role);
    }

    public function test_managing_manager_can_sync_their_projects_team(): void
    {
        $project = Project::factory()->create([
            'project_manager_id' => $this->managerEmployee->id,
        ]);
        // `project_manager_id` is a legacy mirror column — `update()` (which
        // this endpoint authorizes against) scopes off the `project_manager`
        // pivot, so the fixture must attach there too.
        $project->managers()->attach($this->managerEmployee->id);
        $extra = Employee::factory()->create();

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->putJson("/api/v1/projects/{$project->id}/members", [
                'employee_ids' => [$extra->id],
            ]);

        $response->assertStatus(200);
        $this->assertDatabaseHas('project_employee', [
            'project_id' => $project->id,
            'employee_id' => $extra->id,
        ]);
    }

    /**
     * Manager admin-equivalence has been revoked for `ProjectPolicy::update()`:
     * the `isManager()` branch — previously dormant because `isAdmin()` (true
     * for managers too) short-circuited above it — now actually gates access.
     * A manager who does not manage this project (no row in the
     * `project_manager` pivot) gets a 403, same as an unrelated engineer.
     * This test used to pin the opposite (200) as deliberate; that grant is
     * gone, and per-project manager scoping is the intended end state.
     */
    public function test_manager_cannot_sync_a_project_they_do_not_manage(): void
    {
        $project = Project::factory()->create([
            'project_manager_id' => $this->otherManagerEmployee->id,
        ]);
        $extra = Employee::factory()->create();

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->putJson("/api/v1/projects/{$project->id}/members", [
                'employee_ids' => [$extra->id],
            ]);

        $response->assertStatus(403);
        $this->assertDatabaseMissing('project_employee', [
            'project_id' => $project->id,
            'employee_id' => $extra->id,
        ]);
    }

    public function test_engineer_cannot_sync_anything(): void
    {
        $project = Project::factory()->create();
        $extra = Employee::factory()->create();

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->engineerUser)])
            ->putJson("/api/v1/projects/{$project->id}/members", [
                'employee_ids' => [$extra->id],
            ]);

        $response->assertStatus(403);
    }

    public function test_unknown_employee_id_is_rejected(): void
    {
        $project = Project::factory()->create();

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}/members", [
                'employee_ids' => ['00000000-0000-0000-0000-000000000000'],
            ]);

        $response->assertStatus(422);
        $this->assertDatabaseCount('project_employee', 0);
    }

    public function test_members_endpoint_returns_assigned_engineers(): void
    {
        $project = Project::factory()->create();
        $extra = Employee::factory()->count(2)->create();

        $project->employees()->attach([
            $extra[0]->id => ['role' => 'member', 'assigned_at' => now()->toDateString()],
            $extra[1]->id => ['role' => 'member', 'assigned_at' => now()->toDateString()],
        ]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson("/api/v1/projects/{$project->id}/members");

        $response->assertStatus(200);
        $this->assertCount(2, $response->json('data'));
    }

    /**
     * A manager may be staffed onto a project's roster alongside
     * engineers — the roster is what task assignment and RACI draw from,
     * so a manager who is not on it cannot own a task on the project.
     *
     * This pins behaviour the request layer already allows
     * (`SyncProjectMembersRequest` validates ids, not roles). It guards
     * against a future role restriction being added there.
     */
    public function test_a_manager_can_be_staffed_onto_the_roster(): void
    {
        $project = Project::factory()->create([
            'project_manager_id' => $this->otherManagerEmployee->id,
        ]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}/members", [
                'employee_ids' => [$this->managerEmployee->id, $this->engineerEmployee->id],
            ])->assertStatus(200);

        $this->assertDatabaseCount('project_employee', 2);
        $this->assertDatabaseHas('project_employee', [
            'project_id' => $project->id,
            'employee_id' => $this->managerEmployee->id,
            'role' => 'member',
        ]);
        $this->assertDatabaseHas('project_employee', [
            'project_id' => $project->id,
            'employee_id' => $this->engineerEmployee->id,
            'role' => 'member',
        ]);
    }

    /**
     * The scenario the roster picker was widened for: a manager opens a
     * project they lead and staffs *themselves* plus a peer manager onto the
     * team, so both become eligible task assignees.
     *
     * Creating a project does not put anyone on the roster — `create()` syncs
     * the `managers()` (PM) pivot, never `employees()` — so a PM who wants to
     * own a task has to add themselves here deliberately.
     *
     * The acting manager is this project's PM, so `syncMembers` writes their
     * pivot row as 'lead'; the peer manager is a plain member.
     */
    public function test_manager_can_staff_themselves_and_a_peer_onto_their_own_project(): void
    {
        $project = Project::factory()->create([
            'project_manager_id' => $this->managerEmployee->id,
        ]);
        // Pivot attach required — `update()` no longer falls back to the
        // legacy `project_manager_id` mirror column.
        $project->managers()->attach($this->managerEmployee->id);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->putJson("/api/v1/projects/{$project->id}/members", [
                'employee_ids' => [
                    $this->managerEmployee->id,
                    $this->otherManagerEmployee->id,
                    $this->engineerEmployee->id,
                ],
            ])->assertStatus(200);

        $this->assertDatabaseCount('project_employee', 3);
        $this->assertDatabaseHas('project_employee', [
            'project_id' => $project->id,
            'employee_id' => $this->managerEmployee->id,
            'role' => 'lead',
        ]);
        $this->assertDatabaseHas('project_employee', [
            'project_id' => $project->id,
            'employee_id' => $this->otherManagerEmployee->id,
            'role' => 'member',
        ]);
        $this->assertDatabaseHas('project_employee', [
            'project_id' => $project->id,
            'employee_id' => $this->engineerEmployee->id,
            'role' => 'member',
        ]);
    }
}
