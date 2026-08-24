<?php

namespace Tests\Feature\Task;

use App\Enums\TaskRaciRole;
use App\Models\Employee;
use App\Models\Project;
use App\Models\Task;
use App\Models\TaskStatus;
use App\Models\User;
use App\Notifications\TaskAssignedNotification;
use App\Notifications\TaskChainCompletedNotification;
use App\Notifications\TaskHandedOffNotification;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * The sequential RACI chain: Responsible -> Accountable -> Consulted ->
 * Informed, skipping roles nobody holds.
 *
 * Tasks are built through the API wherever the chain's *starting* state is
 * under test, so the chain initialises exactly the way production does. Tests
 * that only care about a mid-chain transition build the rows directly, which
 * exercises the lazy `activeRole()` fallback for assignment rows written
 * outside TaskService (seeders, fixtures, pre-backfill data).
 */
class TaskRaciChainTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $secondAdmin;
    private User $managerUser;
    private Employee $managerEmployee;
    private User $otherManagerUser;
    private Employee $otherManagerEmployee;

    /** @var array<string, User> */
    private array $engineers = [];

    /** @var array<string, Employee> */
    private array $employees = [];

    private Project $project;
    private TaskStatus $todo;
    private TaskStatus $inProgress;
    private TaskStatus $done;

    protected function setUp(): void
    {
        parent::setUp();

        Notification::fake();
        $this->seed(FeatureFlagSeeder::class);

        $this->admin       = $this->makeUser('admin');
        $this->secondAdmin = $this->makeUser('admin');

        $this->managerUser     = $this->makeUser('manager');
        $this->managerEmployee = Employee::factory()->create(['user_id' => $this->managerUser->id]);

        $this->otherManagerUser     = $this->makeUser('manager');
        $this->otherManagerEmployee = Employee::factory()->create(['user_id' => $this->otherManagerUser->id]);

        // Four engineers, one per RACI role, plus a spare co-holder.
        foreach (['r', 'a', 'c', 'i', 'r2'] as $slot) {
            $user = $this->makeUser('user');
            $this->engineers[$slot] = $user;
            $this->employees[$slot] = Employee::factory()->create(['user_id' => $user->id]);
        }

        // Requirement flags off: these tests are about the chain, not about
        // TaskStatusRequirementValidator (which has its own suite).
        $this->todo = TaskStatus::factory()->default()->create([
            'name' => 'To Do', 'order' => 1, 'requires_responsible' => false,
        ]);
        $this->inProgress = TaskStatus::factory()->create([
            'name' => 'In Progress', 'order' => 2, 'requires_responsible' => false,
        ]);
        $this->done = TaskStatus::factory()->terminal()->create([
            'name' => 'Done', 'order' => 3, 'requires_responsible' => false,
        ]);

        $this->project = Project::factory()->create([
            'project_manager_id' => $this->managerEmployee->id,
        ]);
        $this->project->managers()->syncWithoutDetaching([$this->managerEmployee->id]);

        foreach ($this->employees as $employee) {
            $this->project->employees()->attach($employee->id, [
                'role' => 'member', 'assigned_at' => now()->toDateString(),
            ]);
        }
        $this->project->employees()->attach($this->managerEmployee->id, [
            'role' => 'member', 'assigned_at' => now()->toDateString(),
        ]);
    }

    // ------------------------------------------------------------- helpers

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
        // Chain tests hand a task between several people inside one test, and
        // both the JWT guard and the tymon singleton cache the resolved user
        // for the lifetime of the booted app. Without these two resets, every
        // actor after the first would silently still be the first one.
        app('auth')->forgetGuards();
        app('tymon.jwt')->unsetToken();

        return $this->withHeaders(['Authorization' => 'Bearer '.JWTAuth::fromUser($user)]);
    }

    /**
     * Create a task through the API with the given RACI slots.
     *
     * @param  array<string, string|list<string>>  $raci  role => employee slot(s)
     */
    private function createTask(array $raci, ?User $creator = null): Task
    {
        $assignments = [];
        foreach ($raci as $role => $slots) {
            foreach ((array) $slots as $slot) {
                $assignments[] = [
                    'employee_id' => $this->employees[$slot]->id,
                    'raci_role'   => $role,
                ];
            }
        }

        $response = $this->as($creator ?? $this->admin)->postJson('/api/v1/tasks', [
            'client_id'   => $this->project->client_id,
            'project_id'  => $this->project->id,
            'title'       => 'Chained task',
            'assignments' => $assignments,
        ]);

        $response->assertStatus(201);

        return Task::findOrFail($response->json('data.id'));
    }

    /** Move a task's status as a given user. */
    private function move(User $actor, Task $task, TaskStatus $status): \Illuminate\Testing\TestResponse
    {
        return $this->as($actor)->patchJson("/api/v1/tasks/{$task->id}/status", [
            'task_status_id' => $status->id,
        ]);
    }

    private function assertNotifiedOnce(User $user, string $notification): void
    {
        Notification::assertSentToTimes($user, $notification, 1);
    }

    // ------------------------------------------------------- chain start

    public function test_create_with_full_raci_notifies_only_the_responsible(): void
    {
        $this->createTask(['responsible' => 'r', 'accountable' => 'a', 'consulted' => 'c', 'informed' => 'i']);

        $this->assertNotifiedOnce($this->engineers['r'], TaskAssignedNotification::class);

        foreach (['a', 'c', 'i'] as $slot) {
            Notification::assertNothingSentTo($this->engineers[$slot]);
        }
    }

    public function test_create_points_the_chain_at_the_first_populated_role(): void
    {
        $task = $this->createTask(['accountable' => 'a', 'informed' => 'i']);

        // No Responsible: the chain starts at Accountable, not at nothing.
        $this->assertSame(TaskRaciRole::Accountable, $task->fresh()->current_raci_role);
        $this->assertNotifiedOnce($this->engineers['a'], TaskAssignedNotification::class);
    }

    public function test_create_with_no_assignments_leaves_the_chain_inert(): void
    {
        $response = $this->as($this->admin)->postJson('/api/v1/tasks', [
            'client_id'   => $this->project->client_id,
            'project_id'  => $this->project->id,
            'title'       => 'Unassigned',
            'assignments' => [],
        ]);

        $response->assertStatus(201)->assertJsonPath('data.current_raci_role', null);

        $task = Task::findOrFail($response->json('data.id'));
        $this->assertNull($task->current_raci_role);
        $this->assertNull($task->chain_completed_at);
        Notification::assertNothingSent();
    }

    public function test_creator_who_is_also_responsible_is_not_notified_of_their_own_task(): void
    {
        // The manager creates a task and puts themselves on the hook for it.
        $this->as($this->managerUser)->postJson('/api/v1/tasks', [
            'client_id'   => $this->project->client_id,
            'project_id'  => $this->project->id,
            'title'       => 'Self-assigned',
            'assignments' => [[
                'employee_id' => $this->managerEmployee->id,
                'raci_role'   => TaskRaciRole::Responsible->value,
            ]],
        ])->assertStatus(201);

        Notification::assertNothingSentTo($this->managerUser);
    }

    // ------------------------------------------------------------ advance

    public function test_responsible_completing_hands_off_to_accountable_and_resets_to_todo(): void
    {
        $task = $this->createTask(['responsible' => 'r', 'accountable' => 'a']);

        $this->move($this->engineers['r'], $task, $this->done)->assertStatus(200);

        $task->refresh();
        $this->assertSame(TaskRaciRole::Accountable, $task->current_raci_role);
        // Back to To Do for the person it just landed on...
        $this->assertSame($this->todo->id, $task->task_status_id);
        // ...but not finished.
        $this->assertNull($task->chain_completed_at);

        $this->assertNotifiedOnce($this->engineers['a'], TaskHandedOffNotification::class);
    }

    public function test_handoff_notifies_only_the_next_role(): void
    {
        $task = $this->createTask(['responsible' => 'r', 'accountable' => 'a', 'consulted' => 'c']);

        $this->move($this->engineers['r'], $task, $this->done)->assertStatus(200);

        $this->assertNotifiedOnce($this->engineers['a'], TaskHandedOffNotification::class);
        Notification::assertNotSentTo($this->engineers['c'], TaskHandedOffNotification::class);
    }

    public function test_rai_chain_skips_consulted(): void
    {
        $task = $this->createTask(['responsible' => 'r', 'accountable' => 'a', 'informed' => 'i']);

        $this->move($this->engineers['r'], $task, $this->done)->assertStatus(200);
        $this->assertSame(TaskRaciRole::Accountable, $task->fresh()->current_raci_role);

        $this->move($this->engineers['a'], $task, $this->done)->assertStatus(200);

        // Consulted is empty, so the task lands straight on Informed.
        $this->assertSame(TaskRaciRole::Informed, $task->fresh()->current_raci_role);
        $this->assertNotifiedOnce($this->engineers['i'], TaskHandedOffNotification::class);
    }

    public function test_ri_chain_goes_responsible_straight_to_informed(): void
    {
        $task = $this->createTask(['responsible' => 'r', 'informed' => 'i']);

        $this->move($this->engineers['r'], $task, $this->done)->assertStatus(200);

        $this->assertSame(TaskRaciRole::Informed, $task->fresh()->current_raci_role);
        $this->assertNotifiedOnce($this->engineers['i'], TaskHandedOffNotification::class);
    }

    public function test_moving_to_a_non_terminal_status_does_not_advance_the_chain(): void
    {
        $task = $this->createTask(['responsible' => 'r', 'accountable' => 'a']);

        $this->move($this->engineers['r'], $task, $this->inProgress)->assertStatus(200);

        $task->refresh();
        $this->assertSame(TaskRaciRole::Responsible, $task->current_raci_role);
        $this->assertSame($this->inProgress->id, $task->task_status_id);
        Notification::assertNotSentTo($this->engineers['a'], TaskHandedOffNotification::class);
    }

    public function test_handoff_falls_back_to_a_non_terminal_status_when_the_default_is_terminal(): void
    {
        // A misconfigured shop: the default status is also terminal. Landing
        // there would otherwise complete each stage on arrival and run the
        // whole chain in one hop.
        $this->todo->forceFill(['is_terminal' => true])->save();

        $task = $this->createTask(['responsible' => 'r', 'accountable' => 'a']);

        $this->move($this->engineers['r'], $task, $this->done)->assertStatus(200);

        $task->refresh();
        $this->assertSame(TaskRaciRole::Accountable, $task->current_raci_role);
        $this->assertSame($this->inProgress->id, $task->task_status_id);
        $this->assertNull($task->chain_completed_at);
    }

    // ------------------------------------------- multi-holder: ALL complete

    public function test_stage_with_two_holders_does_not_advance_until_both_complete(): void
    {
        $task = $this->createTask(['responsible' => ['r', 'r2'], 'accountable' => 'a']);

        $this->move($this->engineers['r'], $task, $this->done)->assertStatus(200);

        $task->refresh();
        $this->assertSame(TaskRaciRole::Responsible, $task->current_raci_role);
        Notification::assertNotSentTo($this->engineers['a'], TaskHandedOffNotification::class);
    }

    public function test_partial_stage_completion_leaves_the_task_status_untouched(): void
    {
        $task = $this->createTask(['responsible' => ['r', 'r2'], 'accountable' => 'a']);

        $this->move($this->engineers['r'], $task, $this->done)->assertStatus(200);

        // The co-holder must still see it sitting in their To Do — flipping
        // the real status to Done here would hide it from them.
        $this->assertSame($this->todo->id, $task->fresh()->task_status_id);
    }

    public function test_partial_stage_completion_reports_progress_and_the_actors_own_state(): void
    {
        $task = $this->createTask(['responsible' => ['r', 'r2'], 'accountable' => 'a']);

        $this->move($this->engineers['r'], $task, $this->done)
            ->assertStatus(200)
            ->assertJsonPath('data.stage_progress.completed', 1)
            ->assertJsonPath('data.stage_progress.total', 2)
            // Done for me, still open for my co-holder.
            ->assertJsonPath('data.my_stage_state', 'completed')
            ->assertJsonPath('data.viewer_status.id', $this->done->id);
    }

    public function test_the_second_holder_completing_advances_the_chain(): void
    {
        $task = $this->createTask(['responsible' => ['r', 'r2'], 'accountable' => 'a']);

        $this->move($this->engineers['r'], $task, $this->done)->assertStatus(200);
        $this->move($this->engineers['r2'], $task, $this->done)->assertStatus(200);

        $this->assertSame(TaskRaciRole::Accountable, $task->fresh()->current_raci_role);
        $this->assertNotifiedOnce($this->engineers['a'], TaskHandedOffNotification::class);
    }

    public function test_admin_force_completes_the_whole_stage_in_one_call(): void
    {
        $task = $this->createTask(['responsible' => ['r', 'r2'], 'accountable' => 'a']);

        // An admin closing a stage must not have to impersonate each holder.
        $this->move($this->admin, $task, $this->done)->assertStatus(200);

        $this->assertSame(TaskRaciRole::Accountable, $task->fresh()->current_raci_role);
        $this->assertSame(2, $task->assignments()
            ->where('raci_role', TaskRaciRole::Responsible->value)
            ->whereNotNull('completed_at')
            ->count());
    }

    // ------------------------------------------------------------- policy

    public function test_engineer_at_a_later_stage_cannot_change_status(): void
    {
        $task = $this->createTask(['responsible' => 'r', 'accountable' => 'a']);

        $this->move($this->engineers['a'], $task, $this->done)->assertStatus(403);
    }

    public function test_engineer_at_an_earlier_completed_stage_cannot_change_status(): void
    {
        $task = $this->createTask(['responsible' => 'r', 'accountable' => 'a']);
        $this->move($this->engineers['r'], $task, $this->done)->assertStatus(200);

        // Responsible has signed off; the task is Accountable's now.
        $this->move($this->engineers['r'], $task, $this->inProgress)->assertStatus(403);
    }

    public function test_informed_holder_cannot_change_status_while_responsible_is_active(): void
    {
        $task = $this->createTask(['responsible' => 'r', 'informed' => 'i']);

        $this->move($this->engineers['i'], $task, $this->done)->assertStatus(403);
    }

    public function test_informed_holder_can_close_the_chain_when_informed_is_active(): void
    {
        $task = $this->createTask(['responsible' => 'r', 'informed' => 'i']);
        $this->move($this->engineers['r'], $task, $this->done)->assertStatus(200);

        $this->move($this->engineers['i'], $task, $this->done)->assertStatus(200);

        $this->assertNotNull($task->fresh()->chain_completed_at);
    }

    public function test_project_manager_can_change_status_at_any_stage(): void
    {
        $task = $this->createTask(['responsible' => 'r', 'accountable' => 'a']);

        $this->move($this->managerUser, $task, $this->inProgress)->assertStatus(200);
    }

    public function test_a_manager_who_does_not_lead_the_project_cannot_change_status(): void
    {
        $task = $this->createTask(['responsible' => 'r', 'accountable' => 'a']);

        $this->move($this->otherManagerUser, $task, $this->inProgress)->assertStatus(403);
    }

    public function test_creator_who_holds_no_active_role_cannot_short_circuit_the_chain(): void
    {
        // The engineer raises the task, then hands the work to other people.
        $task = $this->createTask(
            ['responsible' => 'r', 'accountable' => 'a'],
            $this->engineers['c'],
        );

        $this->move($this->engineers['c'], $task, $this->done)->assertStatus(403);
    }

    // ---------------------------------------------------------- chain end

    public function test_chain_end_notifies_every_admin_and_the_reporter(): void
    {
        // Reported by the manager so the reporter is distinct from the admins.
        $task = $this->createTask(['responsible' => 'r'], $this->managerUser);

        $this->move($this->engineers['r'], $task, $this->done)->assertStatus(200);

        $this->assertNotifiedOnce($this->admin, TaskChainCompletedNotification::class);
        $this->assertNotifiedOnce($this->secondAdmin, TaskChainCompletedNotification::class);
        $this->assertNotifiedOnce($this->managerUser, TaskChainCompletedNotification::class);
    }

    public function test_chain_end_does_not_notify_the_actor(): void
    {
        $task = $this->createTask(['responsible' => 'r'], $this->managerUser);

        $this->move($this->engineers['r'], $task, $this->done)->assertStatus(200);

        Notification::assertNotSentTo($this->engineers['r'], TaskChainCompletedNotification::class);
    }

    public function test_chain_end_clears_the_active_role_and_sets_the_targeted_terminal_status(): void
    {
        $secondTerminal = TaskStatus::factory()->terminal()->create([
            'name' => 'Cancelled', 'order' => 4, 'requires_responsible' => false,
        ]);

        $task = $this->createTask(['responsible' => 'r']);

        $this->move($this->engineers['r'], $task, $secondTerminal)->assertStatus(200);

        $task->refresh();
        $this->assertNull($task->current_raci_role);
        $this->assertNotNull($task->chain_completed_at);
        // The terminal status the actor actually chose, not just any terminal one.
        $this->assertSame($secondTerminal->id, $task->task_status_id);
    }

    public function test_chain_completed_notification_is_not_sent_twice(): void
    {
        $task = $this->createTask(['responsible' => 'r'], $this->managerUser);

        $this->move($this->engineers['r'], $task, $this->done)->assertStatus(200);
        // A retried PATCH lands on a finished chain; the de-dup guard holds.
        $this->move($this->admin, $task, $this->done)->assertStatus(200);

        Notification::assertSentToTimes($this->secondAdmin, TaskChainCompletedNotification::class, 1);
    }

    public function test_chain_inert_task_reaching_terminal_sends_no_chain_completed_notification(): void
    {
        $task = Task::factory()->create([
            'project_id'       => $this->project->id,
            'task_status_id'   => $this->todo->id,
            'reporter_user_id' => $this->admin->id,
        ]);

        $this->move($this->admin, $task, $this->done)->assertStatus(200);

        $this->assertSame($this->done->id, $task->fresh()->task_status_id);
        Notification::assertNothingSent();
    }

    // ------------------------------------------------------------- reopen

    public function test_holder_moving_back_clears_only_their_own_completion(): void
    {
        $task = $this->createTask(['responsible' => ['r', 'r2'], 'accountable' => 'a']);

        $this->move($this->engineers['r'], $task, $this->done)->assertStatus(200);
        $this->move($this->engineers['r'], $task, $this->inProgress)->assertStatus(200);

        $this->assertSame(0, $task->assignments()
            ->where('raci_role', TaskRaciRole::Responsible->value)
            ->whereNotNull('completed_at')
            ->count());
    }

    public function test_admin_moving_back_clears_the_whole_stage(): void
    {
        $task = $this->createTask(['responsible' => ['r', 'r2'], 'accountable' => 'a']);

        $this->move($this->engineers['r'], $task, $this->done)->assertStatus(200);
        $this->move($this->admin, $task, $this->inProgress)->assertStatus(200);

        $this->assertSame(0, $task->assignments()
            ->where('raci_role', TaskRaciRole::Responsible->value)
            ->whereNotNull('completed_at')
            ->count());
    }

    public function test_admin_reopening_a_finished_chain_resumes_at_the_last_role(): void
    {
        $task = $this->createTask(['responsible' => 'r', 'accountable' => 'a']);
        $this->move($this->engineers['r'], $task, $this->done)->assertStatus(200);
        $this->move($this->engineers['a'], $task, $this->done)->assertStatus(200);
        $this->assertNotNull($task->fresh()->chain_completed_at);

        $this->move($this->admin, $task, $this->inProgress)->assertStatus(200);

        $task->refresh();
        // Resumes where it ended, not rewound to the top of the chain.
        $this->assertSame(TaskRaciRole::Accountable, $task->current_raci_role);
        $this->assertNull($task->chain_completed_at);
    }

    // ---------------------------------------------------------- dual role

    public function test_completing_the_first_of_two_held_roles_does_not_stamp_the_second(): void
    {
        // One person is both Responsible and Consulted on the same task.
        $task = $this->createTask(['responsible' => 'r', 'accountable' => 'a', 'consulted' => 'r']);

        $this->move($this->engineers['r'], $task, $this->done)->assertStatus(200);

        $this->assertNotNull($task->assignments()
            ->where('employee_id', $this->employees['r']->id)
            ->where('raci_role', TaskRaciRole::Responsible->value)
            ->value('completed_at'));

        $this->assertNull($task->assignments()
            ->where('employee_id', $this->employees['r']->id)
            ->where('raci_role', TaskRaciRole::Consulted->value)
            ->value('completed_at'));
    }

    public function test_dual_role_holder_is_notified_again_when_their_second_role_becomes_active(): void
    {
        $task = $this->createTask(['responsible' => 'r', 'accountable' => 'a', 'consulted' => 'r']);

        $this->move($this->engineers['r'], $task, $this->done)->assertStatus(200);
        $this->move($this->engineers['a'], $task, $this->done)->assertStatus(200);

        $this->assertSame(TaskRaciRole::Consulted, $task->fresh()->current_raci_role);
        $this->assertNotifiedOnce($this->engineers['r'], TaskHandedOffNotification::class);
    }

    // ------------------------------------------------ upsert and reconcile

    public function test_editing_assignments_preserves_completed_at_for_untouched_rows(): void
    {
        $task = $this->createTask(['responsible' => ['r', 'r2'], 'accountable' => 'a']);
        $this->move($this->engineers['r'], $task, $this->done)->assertStatus(200);

        $completedRow = $task->assignments()
            ->where('employee_id', $this->employees['r']->id)
            ->firstOrFail();

        // An unrelated edit: add a Consulted, leave everyone else alone.
        $this->as($this->admin)->putJson("/api/v1/tasks/{$task->id}", [
            'assignments' => [
                ['employee_id' => $this->employees['r']->id,  'raci_role' => 'responsible'],
                ['employee_id' => $this->employees['r2']->id, 'raci_role' => 'responsible'],
                ['employee_id' => $this->employees['a']->id,  'raci_role' => 'accountable'],
                ['employee_id' => $this->employees['c']->id,  'raci_role' => 'consulted'],
            ],
        ])->assertStatus(200);

        $after = $task->assignments()
            ->where('employee_id', $this->employees['r']->id)
            ->firstOrFail();

        $this->assertNotNull($after->completed_at, 'the sign-off survived an unrelated edit');
        $this->assertSame($completedRow->id, $after->id, 'and the row was not recreated');
    }

    public function test_adding_an_assignee_to_an_already_passed_role_marks_them_complete(): void
    {
        $task = $this->createTask(['responsible' => 'r', 'accountable' => 'a']);
        $this->move($this->engineers['r'], $task, $this->done)->assertStatus(200);

        // Responsible is behind us now. A new Responsible must not be able to
        // deadlock a later reopen by sitting there permanently unfinished.
        $this->as($this->admin)->putJson("/api/v1/tasks/{$task->id}", [
            'assignments' => [
                ['employee_id' => $this->employees['r']->id,  'raci_role' => 'responsible'],
                ['employee_id' => $this->employees['r2']->id, 'raci_role' => 'responsible'],
                ['employee_id' => $this->employees['a']->id,  'raci_role' => 'accountable'],
            ],
        ])->assertStatus(200);

        $this->assertNotNull($task->assignments()
            ->where('employee_id', $this->employees['r2']->id)
            ->value('completed_at'));
    }

    public function test_adding_an_assignee_to_the_active_role_notifies_only_them(): void
    {
        $task = $this->createTask(['responsible' => 'r', 'accountable' => 'a']);
        Notification::fake(); // reset: ignore the create-time notification

        $this->as($this->admin)->putJson("/api/v1/tasks/{$task->id}", [
            'assignments' => [
                ['employee_id' => $this->employees['r']->id,  'raci_role' => 'responsible'],
                ['employee_id' => $this->employees['r2']->id, 'raci_role' => 'responsible'],
                ['employee_id' => $this->employees['a']->id,  'raci_role' => 'accountable'],
            ],
        ])->assertStatus(200);

        $this->assertNotifiedOnce($this->engineers['r2'], TaskAssignedNotification::class);
        Notification::assertNothingSentTo($this->engineers['r']);
        Notification::assertNothingSentTo($this->engineers['a']);
    }

    public function test_editing_a_task_no_longer_renotifies_every_assignee(): void
    {
        $task = $this->createTask(['responsible' => 'r', 'accountable' => 'a', 'consulted' => 'c']);
        Notification::fake();

        // Same RACI, different title — nobody moved, so nobody is told.
        $this->as($this->admin)->putJson("/api/v1/tasks/{$task->id}", [
            'title'       => 'Renamed',
            'assignments' => [
                ['employee_id' => $this->employees['r']->id, 'raci_role' => 'responsible'],
                ['employee_id' => $this->employees['a']->id, 'raci_role' => 'accountable'],
                ['employee_id' => $this->employees['c']->id, 'raci_role' => 'consulted'],
            ],
        ])->assertStatus(200);

        Notification::assertNothingSent();
    }

    public function test_removing_every_holder_of_the_active_role_slides_the_chain_forward(): void
    {
        $task = $this->createTask(['responsible' => 'r', 'accountable' => 'a']);

        $this->as($this->admin)->putJson("/api/v1/tasks/{$task->id}", [
            'assignments' => [
                ['employee_id' => $this->employees['a']->id, 'raci_role' => 'accountable'],
            ],
        ])->assertStatus(200);

        $this->assertSame(TaskRaciRole::Accountable, $task->fresh()->current_raci_role);
    }

    public function test_removing_the_only_incomplete_holder_advances_the_stage(): void
    {
        $task = $this->createTask(['responsible' => ['r', 'r2'], 'accountable' => 'a']);
        $this->move($this->engineers['r'], $task, $this->done)->assertStatus(200);

        // r2 was the only one still outstanding; dropping them completes the
        // stage by omission rather than stalling it forever.
        $this->as($this->admin)->putJson("/api/v1/tasks/{$task->id}", [
            'assignments' => [
                ['employee_id' => $this->employees['r']->id, 'raci_role' => 'responsible'],
                ['employee_id' => $this->employees['a']->id, 'raci_role' => 'accountable'],
            ],
        ])->assertStatus(200);

        $this->assertSame(TaskRaciRole::Accountable, $task->fresh()->current_raci_role);
    }

    // -------------------------------------------------- degenerate holders

    public function test_a_stage_whose_holders_have_no_user_account_is_skipped(): void
    {
        $orphan = Employee::factory()->create(['user_id' => null]);
        $this->project->employees()->attach($orphan->id, [
            'role' => 'member', 'assigned_at' => now()->toDateString(),
        ]);

        $task = $this->createTask(['responsible' => 'r']);
        $task->assignments()->create([
            'employee_id' => $orphan->id,
            'raci_role'   => TaskRaciRole::Accountable->value,
        ]);
        $task->assignments()->create([
            'employee_id' => $this->employees['i']->id,
            'raci_role'   => TaskRaciRole::Informed->value,
        ]);

        $this->move($this->engineers['r'], $task, $this->done)->assertStatus(200);

        // Accountable has nobody who can log in, so the chain walks past it
        // rather than deadlocking on a stage that can never act.
        $this->assertSame(TaskRaciRole::Informed, $task->fresh()->current_raci_role);
        $this->assertNotifiedOnce($this->engineers['i'], TaskHandedOffNotification::class);
    }

    public function test_stage_progress_ignores_holders_without_a_user_account(): void
    {
        $orphan = Employee::factory()->create(['user_id' => null]);
        $this->project->employees()->attach($orphan->id, [
            'role' => 'member', 'assigned_at' => now()->toDateString(),
        ]);

        $task = $this->createTask(['responsible' => 'r']);
        $task->assignments()->create([
            'employee_id' => $orphan->id,
            'raci_role'   => TaskRaciRole::Responsible->value,
        ]);

        $this->as($this->engineers['r'])->getJson("/api/v1/tasks/{$task->id}")
            ->assertStatus(200)
            // Two Responsibles on paper; only one of them can act.
            ->assertJsonPath('data.stage_progress.total', 1);
    }
}
