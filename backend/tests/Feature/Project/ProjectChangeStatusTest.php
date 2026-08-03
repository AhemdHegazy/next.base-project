<?php

namespace Tests\Feature\Project;

use App\Models\Employee;
use App\Models\Project;
use App\Models\ProjectStatus;
use App\Models\User;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * PATCH /api/v1/projects/{project}/status — change a project's status.
 *
 * Authorization mirrors a project update: admin always; the project's
 * manager for projects they lead; everyone else denied.
 */
class ProjectChangeStatusTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $managerUser;
    private Employee $managerEmployee;
    private User $engineerUser;
    private Project $managedProject;
    private Project $otherProject;
    private ProjectStatus $completed;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(FeatureFlagSeeder::class);

        $this->admin = $this->makeUser('admin');

        $this->managerUser = $this->makeUser('manager');
        $this->managerEmployee = Employee::factory()->create(['user_id' => $this->managerUser->id]);

        $this->engineerUser = $this->makeUser('user');
        Employee::factory()->create(['user_id' => $this->engineerUser->id]);

        $this->managedProject = Project::factory()->create([
            'project_manager_id' => $this->managerEmployee->id,
        ]);
        // `project_manager_id` is a legacy mirror column — `update()` (which
        // status-change authorization goes through) scopes off the
        // `project_manager` pivot.
        $this->managedProject->managers()->attach($this->managerEmployee->id);
        $this->otherProject = Project::factory()->create();

        $this->completed = ProjectStatus::factory()->terminal()->create(['name' => 'Completed Test']);
    }

    private function makeUser(string $role): User
    {
        return User::create([
            'name'     => ucfirst($role).'-'.fake()->unique()->userName(),
            'email'    => fake()->unique()->safeEmail(),
            'password' => Hash::make('password'),
            'role'     => $role,
        ]);
    }

    private function as(User $user): self
    {
        return $this->withHeaders(['Authorization' => 'Bearer '.JWTAuth::fromUser($user)]);
    }

    public function test_admin_can_change_project_status(): void
    {
        $this->as($this->admin)
            ->patchJson("/api/v1/projects/{$this->otherProject->id}/status", [
                'project_status_id' => $this->completed->id,
            ])
            ->assertOk()
            ->assertJsonPath('data.project_status_id', $this->completed->id)
            ->assertJsonPath('data.project_status.name', 'Completed Test');

        $this->assertDatabaseHas('projects', [
            'id'                => $this->otherProject->id,
            'project_status_id' => $this->completed->id,
        ]);
    }

    public function test_managing_manager_can_change_status_of_their_project(): void
    {
        $this->as($this->managerUser)
            ->patchJson("/api/v1/projects/{$this->managedProject->id}/status", [
                'project_status_id' => $this->completed->id,
            ])
            ->assertOk()
            ->assertJsonPath('data.project_status_id', $this->completed->id);
    }

    /**
     * A manager's reach is project-led. `otherProject` has no row for this
     * manager in the `project_manager` pivot, so `ProjectPolicy::update()`
     * denies it — the same as it would for an unrelated engineer. This used
     * to pass at 200 under the (now-revoked) admin-equivalence grant.
     */
    public function test_manager_cannot_change_status_of_unmanaged_project(): void
    {
        $this->as($this->managerUser)
            ->patchJson("/api/v1/projects/{$this->otherProject->id}/status", [
                'project_status_id' => $this->completed->id,
            ])
            ->assertStatus(403);
    }

    public function test_engineer_cannot_change_project_status(): void
    {
        $this->as($this->engineerUser)
            ->patchJson("/api/v1/projects/{$this->managedProject->id}/status", [
                'project_status_id' => $this->completed->id,
            ])
            ->assertForbidden();
    }

    public function test_change_status_validation_rejects_unknown_status(): void
    {
        $this->as($this->admin)
            ->patchJson("/api/v1/projects/{$this->otherProject->id}/status", [
                'project_status_id' => 'not-a-uuid',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('project_status_id');
    }

    public function test_deprecated_toggle_status_alias_still_works(): void
    {
        // Project starts on the default (non-terminal) status → toggling
        // moves it to a terminal status.
        $response = $this->as($this->admin)
            ->postJson("/api/v1/projects/{$this->otherProject->id}/toggle-status")
            ->assertOk();

        $statusId = $response->json('data.project_status_id');
        $this->assertTrue(
            (bool) ProjectStatus::findOrFail($statusId)->is_terminal,
            'Toggling an active project should land on a terminal status.',
        );
    }
}
