<?php

namespace Tests\Feature\Task;

use App\Enums\TaskRaciRole;
use App\Models\Employee;
use App\Models\Project;
use App\Models\Task;
use App\Models\TaskStatus;
use App\Models\User;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class TaskControllerTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $managerUser;
    private Employee $managerEmployee;
    private User $engineerUser;
    private Employee $engineerEmployee;
    private User $otherEngineerUser;
    private Employee $otherEngineerEmployee;

    private Project $managedProject;   // managed by $managerEmployee, $engineer is a member
    private Project $otherProject;     // unrelated to the manager / engineer
    private TaskStatus $todo;
    private TaskStatus $done;

    protected function setUp(): void
    {
        parent::setUp();

        // The database notifications channel can't persist UUID notifiables
        // under the current migration; faking keeps these tests focused on
        // authorization rather than the notification side effect.
        Notification::fake();

        $this->seed(FeatureFlagSeeder::class);

        $this->admin = $this->makeUser('admin');

        $this->managerUser = $this->makeUser('manager');
        $this->managerEmployee = Employee::factory()->create(['user_id' => $this->managerUser->id]);

        $this->engineerUser = $this->makeUser('user');
        $this->engineerEmployee = Employee::factory()->create(['user_id' => $this->engineerUser->id]);

        $this->otherEngineerUser = $this->makeUser('user');
        $this->otherEngineerEmployee = Employee::factory()->create(['user_id' => $this->otherEngineerUser->id]);

        $this->todo = TaskStatus::factory()->default()->create(['name' => 'To Do']);
        $this->done = TaskStatus::factory()->terminal()->create(['name' => 'Done']);

        $this->managedProject = Project::factory()->create([
            'project_manager_id' => $this->managerEmployee->id,
        ]);
        $this->managedProject->employees()->attach($this->engineerEmployee->id, [
            'role'        => 'member',
            'assigned_at' => now()->toDateString(),
        ]);

        $this->otherProject = Project::factory()->create();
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

    private function tokenFor(User $user): string
    {
        return 'Bearer '.JWTAuth::fromUser($user);
    }

    private function as(User $user): self
    {
        return $this->withHeaders(['Authorization' => $this->tokenFor($user)]);
    }

    private function task(User $reporter, ?Project $project = null, array $attrs = []): Task
    {
        return Task::factory()->create(array_merge([
            'project_id'       => ($project ?? $this->managedProject)->id,
            'task_status_id'   => $this->todo->id,
            'reporter_user_id' => $reporter->id,
        ], $attrs));
    }

    private function assign(Task $task, Employee $employee, TaskRaciRole $role): void
    {
        $task->assignments()->create([
            'employee_id' => $employee->id,
            'raci_role'   => $role->value,
        ]);
    }

    // ---------------------------------------------------------------------
    // Admin — full control
    // ---------------------------------------------------------------------

    public function test_admin_can_create_task_in_any_project(): void
    {
        $this->as($this->admin)
            ->postJson('/api/v1/tasks', [
                'project_id' => $this->otherProject->id,
                'title'      => 'Admin task',
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.reporter_user_id', $this->admin->id);
    }

    public function test_admin_can_update_and_delete_any_task(): void
    {
        $task = $this->task($this->engineerUser);

        $this->as($this->admin)
            ->putJson("/api/v1/tasks/{$task->id}", ['title' => 'Edited by admin'])
            ->assertStatus(200)
            ->assertJsonPath('data.title', 'Edited by admin');

        $this->as($this->admin)
            ->deleteJson("/api/v1/tasks/{$task->id}")
            ->assertStatus(204);
    }

    public function test_admin_sees_every_task(): void
    {
        $this->task($this->admin);
        $this->task($this->engineerUser, $this->otherProject);
        $this->task($this->managerUser);

        $this->as($this->admin)
            ->getJson('/api/v1/tasks')
            ->assertStatus(200)
            ->assertJsonCount(3, 'data');
    }

    // ---------------------------------------------------------------------
    // Manager — scoped to managed projects
    // ---------------------------------------------------------------------

    public function test_manager_can_create_task_in_managed_project(): void
    {
        $this->as($this->managerUser)
            ->postJson('/api/v1/tasks', [
                'project_id' => $this->managedProject->id,
                'title'      => 'PM task',
            ])
            ->assertStatus(201);
    }

    public function test_manager_cannot_create_task_in_unmanaged_project(): void
    {
        $this->as($this->managerUser)
            ->postJson('/api/v1/tasks', [
                'project_id' => $this->otherProject->id,
                'title'      => 'PM task',
            ])
            ->assertStatus(422);
    }

    public function test_manager_can_edit_and_change_status_for_any_task_in_managed_project(): void
    {
        $task = $this->task($this->engineerUser);

        $this->as($this->managerUser)
            ->putJson("/api/v1/tasks/{$task->id}", ['title' => 'PM edit'])
            ->assertStatus(200);

        $this->as($this->managerUser)
            ->patchJson("/api/v1/tasks/{$task->id}/status", ['task_status_id' => $this->done->id])
            ->assertStatus(200)
            ->assertJsonPath('data.task_status_id', $this->done->id);
    }

    public function test_manager_can_delete_own_and_engineer_created_tasks(): void
    {
        $ownTask = $this->task($this->managerUser);
        $engineerTask = $this->task($this->engineerUser);

        $this->as($this->managerUser)
            ->deleteJson("/api/v1/tasks/{$ownTask->id}")
            ->assertStatus(204);

        $this->as($this->managerUser)
            ->deleteJson("/api/v1/tasks/{$engineerTask->id}")
            ->assertStatus(204);
    }

    public function test_manager_cannot_delete_admin_created_task(): void
    {
        $adminTask = $this->task($this->admin);

        $this->as($this->managerUser)
            ->deleteJson("/api/v1/tasks/{$adminTask->id}")
            ->assertStatus(403);

        // ...but may still view it (project scope).
        $this->as($this->managerUser)
            ->getJson("/api/v1/tasks/{$adminTask->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.can_delete', false);
    }

    public function test_manager_cannot_touch_task_in_unmanaged_project(): void
    {
        $task = $this->task($this->engineerUser, $this->otherProject);

        $this->as($this->managerUser)
            ->getJson("/api/v1/tasks/{$task->id}")
            ->assertStatus(403);

        $this->as($this->managerUser)
            ->putJson("/api/v1/tasks/{$task->id}", ['title' => 'nope'])
            ->assertStatus(403);

        $this->as($this->managerUser)
            ->deleteJson("/api/v1/tasks/{$task->id}")
            ->assertStatus(403);
    }

    public function test_manager_only_lists_tasks_in_managed_projects(): void
    {
        $mine = $this->task($this->engineerUser);
        $this->task($this->engineerUser, $this->otherProject);

        $response = $this->as($this->managerUser)->getJson('/api/v1/tasks');

        $response->assertStatus(200);
        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertSame([$mine->id], $ids);
    }

    // ---------------------------------------------------------------------
    // Engineer (user) — own-created + RACI-visible
    // ---------------------------------------------------------------------

    public function test_engineer_can_create_task_on_project_they_belong_to(): void
    {
        $this->as($this->engineerUser)
            ->postJson('/api/v1/tasks', [
                'project_id' => $this->managedProject->id,
                'title'      => 'Eng task',
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.reporter_user_id', $this->engineerUser->id);
    }

    public function test_engineer_cannot_create_task_on_project_they_do_not_belong_to(): void
    {
        $this->as($this->engineerUser)
            ->postJson('/api/v1/tasks', [
                'project_id' => $this->otherProject->id,
                'title'      => 'Eng task',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('project_id');
    }

    public function test_engineer_can_edit_and_delete_own_task(): void
    {
        $task = $this->task($this->engineerUser);

        $this->as($this->engineerUser)
            ->putJson("/api/v1/tasks/{$task->id}", ['title' => 'My edit'])
            ->assertStatus(200);

        $this->as($this->engineerUser)
            ->deleteJson("/api/v1/tasks/{$task->id}")
            ->assertStatus(204);
    }

    public function test_engineer_cannot_edit_or_delete_admin_created_task(): void
    {
        // Engineer is Responsible but did not create it.
        $task = $this->task($this->admin);
        $this->assign($task, $this->engineerEmployee, TaskRaciRole::Responsible);

        $this->as($this->engineerUser)
            ->putJson("/api/v1/tasks/{$task->id}", ['title' => 'nope'])
            ->assertStatus(403);

        $this->as($this->engineerUser)
            ->deleteJson("/api/v1/tasks/{$task->id}")
            ->assertStatus(403);
    }

    public function test_engineer_cannot_edit_or_delete_manager_created_task(): void
    {
        $task = $this->task($this->managerUser);
        $this->assign($task, $this->engineerEmployee, TaskRaciRole::Consulted);

        $this->as($this->engineerUser)
            ->putJson("/api/v1/tasks/{$task->id}", ['title' => 'nope'])
            ->assertStatus(403);

        $this->as($this->engineerUser)
            ->deleteJson("/api/v1/tasks/{$task->id}")
            ->assertStatus(403);
    }

    public function test_engineer_can_change_status_on_own_task(): void
    {
        $task = $this->task($this->engineerUser);

        $this->as($this->engineerUser)
            ->patchJson("/api/v1/tasks/{$task->id}/status", ['task_status_id' => $this->done->id])
            ->assertStatus(200);
    }

    public function test_engineer_can_change_status_when_responsible(): void
    {
        $task = $this->task($this->admin);
        $this->assign($task, $this->engineerEmployee, TaskRaciRole::Responsible);

        $this->as($this->engineerUser)
            ->patchJson("/api/v1/tasks/{$task->id}/status", ['task_status_id' => $this->done->id])
            ->assertStatus(200);
    }

    public function test_engineer_cannot_change_status_when_only_informed(): void
    {
        $task = $this->task($this->admin);
        $this->assign($task, $this->engineerEmployee, TaskRaciRole::Informed);

        $this->as($this->engineerUser)
            ->patchJson("/api/v1/tasks/{$task->id}/status", ['task_status_id' => $this->done->id])
            ->assertStatus(403);
    }

    public function test_engineer_sees_tasks_with_any_raci_role_and_own_created(): void
    {
        $own = $this->task($this->engineerUser);

        $consulted = $this->task($this->admin);
        $this->assign($consulted, $this->engineerEmployee, TaskRaciRole::Consulted);

        $informed = $this->task($this->admin);
        $this->assign($informed, $this->engineerEmployee, TaskRaciRole::Informed);

        // Not visible: someone else's task with no assignment for this engineer.
        $hidden = $this->task($this->otherEngineerUser, $this->otherProject);

        $response = $this->as($this->engineerUser)->getJson('/api/v1/tasks');
        $response->assertStatus(200);

        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertContains($own->id, $ids);
        $this->assertContains($consulted->id, $ids);
        $this->assertContains($informed->id, $ids);
        $this->assertNotContains($hidden->id, $ids);
    }

    public function test_engineer_cannot_view_unrelated_task(): void
    {
        $task = $this->task($this->otherEngineerUser, $this->otherProject);

        $this->as($this->engineerUser)
            ->getJson("/api/v1/tasks/{$task->id}")
            ->assertStatus(403);
    }

    // ---------------------------------------------------------------------
    // RACI edit capability
    // ---------------------------------------------------------------------

    public function test_engineer_cannot_edit_assignments_on_others_task(): void
    {
        // Engineer is Responsible on an admin task but updating assignments
        // must be rejected (editAssignments → false for non-creators).
        $task = $this->task($this->admin);
        $this->assign($task, $this->engineerEmployee, TaskRaciRole::Responsible);

        $this->as($this->engineerUser)
            ->putJson("/api/v1/tasks/{$task->id}", [
                'assignments' => [
                    ['employee_id' => $this->engineerEmployee->id, 'raci_role' => TaskRaciRole::Accountable->value],
                ],
            ])
            ->assertStatus(403);
    }

    public function test_manager_can_edit_assignments_in_managed_project(): void
    {
        $task = $this->task($this->engineerUser);

        $this->as($this->managerUser)
            ->putJson("/api/v1/tasks/{$task->id}", [
                'assignments' => [
                    ['employee_id' => $this->engineerEmployee->id, 'raci_role' => TaskRaciRole::Responsible->value],
                ],
            ])
            ->assertStatus(200);

        $this->assertDatabaseHas('task_assignments', [
            'task_id'     => $task->id,
            'employee_id' => $this->engineerEmployee->id,
            'raci_role'   => TaskRaciRole::Responsible->value,
        ]);
    }

    public function test_assignment_must_be_project_member(): void
    {
        $task = $this->task($this->managerUser);

        // otherEngineer is NOT a member of the managed project.
        $this->as($this->managerUser)
            ->putJson("/api/v1/tasks/{$task->id}", [
                'assignments' => [
                    ['employee_id' => $this->otherEngineerEmployee->id, 'raci_role' => TaskRaciRole::Responsible->value],
                ],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('assignments');
    }

    // ---------------------------------------------------------------------
    // Assignee names are embedded on every payload (no UUID leakage)
    // ---------------------------------------------------------------------

    public function test_list_embeds_assignee_display_name(): void
    {
        // A task the engineer can see (Responsible), but whose other assignee
        // (otherEngineer) is outside the engineer's normally-visible set. The
        // embedded display_name must still be present so the UI never falls
        // back to the raw UUID.
        $task = $this->task($this->admin);
        $this->assign($task, $this->engineerEmployee, TaskRaciRole::Responsible);
        $this->assign($task, $this->otherEngineerEmployee, TaskRaciRole::Consulted);

        $response = $this->as($this->engineerUser)
            ->getJson('/api/v1/tasks')
            ->assertStatus(200);

        $row = collect($response->json('data'))->firstWhere('id', $task->id);
        $this->assertNotNull($row, 'Responsible task should appear in the engineer list.');

        $names = collect($row['assignments'])
            ->pluck('employee.display_name')
            ->all();

        $this->assertContains($this->engineerEmployee->display_name, $names);
        $this->assertContains($this->otherEngineerEmployee->display_name, $names);
        foreach ($row['assignments'] as $assignment) {
            $this->assertNotNull($assignment['employee'], 'Every assignment must embed its employee.');
            $this->assertArrayHasKey('display_name', $assignment['employee']);
        }
    }

    // ---------------------------------------------------------------------
    // Validation
    // ---------------------------------------------------------------------

    public function test_store_requires_title_and_project(): void
    {
        $this->as($this->admin)
            ->postJson('/api/v1/tasks', [])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['title', 'project_id']);
    }

    public function test_update_rejects_blank_title(): void
    {
        $task = $this->task($this->admin);

        $this->as($this->admin)
            ->putJson("/api/v1/tasks/{$task->id}", ['title' => ''])
            ->assertStatus(422)
            ->assertJsonValidationErrors('title');
    }

    // ---------------------------------------------------------------------
    // Capability flags exposed on the resource
    // ---------------------------------------------------------------------

    public function test_resource_exposes_capability_flags_for_engineer_own_task(): void
    {
        $task = $this->task($this->engineerUser);

        $this->as($this->engineerUser)
            ->getJson("/api/v1/tasks/{$task->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.can_edit', true)
            ->assertJsonPath('data.can_delete', true)
            ->assertJsonPath('data.can_change_status', true)
            ->assertJsonPath('data.can_edit_assignments', true);
    }

    public function test_list_endpoint_marks_informed_only_task_non_changeable(): void
    {
        // The kanban board fetches tasks via the LIST endpoint and gates each
        // card's drag on `can_change_status`. An engineer who is only Informed
        // on a task must see that flag as false so the card stays non-draggable.
        $task = $this->task($this->admin);
        $this->assign($task, $this->engineerEmployee, TaskRaciRole::Informed);

        $this->as($this->engineerUser)
            ->getJson('/api/v1/tasks')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.can_change_status', false);
    }

    public function test_list_endpoint_marks_admin_task_changeable(): void
    {
        // Admin can always advance any task's status, so every board card
        // must come back draggable on the list endpoint.
        $this->task($this->admin);

        $this->as($this->admin)
            ->getJson('/api/v1/tasks')
            ->assertStatus(200)
            ->assertJsonPath('data.0.can_change_status', true);
    }

    // ---------------------------------------------------------------------
    // Filters — due-date range + broadened search
    // ---------------------------------------------------------------------

    public function test_filter_by_assignee_employee_id(): void
    {
        // FEAT-002 — the employee profile Tasks tab filters the list endpoint
        // by assignee_employee_id (any RACI role).
        $mine  = $this->task($this->admin);
        $other = $this->task($this->admin);
        $this->assign($mine, $this->engineerEmployee, TaskRaciRole::Consulted);

        $response = $this->as($this->admin)
            ->getJson("/api/v1/tasks?assignee_employee_id={$this->engineerEmployee->id}")
            ->assertStatus(200)
            ->assertJsonCount(1, 'data');

        $this->assertSame($mine->id, $response->json('data.0.id'));
        $this->assertNotContains($other->id, collect($response->json('data'))->pluck('id')->all());
    }

    public function test_due_date_range_filters_on_single_due_date(): void
    {
        $early = $this->task($this->admin, null, ['due_date' => '2026-01-10']);
        $mid   = $this->task($this->admin, null, ['due_date' => '2026-02-15']);
        $late  = $this->task($this->admin, null, ['due_date' => '2026-03-20']);

        $response = $this->as($this->admin)
            ->getJson('/api/v1/tasks?due_from=2026-02-01&due_to=2026-02-28')
            ->assertStatus(200);

        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertContains($mid->id, $ids);
        $this->assertNotContains($early->id, $ids);
        $this->assertNotContains($late->id, $ids);
    }

    public function test_create_accepts_single_due_date(): void
    {
        $this->as($this->admin)
            ->postJson('/api/v1/tasks', [
                'project_id' => $this->managedProject->id,
                'title'      => 'Dated task',
                'due_date'   => '2026-03-15',
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.due_date', '2026-03-15');
    }

    public function test_create_rejects_invalid_due_date(): void
    {
        $this->as($this->admin)
            ->postJson('/api/v1/tasks', [
                'project_id' => $this->managedProject->id,
                'title'      => 'Bad date',
                'due_date'   => 'not-a-date',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('due_date');
    }

    public function test_search_matches_title_or_description(): void
    {
        $byTitle = $this->task($this->admin, null, [
            'title'       => 'Foundation rebar review',
            'description' => 'nothing relevant here',
        ]);
        $byDescription = $this->task($this->admin, null, [
            'title'       => 'Unrelated heading',
            'description' => 'Check the rebar spacing on level 3',
        ]);
        $noMatch = $this->task($this->admin, null, [
            'title'       => 'Steel column sizing',
            'description' => 'beam deflection only',
        ]);

        $response = $this->as($this->admin)
            ->getJson('/api/v1/tasks?search=rebar')
            ->assertStatus(200);

        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertContains($byTitle->id, $ids);
        $this->assertContains($byDescription->id, $ids);
        $this->assertNotContains($noMatch->id, $ids);
    }

    public function test_filters_respect_manager_scoping(): void
    {
        // Same search term in both a managed and an unmanaged project — the
        // manager must only ever see the one inside their scope.
        $mine = $this->task($this->engineerUser, $this->managedProject, [
            'title' => 'Bridge survey alpha',
        ]);
        $this->task($this->otherEngineerUser, $this->otherProject, [
            'title' => 'Bridge survey beta',
        ]);

        $response = $this->as($this->managerUser)
            ->getJson('/api/v1/tasks?search=Bridge survey')
            ->assertStatus(200);

        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertSame([$mine->id], $ids);
    }

    public function test_due_from_after_due_to_is_rejected(): void
    {
        $this->as($this->admin)
            ->getJson('/api/v1/tasks?due_from=2026-03-01&due_to=2026-02-01')
            ->assertStatus(422)
            ->assertJsonValidationErrors('due_to');
    }

    public function test_filters_cannot_widen_engineer_scope(): void
    {
        // A task in a project the engineer has no relationship to, sharing
        // the search term with one of the engineer's own tasks. The filter
        // must never surface the out-of-scope task.
        $mine = $this->task($this->engineerUser, $this->managedProject, [
            'title' => 'Column splice detail',
        ]);
        $foreign = $this->task($this->otherEngineerUser, $this->otherProject, [
            'title' => 'Column splice detail',
        ]);

        $response = $this->as($this->engineerUser)
            ->getJson('/api/v1/tasks?search=Column splice')
            ->assertStatus(200);

        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertContains($mine->id, $ids);
        $this->assertNotContains($foreign->id, $ids);
    }
}
