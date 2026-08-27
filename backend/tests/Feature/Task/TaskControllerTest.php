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
        $this->managedProject->managers()->syncWithoutDetaching([$this->managerEmployee->id]);
        $this->managedProject->employees()->attach($this->engineerEmployee->id, [
            'role'        => 'member',
            'assigned_at' => now()->toDateString(),
        ]);

        $this->otherProject = Project::factory()->create();
        $this->otherProject->employees()->attach($this->otherEngineerEmployee->id, [
            'role'        => 'member',
            'assigned_at' => now()->toDateString(),
        ]);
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

    private function validTaskPayload(Project $project, string $title = 'Task', ?Employee $responsible = null): array
    {
        $responsible ??= $project->is($this->otherProject)
            ? $this->otherEngineerEmployee
            : $this->engineerEmployee;

        return [
            'client_id' => $project->client_id,
            'project_id' => $project->id,
            'title' => $title,
            'assignments' => [
                [
                    'employee_id' => $responsible->id,
                    'raci_role' => TaskRaciRole::Responsible->value,
                ],
            ],
        ];
    }

    // ---------------------------------------------------------------------
    // Admin — full control
    // ---------------------------------------------------------------------

    public function test_admin_can_create_task_in_any_project(): void
    {
        $this->as($this->admin)
            ->postJson('/api/v1/tasks', $this->validTaskPayload($this->otherProject, 'Admin task'))
            ->assertStatus(201)
            ->assertJsonPath('data.reporter_user_id', $this->admin->id);
    }

    public function test_admin_can_update_and_delete_any_task(): void
    {
        $task = $this->task($this->engineerUser);
        $this->assign($task, $this->engineerEmployee, TaskRaciRole::Responsible);

        $this->as($this->admin)
            ->putJson("/api/v1/tasks/{$task->id}", ['title' => 'Edited by admin'])
            ->assertStatus(200)
            ->assertJsonPath('data.title', 'Edited by admin');

        $otherProject = Project::factory()->create();
        $this->as($this->admin)
            ->putJson("/api/v1/tasks/{$task->id}", ['project_id' => $otherProject->id])
            ->assertStatus(200)
            ->assertJsonPath('data.project_id', $otherProject->id);

        $response = $this->as($this->admin)
            ->deleteJson("/api/v1/tasks/{$task->id}")
            ->assertStatus(204);

        $this->assertSame('', $response->getContent());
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

    public function test_index_survives_an_assignment_whose_employee_is_soft_deleted(): void
    {
        $task = $this->task($this->admin);
        $this->assign($task, $this->engineerEmployee, TaskRaciRole::Responsible);

        // Employees soft-delete, so the task_assignments FK cascade never
        // fires and the assignment row outlives the employee. The eager
        // load then leaves `employee` loaded-but-null, which used to throw
        // "Attempt to read property id on null" and 500 the whole list.
        $this->engineerEmployee->delete();

        $response = $this->as($this->admin)
            ->getJson('/api/v1/tasks?page=1&per_page=100')
            ->assertStatus(200)
            ->assertJsonPath('success', true);

        $assignments = $response->json('data.0.assignments');
        $this->assertCount(1, $assignments);
        $this->assertSame($this->engineerEmployee->id, $assignments[0]['employee_id']);
        $this->assertNull($assignments[0]['employee']);
    }

    // ---------------------------------------------------------------------
    // Manager — scoped to managed projects
    // ---------------------------------------------------------------------

    public function test_manager_can_create_task_in_managed_project(): void
    {
        $this->as($this->managerUser)
            ->postJson('/api/v1/tasks', $this->validTaskPayload($this->managedProject, 'PM task'))
            ->assertStatus(201);
    }

    public function test_manager_can_create_task_on_any_client_project(): void
    {
        $this->as($this->managerUser)
            ->postJson('/api/v1/tasks', $this->validTaskPayload($this->otherProject, 'PM task'))
            ->assertStatus(201);
    }

    public function test_manager_can_edit_and_change_status_for_any_task_in_managed_project(): void
    {
        $task = $this->task($this->engineerUser);
        $this->assign($task, $this->engineerEmployee, TaskRaciRole::Responsible);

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

    /**
     * `delete()`'s manager branch was written scoped from the start —
     * `managesProject() && (isCreator || creatorIsEngineer)` — but it was
     * dormant: `isAdmin()` (true for managers under the now-revoked grant)
     * always short-circuited above it. An admin-created task was never
     * eligible even before the grant existed ("never admin-created" per
     * the policy's own comment), so this now correctly denies.
     */
    public function test_manager_cannot_delete_admin_created_task(): void
    {
        $adminTask = $this->task($this->admin);

        $this->as($this->managerUser)
            ->getJson("/api/v1/tasks/{$adminTask->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.can_delete', false);

        $this->as($this->managerUser)
            ->deleteJson("/api/v1/tasks/{$adminTask->id}")
            ->assertStatus(403);
    }

    /**
     * A manager's authority over a task follows the project it belongs to
     * (`managesProject()`, the `project_manager` pivot). `otherProject` is
     * not led by this manager, so view/update/delete all now deny — same
     * as an unrelated engineer would get. This used to pass end-to-end
     * under the (now-revoked) admin-equivalence grant.
     */
    public function test_manager_cannot_touch_task_in_unmanaged_project(): void
    {
        $task = $this->task($this->engineerUser, $this->otherProject);

        $this->as($this->managerUser)
            ->getJson("/api/v1/tasks/{$task->id}")
            ->assertStatus(403);

        $this->as($this->managerUser)
            ->putJson("/api/v1/tasks/{$task->id}", [
                'title' => 'renamed',
                'assignments' => [
                    ['employee_id' => $this->otherEngineerEmployee->id, 'raci_role' => TaskRaciRole::Responsible->value],
                ],
            ])
            ->assertStatus(403);

        $this->as($this->managerUser)
            ->deleteJson("/api/v1/tasks/{$task->id}")
            ->assertStatus(403);
    }

    /**
     * `Task::scopeForUser()` scopes a manager to tasks on projects they
     * lead (the `project_manager` pivot) — a task in `otherProject`, which
     * this manager does not manage or belong to, stays out of the list.
     * This used to return every task company-wide under the (now-revoked)
     * admin-equivalence grant.
     */
    public function test_manager_lists_only_tasks_in_managed_projects(): void
    {
        $mine = $this->task($this->engineerUser);
        $unmanaged = $this->task($this->engineerUser, $this->otherProject);

        $response = $this->as($this->managerUser)->getJson('/api/v1/tasks');

        $response->assertStatus(200);
        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertEqualsCanonicalizing([$mine->id], $ids);
    }

    /**
     * Timesheet task picker: `GET /projects/{id}/tasks` authorizes via
     * ProjectPolicy::view. A manager who is only a roster member (not the
     * PM) must still receive the project's tasks so they can allocate hours.
     */
    public function test_manager_member_can_list_tasks_on_project_for_timesheet_picker(): void
    {
        $memberOnly = Project::factory()->create();
        $memberOnly->employees()->attach($this->managerEmployee->id, [
            'role' => 'member',
            'assigned_at' => now()->toDateString(),
        ]);

        $task = $this->task($this->admin, $memberOnly);

        $response = $this->as($this->managerUser)
            ->getJson("/api/v1/projects/{$memberOnly->id}/tasks?per_page=100");

        $response->assertStatus(200);
        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertContains($task->id, $ids);
    }

    public function test_manager_non_member_cannot_list_tasks_on_unrelated_project(): void
    {
        $this->task($this->otherEngineerUser, $this->otherProject);

        $this->as($this->managerUser)
            ->getJson("/api/v1/projects/{$this->otherProject->id}/tasks")
            ->assertStatus(403);
    }

    // ---------------------------------------------------------------------
    // Engineer (user) — own-created + RACI-visible
    // ---------------------------------------------------------------------

    public function test_engineer_can_create_task_on_project_they_belong_to(): void
    {
        $this->as($this->engineerUser)
            ->postJson('/api/v1/tasks', $this->validTaskPayload($this->managedProject, 'Eng task'))
            ->assertStatus(201)
            ->assertJsonPath('data.reporter_user_id', $this->engineerUser->id);
    }

    public function test_engineer_cannot_create_task_on_project_they_do_not_belong_to(): void
    {
        $this->as($this->engineerUser)
            ->postJson('/api/v1/tasks', $this->validTaskPayload($this->otherProject, 'Eng task'))
            ->assertStatus(422)
            ->assertJsonValidationErrors('project_id');
    }

    public function test_engineer_can_edit_and_delete_own_task(): void
    {
        $task = $this->task($this->engineerUser);
        $this->assign($task, $this->engineerEmployee, TaskRaciRole::Responsible);

        $this->as($this->engineerUser)
            ->putJson("/api/v1/tasks/{$task->id}", ['title' => 'My edit'])
            ->assertStatus(200);

        $this->as($this->engineerUser)
            ->putJson("/api/v1/tasks/{$task->id}", ['project_id' => $this->managedProject->id])
            ->assertStatus(200)
            ->assertJsonPath('data.project_id', $this->managedProject->id);

        $this->as($this->engineerUser)
            ->putJson("/api/v1/tasks/{$task->id}", ['project_id' => $this->otherProject->id])
            ->assertStatus(422)
            ->assertJsonValidationErrors('project_id');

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
        $this->assign($task, $this->engineerEmployee, TaskRaciRole::Responsible);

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

    /**
     * The Informed exclusion is POSITIONAL now, not absolute.
     *
     * This used to assert that an Informed-only assignee could never change a
     * status. Under the RACI chain, Informed is simply the last link: on a
     * task whose only assignee is Informed, that person IS the active stage,
     * so refusing them would leave the task closable by nobody but an admin.
     * The rule that actually matters — Informed cannot jump ahead of a live
     * Responsible — is covered by
     * TaskRaciChainTest::test_informed_holder_cannot_change_status_while_responsible_is_active.
     */
    public function test_informed_only_task_makes_informed_the_active_stage(): void
    {
        $task = $this->task($this->admin);
        $this->assign($task, $this->engineerEmployee, TaskRaciRole::Informed);

        // `done` requires a Responsible, so the requirement validator — not
        // the policy — is what stops this one. Authorization passed.
        $this->as($this->engineerUser)
            ->patchJson("/api/v1/tasks/{$task->id}/status", ['task_status_id' => $this->done->id])
            ->assertStatus(422)
            ->assertJsonValidationErrors('assignments');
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

    public function test_resource_embeds_grouped_raci_and_project_managers(): void
    {
        $task = $this->task($this->admin);
        $this->assign($task, $this->engineerEmployee, TaskRaciRole::Responsible);

        $this->as($this->admin)
            ->getJson("/api/v1/tasks/{$task->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.raci.responsible.0.display_name', $this->engineerEmployee->display_name)
            ->assertJsonPath('data.project.managers.0.display_name', $this->managerEmployee->display_name);
    }

    // ---------------------------------------------------------------------
    // Validation
    // ---------------------------------------------------------------------

    public function test_store_requires_title_and_project(): void
    {
        $this->as($this->admin)
            ->postJson('/api/v1/tasks', [])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['client_id', 'title', 'project_id', 'assignments']);
    }

    public function test_store_requires_responsible_assignment(): void
    {
        $payload = $this->validTaskPayload($this->managedProject, 'No responsible');
        $payload['assignments'] = [
            [
                'employee_id' => $this->engineerEmployee->id,
                'raci_role' => TaskRaciRole::Consulted->value,
            ],
        ];

        $this->as($this->admin)
            ->postJson('/api/v1/tasks', $payload)
            ->assertStatus(422)
            ->assertJsonValidationErrors('assignments');
    }

    public function test_store_rejects_project_from_different_client(): void
    {
        $payload = $this->validTaskPayload($this->managedProject, 'Wrong client');
        $payload['client_id'] = $this->otherProject->client_id;

        $this->as($this->admin)
            ->postJson('/api/v1/tasks', $payload)
            ->assertStatus(422)
            ->assertJsonValidationErrors('project_id');
    }

    public function test_store_rejects_duplicate_employee_for_same_raci_role(): void
    {
        $payload = $this->validTaskPayload($this->managedProject, 'Duplicate role');
        $payload['assignments'][] = [
            'employee_id' => $this->engineerEmployee->id,
            'raci_role' => TaskRaciRole::Responsible->value,
        ];

        $this->as($this->admin)
            ->postJson('/api/v1/tasks', $payload)
            ->assertStatus(422)
            ->assertJsonValidationErrors('assignments');
    }

    public function test_update_rejects_blank_title(): void
    {
        $task = $this->task($this->admin);
        $this->assign($task, $this->engineerEmployee, TaskRaciRole::Responsible);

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

    /**
     * Counterpart to test_informed_only_task_makes_informed_the_active_stage:
     * the board gates each card's drag on `can_change_status`, and an
     * Informed-only assignee is the active stage, so the card IS draggable.
     * The "Informed must not jump the queue" case — Informed alongside a live
     * Responsible — is asserted in TaskRaciChainTest.
     */
    public function test_list_endpoint_marks_informed_only_task_changeable(): void
    {
        $task = $this->task($this->admin);
        $this->assign($task, $this->engineerEmployee, TaskRaciRole::Informed);

        $this->as($this->engineerUser)
            ->getJson('/api/v1/tasks')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.can_change_status', true)
            ->assertJsonPath('data.0.current_raci_role', 'informed')
            ->assertJsonPath('data.0.my_stage_state', 'active');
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

    public function test_assignee_options_returns_managers_and_engineers_on_visible_tasks(): void
    {
        $task = $this->task($this->admin);
        $this->assign($task, $this->engineerEmployee, TaskRaciRole::Responsible);

        $ids = $this->as($this->engineerUser)
            ->getJson('/api/v1/tasks/assignee-options')
            ->assertStatus(200)
            ->json('data');

        $this->assertContains($this->engineerEmployee->id, collect($ids)->pluck('id')->all());
    }

    public function test_list_defaults_to_due_date_ascending_with_nulls_last(): void
    {
        $late  = $this->task($this->admin, null, ['due_date' => '2026-08-20']);
        $early = $this->task($this->admin, null, ['due_date' => '2026-08-01']);
        $none  = $this->task($this->admin, null, ['due_date' => null]);

        $ids = $this->as($this->admin)
            ->getJson('/api/v1/tasks')
            ->assertStatus(200)
            ->json('data');

        $this->assertSame(
            [$early->id, $late->id, $none->id],
            collect($ids)->pluck('id')->all(),
        );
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
            ->postJson('/api/v1/tasks', array_merge(
                $this->validTaskPayload($this->managedProject, 'Dated task'),
                ['due_date' => '2026-03-15'],
            ))
            ->assertStatus(201)
            ->assertJsonPath('data.due_date', '2026-03-15');
    }

    public function test_create_rejects_invalid_due_date(): void
    {
        $this->as($this->admin)
            ->postJson('/api/v1/tasks', array_merge(
                $this->validTaskPayload($this->managedProject, 'Bad date'),
                ['due_date' => 'not-a-date'],
            ))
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

    /**
     * Filters narrow within `Task::scopeForUser()`'s project scope, they
     * don't widen it — a manager's search still only matches tasks in
     * projects they lead. This used to match both projects under the
     * (now-revoked) admin-equivalence grant.
     */
    public function test_filters_stay_scoped_to_managed_projects_for_a_manager(): void
    {
        // Same search term in both a managed and an unmanaged project.
        $mine = $this->task($this->engineerUser, $this->managedProject, [
            'title' => 'Bridge survey alpha',
        ]);
        $unmanaged = $this->task($this->otherEngineerUser, $this->otherProject, [
            'title' => 'Bridge survey beta',
        ]);

        $response = $this->as($this->managerUser)
            ->getJson('/api/v1/tasks?search=Bridge survey')
            ->assertStatus(200);

        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertEqualsCanonicalizing([$mine->id], $ids);
    }

    public function test_due_from_after_due_to_is_rejected(): void
    {
        $this->as($this->admin)
            ->getJson('/api/v1/tasks?due_from=2026-03-01&due_to=2026-02-01')
            ->assertStatus(422)
            ->assertJsonValidationErrors('due_to');
    }

    public function test_overdue_only_returns_past_due_and_due_today_non_terminal_tasks(): void
    {
        $this->travelTo('2026-08-24');

        $pastDue = $this->task($this->admin, null, ['due_date' => '2026-08-20']);
        $dueToday = $this->task($this->admin, null, ['due_date' => '2026-08-24']);
        $future = $this->task($this->admin, null, ['due_date' => '2026-08-30']);
        $completed = $this->task($this->admin, null, [
            'due_date' => '2026-08-01',
            'task_status_id' => $this->done->id,
        ]);
        $undated = $this->task($this->admin, null, ['due_date' => null]);

        $ids = collect(
            $this->as($this->admin)
                ->getJson('/api/v1/tasks?overdue=only')
                ->assertStatus(200)
                ->json('data'),
        )->pluck('id')->all();

        $this->assertContains($pastDue->id, $ids);
        $this->assertContains($dueToday->id, $ids);
        $this->assertNotContains($future->id, $ids);
        $this->assertNotContains($completed->id, $ids);
        $this->assertNotContains($undated->id, $ids);

        $this->travelBack();
    }

    public function test_overdue_only_omits_tasks_whose_status_hides_the_badge(): void
    {
        $this->travelTo('2026-08-24');

        $onHold = TaskStatus::factory()->create([
            'name' => 'On Hold',
            'is_terminal' => false,
            'shows_overdue_badge' => false,
        ]);

        $visible = $this->task($this->admin, null, ['due_date' => '2026-08-20']);
        $hidden = $this->task($this->admin, null, [
            'due_date' => '2026-08-20',
            'task_status_id' => $onHold->id,
        ]);

        $ids = collect(
            $this->as($this->admin)
                ->getJson('/api/v1/tasks?overdue=only')
                ->assertStatus(200)
                ->json('data'),
        )->pluck('id')->all();

        $this->assertContains($visible->id, $ids);
        $this->assertNotContains($hidden->id, $ids);

        $this->travelBack();
    }

    public function test_overdue_only_includes_terminal_tasks_when_the_status_shows_the_badge(): void
    {
        $this->travelTo('2026-08-24');

        $this->done->forceFill(['shows_overdue_badge' => true])->save();

        $completed = $this->task($this->admin, null, [
            'due_date' => '2026-08-01',
            'task_status_id' => $this->done->id,
        ]);

        $ids = collect(
            $this->as($this->admin)
                ->getJson('/api/v1/tasks?overdue=only')
                ->assertStatus(200)
                ->json('data'),
        )->pluck('id')->all();

        $this->assertContains($completed->id, $ids);

        $this->travelBack();
    }

    public function test_overdue_exclude_omits_past_due_and_due_today_open_tasks(): void
    {
        $this->travelTo('2026-08-24');

        $pastDue = $this->task($this->admin, null, ['due_date' => '2026-08-20']);
        $future = $this->task($this->admin, null, ['due_date' => '2026-08-30']);
        $completed = $this->task($this->admin, null, [
            'due_date' => '2026-08-01',
            'task_status_id' => $this->done->id,
        ]);

        $ids = collect(
            $this->as($this->admin)
                ->getJson('/api/v1/tasks?overdue=exclude')
                ->assertStatus(200)
                ->json('data'),
        )->pluck('id')->all();

        $this->assertContains($future->id, $ids);
        $this->assertContains($completed->id, $ids);
        $this->assertNotContains($pastDue->id, $ids);

        $this->travelBack();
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

    // ---------------------------------------------------------------------
    // Managers as task assignees — the point of widening the roster picker
    // ---------------------------------------------------------------------

    /**
     * End-to-end proof of the workflow the "Assigned team" picker exists for:
     * a manager staffs themselves and a peer manager onto their project, and
     * both then become valid RACI assignees on that project's tasks.
     *
     * The roster is the only gate — `TaskService::syncAssignments` checks
     * `project_employee` membership and applies no role rule — so the first
     * leg asserts the rejection *before* staffing, to prove the second leg
     * passes because of the roster change and not because assignment is
     * unguarded.
     *
     * Every request here acts as the same manager: the JWT guard caches the
     * first authenticated user for the whole test method, so switching actors
     * mid-method would silently run later requests as the first one.
     */
    public function test_manager_can_assign_themselves_and_a_peer_manager_once_rostered(): void
    {
        $peerManagerEmployee = Employee::factory()->create([
            'user_id' => $this->makeUser('manager')->id,
        ]);

        // Before staffing: neither manager is on the roster, so the assignment
        // is refused even though the actor manages the project.
        $this->as($this->managerUser)
            ->postJson('/api/v1/tasks', $this->validTaskPayload(
                $this->managedProject,
                'Refused before staffing',
                $this->managerEmployee,
            ))
            ->assertStatus(422);

        $this->assertDatabaseMissing('tasks', ['title' => 'Refused before staffing']);

        // Staff both managers alongside the existing engineer.
        $this->as($this->managerUser)
            ->putJson("/api/v1/projects/{$this->managedProject->id}/members", [
                'employee_ids' => [
                    $this->engineerEmployee->id,
                    $this->managerEmployee->id,
                    $peerManagerEmployee->id,
                ],
            ])
            ->assertStatus(200);

        // After staffing: both managers are accepted as RACI assignees.
        $taskId = $this->as($this->managerUser)
            ->postJson('/api/v1/tasks', array_merge(
                $this->validTaskPayload($this->managedProject, 'Owned by managers'),
                [
                    'assignments' => [
                        [
                            'employee_id' => $this->managerEmployee->id,
                            'raci_role' => TaskRaciRole::Responsible->value,
                        ],
                        [
                            'employee_id' => $peerManagerEmployee->id,
                            'raci_role' => TaskRaciRole::Accountable->value,
                        ],
                    ],
                ],
            ))
            ->assertStatus(201)
            ->json('data.id');

        $this->assertDatabaseHas('task_assignments', [
            'task_id' => $taskId,
            'employee_id' => $this->managerEmployee->id,
            'raci_role' => TaskRaciRole::Responsible->value,
        ]);
        $this->assertDatabaseHas('task_assignments', [
            'task_id' => $taskId,
            'employee_id' => $peerManagerEmployee->id,
            'raci_role' => TaskRaciRole::Accountable->value,
        ]);
    }
}
