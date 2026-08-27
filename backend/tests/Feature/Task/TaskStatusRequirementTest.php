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

class TaskStatusRequirementTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $engineerUser;
    private Employee $engineerEmployee;
    private Project $project;
    private TaskStatus $todo;

    protected function setUp(): void
    {
        parent::setUp();

        Notification::fake();
        $this->seed(FeatureFlagSeeder::class);

        $this->admin = $this->makeUser('admin');
        $this->engineerUser = $this->makeUser('user');
        $this->engineerEmployee = Employee::factory()->create(['user_id' => $this->engineerUser->id]);

        $this->todo = TaskStatus::factory()->default()->create(['name' => 'To Do']);

        $this->project = Project::factory()->create();
        $this->project->employees()->attach($this->engineerEmployee->id, [
            'role' => 'member',
            'assigned_at' => now()->toDateString(),
        ]);
    }

    private function makeUser(string $role): User
    {
        return User::create([
            'name' => ucfirst($role).'-'.fake()->unique()->userName(),
            'email' => fake()->unique()->safeEmail(),
            'password' => Hash::make('password'),
            'role' => $role,
        ]);
    }

    private function as(User $user): self
    {
        return $this->withHeaders(['Authorization' => 'Bearer '.JWTAuth::fromUser($user)]);
    }

    private function payload(array $overrides = []): array
    {
        return array_merge([
            'client_id' => $this->project->client_id,
            'project_id' => $this->project->id,
            'title' => 'Status-gated task',
            'task_status_id' => $this->todo->id,
            'assignments' => [
                [
                    'employee_id' => $this->engineerEmployee->id,
                    'raci_role' => TaskRaciRole::Responsible->value,
                ],
            ],
        ], $overrides);
    }

    public function test_list_includes_requirement_flags(): void
    {
        $this->as($this->admin)
            ->getJson('/api/v1/task-statuses')
            ->assertOk()
            ->assertJsonStructure([
                'data' => [[
                    'id',
                    'name',
                    'requires_responsible',
                    'requires_accountable',
                    'requires_consulted',
                    'requires_informed',
                    'requires_due_date',
                    'shows_overdue_badge',
                ]],
            ]);
    }

    public function test_admin_can_set_requirement_flags_on_a_status(): void
    {
        $this->as($this->admin)
            ->postJson('/api/v1/admin/task-statuses', [
                'name' => 'Needs owner',
                'color' => '#123abc',
                'requires_responsible' => true,
                'requires_accountable' => true,
                'requires_consulted' => false,
                'requires_informed' => true,
                'requires_due_date' => true,
            ])
            ->assertCreated()
            ->assertJsonPath('data.requires_responsible', true)
            ->assertJsonPath('data.requires_accountable', true)
            ->assertJsonPath('data.requires_consulted', false)
            ->assertJsonPath('data.requires_informed', true)
            ->assertJsonPath('data.requires_due_date', true)
            ->assertJsonPath('data.shows_overdue_badge', true);

        $this->as($this->admin)
            ->putJson("/api/v1/admin/task-statuses/{$this->todo->id}", [
                'requires_responsible' => false,
                'requires_due_date' => true,
            ])
            ->assertOk()
            ->assertJsonPath('data.requires_responsible', false)
            ->assertJsonPath('data.requires_due_date', true);
    }

    public function test_admin_can_toggle_shows_overdue_badge(): void
    {
        $this->as($this->admin)
            ->putJson("/api/v1/admin/task-statuses/{$this->todo->id}", [
                'shows_overdue_badge' => false,
            ])
            ->assertOk()
            ->assertJsonPath('data.shows_overdue_badge', false);

        $this->as($this->admin)
            ->putJson("/api/v1/admin/task-statuses/{$this->todo->id}", [
                'shows_overdue_badge' => true,
            ])
            ->assertOk()
            ->assertJsonPath('data.shows_overdue_badge', true);
    }

    public function test_store_allows_missing_responsible_when_status_does_not_require_it(): void
    {
        $open = TaskStatus::factory()->create([
            'name' => 'Open',
            'requires_responsible' => false,
        ]);

        $this->as($this->admin)
            ->postJson('/api/v1/tasks', $this->payload([
                'task_status_id' => $open->id,
                'assignments' => [],
            ]))
            ->assertCreated();
    }

    public function test_store_requires_each_configured_raci_role_and_due_date(): void
    {
        $strict = TaskStatus::factory()->create([
            'name' => 'Strict',
            'requires_responsible' => true,
            'requires_accountable' => true,
            'requires_consulted' => true,
            'requires_informed' => true,
            'requires_due_date' => true,
        ]);

        $this->as($this->admin)
            ->postJson('/api/v1/tasks', $this->payload([
                'task_status_id' => $strict->id,
                'due_date' => null,
                'assignments' => [
                    [
                        'employee_id' => $this->engineerEmployee->id,
                        'raci_role' => TaskRaciRole::Responsible->value,
                    ],
                ],
            ]))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['assignments', 'due_date']);
    }

    public function test_change_status_rejects_when_target_requires_due_date_or_raci(): void
    {
        $needsDue = TaskStatus::factory()->create([
            'name' => 'Scheduled',
            'requires_responsible' => true,
            'requires_due_date' => true,
        ]);

        $task = Task::factory()->create([
            'project_id' => $this->project->id,
            'task_status_id' => $this->todo->id,
            'reporter_user_id' => $this->admin->id,
            'due_date' => null,
        ]);
        $task->assignments()->create([
            'employee_id' => $this->engineerEmployee->id,
            'raci_role' => TaskRaciRole::Responsible->value,
        ]);

        $this->as($this->admin)
            ->patchJson("/api/v1/tasks/{$task->id}/status", ['task_status_id' => $needsDue->id])
            ->assertStatus(422)
            ->assertJsonValidationErrors('due_date');

        $needsAccountable = TaskStatus::factory()->create([
            'name' => 'Owned',
            'requires_responsible' => true,
            'requires_accountable' => true,
        ]);

        $this->as($this->admin)
            ->patchJson("/api/v1/tasks/{$task->id}/status", ['task_status_id' => $needsAccountable->id])
            ->assertStatus(422)
            ->assertJsonValidationErrors('assignments');
    }
}
