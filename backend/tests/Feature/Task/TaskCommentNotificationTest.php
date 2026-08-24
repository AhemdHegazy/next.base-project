<?php

namespace Tests\Feature\Task;

use App\Enums\TaskRaciRole;
use App\Models\Employee;
use App\Models\Project;
use App\Models\Task;
use App\Models\TaskStatus;
use App\Models\User;
use App\Notifications\TaskCommentedNotification;
use App\Notifications\TaskMentionedNotification;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Comment and @mention notifications.
 *
 * The rule under test throughout: a mention REPLACES the plain comment
 * notification for the person mentioned. Nobody is ever told twice about one
 * comment, and the author is never told about their own.
 */
class TaskCommentNotificationTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $reporterUser;
    private Employee $reporterEmployee;
    private User $responsibleUser;
    private Employee $responsibleEmployee;
    private User $informedUser;
    private Employee $informedEmployee;
    private User $outsiderUser;

    private Project $project;
    private Task $task;

    protected function setUp(): void
    {
        parent::setUp();

        Notification::fake();
        $this->seed(FeatureFlagSeeder::class);

        $this->admin = $this->makeUser('admin');

        $this->reporterUser     = $this->makeUser('manager');
        $this->reporterEmployee = Employee::factory()->create(['user_id' => $this->reporterUser->id]);

        $this->responsibleUser     = $this->makeUser('user');
        $this->responsibleEmployee = Employee::factory()->create(['user_id' => $this->responsibleUser->id]);

        $this->informedUser     = $this->makeUser('user');
        $this->informedEmployee = Employee::factory()->create(['user_id' => $this->informedUser->id]);

        $this->outsiderUser = $this->makeUser('user');

        $todo = TaskStatus::factory()->default()->create(['name' => 'To Do', 'requires_responsible' => false]);

        $this->project = Project::factory()->create([
            'project_manager_id' => $this->reporterEmployee->id,
        ]);
        $this->project->managers()->syncWithoutDetaching([$this->reporterEmployee->id]);

        foreach ([$this->reporterEmployee, $this->responsibleEmployee, $this->informedEmployee] as $employee) {
            $this->project->employees()->attach($employee->id, [
                'role' => 'member', 'assigned_at' => now()->toDateString(),
            ]);
        }

        $this->task = Task::factory()->create([
            'project_id'       => $this->project->id,
            'task_status_id'   => $todo->id,
            'reporter_user_id' => $this->reporterUser->id,
        ]);

        $this->task->assignments()->create([
            'employee_id' => $this->responsibleEmployee->id,
            'raci_role'   => TaskRaciRole::Responsible->value,
        ]);
        $this->task->assignments()->create([
            'employee_id' => $this->informedEmployee->id,
            'raci_role'   => TaskRaciRole::Informed->value,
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

    private function as(User $user): self
    {
        app('auth')->forgetGuards();
        app('tymon.jwt')->unsetToken();

        return $this->withHeaders(['Authorization' => 'Bearer '.JWTAuth::fromUser($user)]);
    }

    private function comment(User $author, string $body): \Illuminate\Testing\TestResponse
    {
        return $this->as($author)->postJson("/api/v1/tasks/{$this->task->id}/comments", [
            'comment' => $body,
        ]);
    }

    // ------------------------------------------------------- plain comments

    public function test_a_plain_comment_notifies_every_assignee_and_the_reporter(): void
    {
        $this->comment($this->admin, 'Any progress on this?')->assertStatus(201);

        Notification::assertSentTo($this->responsibleUser, TaskCommentedNotification::class);
        Notification::assertSentTo($this->informedUser, TaskCommentedNotification::class);
        Notification::assertSentTo($this->reporterUser, TaskCommentedNotification::class);
    }

    public function test_the_author_is_never_notified_of_their_own_comment(): void
    {
        $this->comment($this->responsibleUser, 'Working on it.')->assertStatus(201);

        Notification::assertNothingSentTo($this->responsibleUser);
    }

    public function test_people_who_are_not_on_the_task_are_not_notified(): void
    {
        $this->comment($this->admin, 'Any progress?')->assertStatus(201);

        Notification::assertNothingSentTo($this->outsiderUser);
        // The commenting admin holds no RACI role and did not report it.
        Notification::assertNothingSentTo($this->admin);
    }

    public function test_an_assignee_without_a_login_is_never_notified(): void
    {
        $orphan = Employee::factory()->create(['user_id' => null]);
        $this->project->employees()->attach($orphan->id, [
            'role' => 'member', 'assigned_at' => now()->toDateString(),
        ]);
        $this->task->assignments()->create([
            'employee_id' => $orphan->id,
            'raci_role'   => TaskRaciRole::Consulted->value,
        ]);

        // The point is that resolving a user-less employee doesn't blow up.
        $this->comment($this->admin, 'Ping.')->assertStatus(201);

        Notification::assertSentTo($this->responsibleUser, TaskCommentedNotification::class);
    }

    // ------------------------------------------------------------ mentions

    public function test_a_mention_notifies_the_mentioned_person(): void
    {
        $this->comment(
            $this->admin,
            "@[{$this->responsibleUser->name}]({$this->responsibleUser->id}) can you take a look?",
        )->assertStatus(201);

        Notification::assertSentTo($this->responsibleUser, TaskMentionedNotification::class);
    }

    public function test_a_mention_replaces_the_plain_comment_notification(): void
    {
        $this->comment(
            $this->admin,
            "@[{$this->responsibleUser->name}]({$this->responsibleUser->id}) please review",
        )->assertStatus(201);

        // One bell, not two.
        Notification::assertNotSentTo($this->responsibleUser, TaskCommentedNotification::class);
        Notification::assertSentToTimes($this->responsibleUser, TaskMentionedNotification::class, 1);

        // Everyone else still gets the ordinary comment notification.
        Notification::assertSentTo($this->informedUser, TaskCommentedNotification::class);
        Notification::assertNotSentTo($this->informedUser, TaskMentionedNotification::class);
    }

    public function test_mentioning_yourself_notifies_nobody(): void
    {
        $this->comment(
            $this->responsibleUser,
            "@[{$this->responsibleUser->name}]({$this->responsibleUser->id}) note to self",
        )->assertStatus(201);

        Notification::assertNothingSentTo($this->responsibleUser);
    }

    public function test_a_hand_typed_id_for_someone_not_on_the_task_is_dropped(): void
    {
        // Anyone can type a uuid into the textarea; it must not become a way
        // to notify arbitrary accounts.
        $this->comment(
            $this->admin,
            "@[Someone Else]({$this->outsiderUser->id}) hello",
        )->assertStatus(201);

        Notification::assertNotSentTo($this->outsiderUser, TaskMentionedNotification::class);
        Notification::assertNothingSentTo($this->outsiderUser);
    }

    public function test_a_legacy_mention_token_without_an_id_mentions_nobody(): void
    {
        // Comments written before mentions were notifiable carry no id.
        $this->comment($this->admin, "@[{$this->responsibleUser->name}] old style")
            ->assertStatus(201);

        Notification::assertNotSentTo($this->responsibleUser, TaskMentionedNotification::class);
        // They still get the ordinary comment notification.
        Notification::assertSentTo($this->responsibleUser, TaskCommentedNotification::class);
    }

    public function test_several_mentions_in_one_comment_each_notify_once(): void
    {
        $this->comment(
            $this->admin,
            "@[{$this->responsibleUser->name}]({$this->responsibleUser->id}) and ".
            "@[{$this->informedUser->name}]({$this->informedUser->id}) please sync",
        )->assertStatus(201);

        Notification::assertSentToTimes($this->responsibleUser, TaskMentionedNotification::class, 1);
        Notification::assertSentToTimes($this->informedUser, TaskMentionedNotification::class, 1);
        Notification::assertSentTo($this->reporterUser, TaskCommentedNotification::class);
    }

    // -------------------------------------------------------- mentionables

    public function test_the_resource_offers_the_reporter_and_every_assignee_for_mention(): void
    {
        $response = $this->as($this->admin)->getJson("/api/v1/tasks/{$this->task->id}");

        $response->assertStatus(200);

        $ids = collect($response->json('data.mentionables'))->pluck('user_id')->all();

        $this->assertEqualsCanonicalizing([
            $this->reporterUser->id,
            $this->responsibleUser->id,
            $this->informedUser->id,
        ], $ids);
    }

    public function test_mentionables_excludes_employees_without_a_login(): void
    {
        $orphan = Employee::factory()->create(['user_id' => null]);
        $this->project->employees()->attach($orphan->id, [
            'role' => 'member', 'assigned_at' => now()->toDateString(),
        ]);
        $this->task->assignments()->create([
            'employee_id' => $orphan->id,
            'raci_role'   => TaskRaciRole::Consulted->value,
        ]);

        $response = $this->as($this->admin)->getJson("/api/v1/tasks/{$this->task->id}");

        $employeeIds = collect($response->json('data.mentionables'))->pluck('employee_id')->all();

        // Offering someone who can never receive the bell is a dead end.
        $this->assertNotContains($orphan->id, $employeeIds);
    }

    public function test_mentionables_excludes_suspended_users(): void
    {
        $this->informedUser->forceFill(['suspended_at' => now()])->save();

        $response = $this->as($this->admin)->getJson("/api/v1/tasks/{$this->task->id}");

        $ids = collect($response->json('data.mentionables'))->pluck('user_id')->all();

        $this->assertNotContains($this->informedUser->id, $ids);
    }

    public function test_the_notification_payload_carries_the_comment_id_and_a_clean_excerpt(): void
    {
        Notification::fake();

        $this->comment(
            $this->admin,
            "@[{$this->responsibleUser->name}]({$this->responsibleUser->id}) please review this",
        )->assertStatus(201);

        Notification::assertSentTo(
            $this->responsibleUser,
            TaskMentionedNotification::class,
            function ($notification) {
                $payload = $notification->toDatabase($this->responsibleUser);

                // The raw uuid must never leak into the bell text.
                $this->assertStringNotContainsString($this->responsibleUser->id, $payload['comment_excerpt']);
                $this->assertStringContainsString('@'.$this->responsibleUser->name, $payload['comment_excerpt']);
                $this->assertNotEmpty($payload['comment_id']);
                $this->assertSame('task_mentioned', $payload['kind']);
                $this->assertSame($this->admin->name, $payload['author_name']);

                return true;
            },
        );
    }
}
