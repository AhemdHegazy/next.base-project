<?php

namespace Tests\Feature\Project;

use App\Models\Employee;
use App\Models\Project;
use App\Models\User;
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

        $this->admin = User::create([
            'name' => 'Admin',
            'email' => 'admin@regd.test',
            'password' => Hash::make('password'),
            'role' => 'admin',
        ]);

        $this->managerUser = User::create([
            'name' => 'PM',
            'email' => 'pm@regd.test',
            'password' => Hash::make('password'),
            'role' => 'manager',
        ]);
        $this->managerEmployee = Employee::factory()->create([
            'user_id' => $this->managerUser->id,
        ]);

        $this->engineerUser = User::create([
            'name' => 'Engineer',
            'email' => 'eng@regd.test',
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

    public function test_manager_only_sees_projects_they_manage(): void
    {
        $managed = Project::factory()->create([
            'project_manager_id' => $this->managerEmployee->id,
        ]);
        Project::factory()->count(3)->create();

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->getJson('/api/v1/projects');

        $response->assertStatus(200);
        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertSame([$managed->id], $ids);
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

    public function test_manager_view_endpoint_includes_team_metadata(): void
    {
        $project = Project::factory()->create([
            'project_manager_id' => $this->managerEmployee->id,
        ]);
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

    public function test_manager_cannot_view_someone_elses_project(): void
    {
        $other = Project::factory()->create();

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->getJson("/api/v1/projects/{$other->id}");

        $response->assertStatus(403);
    }

    public function test_engineer_cannot_view_unassigned_project(): void
    {
        $other = Project::factory()->create();

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->engineerUser)])
            ->getJson("/api/v1/projects/{$other->id}");

        $response->assertStatus(403);
    }
}
