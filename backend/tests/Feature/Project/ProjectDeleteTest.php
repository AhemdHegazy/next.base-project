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

/**
 * DELETE /api/v1/projects/{project} — covers `ProjectPolicy::delete()`.
 *
 * There was zero prior coverage of this ability: under the (now-revoked)
 * admin-equivalence grant every manager passed `isAdmin()` before the code
 * ever needed a PM-ownership branch, so nobody wrote one. This suite pins
 * the newly-added scoped branch: a manager may archive a project only if
 * they lead it (the `project_manager` pivot), same reach as `update()`.
 */
class ProjectDeleteTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $managerUser;
    private Employee $managerEmployee;
    private User $otherManagerUser;
    private Employee $otherManagerEmployee;
    private User $engineerUser;

    protected function setUp(): void
    {
        parent::setUp();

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
        Employee::factory()->create([
            'user_id' => $this->engineerUser->id,
        ]);
    }

    private function tokenFor(User $user): string
    {
        return 'Bearer '.JWTAuth::fromUser($user);
    }

    public function test_admin_can_delete_any_project(): void
    {
        $project = Project::factory()->create([
            'project_manager_id' => $this->otherManagerEmployee->id,
        ]);
        $project->managers()->attach($this->otherManagerEmployee->id);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->deleteJson("/api/v1/projects/{$project->id}")
            ->assertStatus(200);

        $this->assertSoftDeleted('projects', ['id' => $project->id]);
    }

    public function test_manager_can_delete_a_project_they_lead(): void
    {
        $project = Project::factory()->create([
            'project_manager_id' => $this->managerEmployee->id,
        ]);
        $project->managers()->attach($this->managerEmployee->id);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->deleteJson("/api/v1/projects/{$project->id}")
            ->assertStatus(200);

        $this->assertSoftDeleted('projects', ['id' => $project->id]);
    }

    /**
     * A project led by a DIFFERENT manager — no row for the acting manager
     * in the `project_manager` pivot. Deletion is denied, same reach rule
     * as `view()`/`update()`.
     */
    public function test_manager_cannot_delete_a_project_they_do_not_lead(): void
    {
        $project = Project::factory()->create([
            'project_manager_id' => $this->otherManagerEmployee->id,
        ]);
        $project->managers()->attach($this->otherManagerEmployee->id);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->deleteJson("/api/v1/projects/{$project->id}")
            ->assertStatus(403);

        $this->assertDatabaseHas('projects', ['id' => $project->id, 'deleted_at' => null]);
    }

    public function test_engineer_cannot_delete_project(): void
    {
        $project = Project::factory()->create();

        $this->withHeaders(['Authorization' => $this->tokenFor($this->engineerUser)])
            ->deleteJson("/api/v1/projects/{$project->id}")
            ->assertStatus(403);

        $this->assertDatabaseHas('projects', ['id' => $project->id, 'deleted_at' => null]);
    }
}
