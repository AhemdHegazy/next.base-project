<?php

namespace Tests\Feature\Task;

use App\Models\Employee;
use App\Models\Project;
use App\Models\Task;
use App\Models\TaskStatus;
use App\Models\User;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * POST /api/v1/tasks/{task}/comments — covers `TaskPolicy::comment()`.
 *
 * There was zero prior coverage of this ability. Unlike the rest of
 * TaskPolicy (scoped to "leads the project" via `managesProject()`),
 * `comment()`'s manager branch was written scoped to plain project TEAM
 * membership (`project->employees()`) — broader than PM-only, narrower than
 * "any manager". That branch predates this change and is left as-is; it was
 * simply dormant, same as the rest of the policy, because `isAdmin()` (true
 * for managers under the now-revoked grant) always short-circuited above it.
 */
class TaskCommentTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $managerUser;
    private Employee $managerEmployee;
    private Project $project;
    private Task $task;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(FeatureFlagSeeder::class);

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

        $status = TaskStatus::factory()->default()->create();
        $this->project = Project::factory()->create();
        $this->task = Task::factory()->create([
            'project_id' => $this->project->id,
            'task_status_id' => $status->id,
            'reporter_user_id' => $this->admin->id,
        ]);
    }

    private function tokenFor(User $user): string
    {
        return 'Bearer '.JWTAuth::fromUser($user);
    }

    public function test_admin_can_comment_on_any_task(): void
    {
        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson("/api/v1/tasks/{$this->task->id}/comments", ['comment' => 'Looks good.'])
            ->assertStatus(201);
    }

    public function test_manager_staffed_on_the_project_can_comment(): void
    {
        $this->project->employees()->attach($this->managerEmployee->id, [
            'role' => 'member',
            'assigned_at' => now()->toDateString(),
        ]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->postJson("/api/v1/tasks/{$this->task->id}/comments", ['comment' => 'On the team.'])
            ->assertStatus(201);
    }

    /**
     * The manager is neither the project's PM nor a team member — no row
     * in `project_employee` at all — so `comment()`'s manager branch
     * denies. This used to pass under the (now-revoked) admin-equivalence
     * grant.
     */
    public function test_manager_not_on_the_project_cannot_comment(): void
    {
        $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->postJson("/api/v1/tasks/{$this->task->id}/comments", ['comment' => 'Not my project.'])
            ->assertStatus(403);
    }
}
