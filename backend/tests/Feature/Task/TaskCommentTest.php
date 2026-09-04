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
 * `comment()`'s manager branch used to be scoped to plain project TEAM
 * membership (`project->employees()`) instead of `managesProject()` (the
 * `project_manager` pivot) like every sibling ability (update / delete /
 * changeStatus / editAssignments). The two reaches don't nest, so a PM who
 * wasn't staffed on their own project's roster could delete its tasks but
 * not comment on them, while a plain team member (never a PM) could
 * comment but not delete. `comment()` now uses `managesProject()`, same as
 * its siblings.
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

    /**
     * The manager leads the project (the `project_manager` pivot) but is
     * NOT staffed on its roster (`project_employee`) — the exact scenario
     * this fix targets. Previously denied (comment() ignored PM-ship
     * entirely); now allowed, consistent with update()/delete().
     */
    public function test_manager_who_leads_the_project_but_is_not_on_its_roster_can_comment(): void
    {
        $this->project->managers()->attach($this->managerEmployee->id);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->postJson("/api/v1/tasks/{$this->task->id}/comments", ['comment' => 'Leading, not staffed.'])
            ->assertStatus(201);
    }

    /**
     * The manager is a plain team member (`project_employee`) but never a
     * PM (`project_manager`). This used to be enough to comment under the
     * old team-membership branch; it no longer is, matching
     * `managesProject()`'s PM-only scope used by update()/delete().
     */
    public function test_manager_staffed_but_not_leading_the_project_cannot_comment(): void
    {
        $this->project->employees()->attach($this->managerEmployee->id, [
            'role' => 'member',
            'assigned_at' => now()->toDateString(),
        ]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->postJson("/api/v1/tasks/{$this->task->id}/comments", ['comment' => 'On the team only.'])
            ->assertStatus(403);
    }

    /**
     * The manager is neither the project's PM nor a team member — no row
     * in `project_employee` or `project_manager` at all — so `comment()`
     * denies.
     */
    public function test_manager_not_on_the_project_cannot_comment(): void
    {
        $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->postJson("/api/v1/tasks/{$this->task->id}/comments", ['comment' => 'Not my project.'])
            ->assertStatus(403);
    }
}
