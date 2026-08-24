<?php

namespace Tests\Feature\Timesheets;

use App\Enums\TimesheetStatus;
use App\Models\Employee;
use App\Models\Project;
use App\Models\Timesheet;
use App\Models\TimesheetEntry;
use App\Models\User;
use App\Notifications\TimesheetApprovedNotification;
use App\Notifications\TimesheetRejectedNotification;
use App\Notifications\TimesheetSubmittedNotification;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Timesheet review notifications.
 *
 * Submitting a week tells the employee's reviewers (the PMs of projects they
 * are staffed on, plus active admins); approving or rejecting tells the
 * employee back. The audience comes from ManagerScopeService::reviewersFor,
 * the same definition leave review uses — so a manager who cannot open the
 * sheet in their own queue is never asked to review it.
 */
class TimesheetNotificationTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $secondAdmin;
    private User $managerUser;
    private Employee $managerEmployee;
    private User $otherManagerUser;
    private Employee $otherManagerEmployee;
    private User $engineerUser;
    private Employee $engineerEmployee;

    private Project $managedProject;

    protected function setUp(): void
    {
        parent::setUp();

        Notification::fake();
        $this->seed(FeatureFlagSeeder::class);

        $this->admin       = $this->makeUser('admin');
        $this->secondAdmin = $this->makeUser('admin');

        $this->managerUser     = $this->makeUser('manager');
        $this->managerEmployee = Employee::factory()->create(['user_id' => $this->managerUser->id]);

        // A manager who leads a DIFFERENT project — must never be pulled in.
        $this->otherManagerUser     = $this->makeUser('manager');
        $this->otherManagerEmployee = Employee::factory()->create(['user_id' => $this->otherManagerUser->id]);

        $this->engineerUser     = $this->makeUser('user');
        $this->engineerEmployee = Employee::factory()->create(['user_id' => $this->engineerUser->id]);

        $this->managedProject = Project::factory()->create([
            'project_manager_id' => $this->managerEmployee->id,
        ]);
        $this->managedProject->managers()->attach($this->managerEmployee->id);
        $this->managedProject->employees()->attach($this->engineerEmployee->id, [
            'role' => 'member', 'assigned_at' => now()->toDateString(),
        ]);

        $otherProject = Project::factory()->create([
            'project_manager_id' => $this->otherManagerEmployee->id,
        ]);
        $otherProject->managers()->attach($this->otherManagerEmployee->id);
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
        // Both the JWT guard and the tymon singleton cache the resolved user
        // for the life of the booted app; these tests switch actor mid-test.
        app('auth')->forgetGuards();
        app('tymon.jwt')->unsetToken();

        return $this->withHeaders(['Authorization' => 'Bearer '.JWTAuth::fromUser($user)]);
    }

    private function timesheet(
        Employee $employee,
        TimesheetStatus $status = TimesheetStatus::Draft,
        ?Project $project = null,
    ): Timesheet {
        $week = \Carbon\Carbon::parse('2026-08-03');

        $ts = Timesheet::create([
            'employee_id'     => $employee->id,
            'week_start_date' => $week->toDateString(),
            'week_end_date'   => $week->copy()->addDays(6)->toDateString(),
            'month'           => (int) $week->format('n'),
            'year'            => (int) $week->format('Y'),
            'status'          => $status->value,
            'total_hours'     => 8.0,
            'total_overtime'  => 0.0,
            'submitted_at'    => $status === TimesheetStatus::Submitted ? now() : null,
        ]);

        TimesheetEntry::create([
            'timesheet_id'   => $ts->id,
            'project_id'     => ($project ?? $this->managedProject)->id,
            'work_date'      => $week->copy()->addDay()->toDateString(),
            'hours'          => 8.0,
            'overtime_hours' => 0.0,
            'is_billable'    => true,
        ]);

        return $ts;
    }

    // ---------------------------------------------------------- submission

    public function test_submitting_notifies_the_project_manager_and_every_admin(): void
    {
        $ts = $this->timesheet($this->engineerEmployee);

        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit")
            ->assertStatus(200);

        Notification::assertSentTo($this->managerUser, TimesheetSubmittedNotification::class);
        Notification::assertSentTo($this->admin, TimesheetSubmittedNotification::class);
        Notification::assertSentTo($this->secondAdmin, TimesheetSubmittedNotification::class);
    }

    public function test_a_manager_who_does_not_lead_the_employees_project_is_not_notified(): void
    {
        $ts = $this->timesheet($this->engineerEmployee);

        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit")
            ->assertStatus(200);

        // Their review queue is reach-scoped and could not open this sheet.
        Notification::assertNothingSentTo($this->otherManagerUser);
    }

    public function test_the_submitter_is_not_asked_to_review_their_own_week(): void
    {
        // A manager files their own timesheet. They are inside their own
        // reviewer set, and must be filtered out of the fan-out.
        $this->managedProject->employees()->attach($this->managerEmployee->id, [
            'role' => 'member', 'assigned_at' => now()->toDateString(),
        ]);

        $ts = $this->timesheet($this->managerEmployee);

        $this->as($this->managerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit")
            ->assertStatus(200);

        Notification::assertNotSentTo($this->managerUser, TimesheetSubmittedNotification::class);
        Notification::assertSentTo($this->admin, TimesheetSubmittedNotification::class);
    }

    public function test_an_employee_on_no_project_still_reaches_the_admins(): void
    {
        $loner = Employee::factory()->create(['user_id' => $this->makeUser('user')->id]);
        $ts    = $this->timesheet($loner);

        $this->as($loner->user)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit")
            ->assertStatus(200);

        // No PM exists for them; the week must not submit into a void.
        Notification::assertSentTo($this->admin, TimesheetSubmittedNotification::class);
    }

    public function test_a_rejected_submission_does_not_notify(): void
    {
        // Guard rails first: an empty or wrongly-statused sheet is refused
        // before anything is sent.
        $ts = $this->timesheet($this->engineerEmployee, TimesheetStatus::Approved);

        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit")
            ->assertStatus(422);

        Notification::assertNothingSent();
    }

    public function test_the_submission_payload_carries_the_week_and_who_filed_it(): void
    {
        $ts = $this->timesheet($this->engineerEmployee);

        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit")
            ->assertStatus(200);

        Notification::assertSentTo(
            $this->managerUser,
            TimesheetSubmittedNotification::class,
            function ($notification) use ($ts) {
                $payload = $notification->toDatabase($this->managerUser);

                $this->assertSame('timesheet_submitted', $payload['kind']);
                $this->assertSame($ts->id, $payload['timesheet_id']);
                $this->assertSame('2026-08-03', $payload['week_start_date']);
                $this->assertSame('2026-08-09', $payload['week_end_date']);
                $this->assertSame(8.0, $payload['total_hours']);
                $this->assertSame($this->engineerEmployee->display_name, $payload['employee_name']);

                return true;
            },
        );
    }

    // ------------------------------------------------------------ approval

    public function test_approving_notifies_the_engineer(): void
    {
        $ts = $this->timesheet($this->engineerEmployee, TimesheetStatus::Submitted);

        $this->as($this->managerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/approve")
            ->assertStatus(200);

        Notification::assertSentTo($this->engineerUser, TimesheetApprovedNotification::class);
    }

    public function test_approving_does_not_notify_the_other_reviewers(): void
    {
        $ts = $this->timesheet($this->engineerEmployee, TimesheetStatus::Submitted);

        $this->as($this->managerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/approve")
            ->assertStatus(200);

        // The decision concerns the sheet's owner, not the rest of the queue.
        Notification::assertNotSentTo($this->admin, TimesheetApprovedNotification::class);
        Notification::assertNotSentTo($this->managerUser, TimesheetApprovedNotification::class);
    }

    public function test_the_approval_payload_names_the_approver_and_carries_no_pay(): void
    {
        $ts = $this->timesheet($this->engineerEmployee, TimesheetStatus::Submitted);

        $this->as($this->managerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/approve")
            ->assertStatus(200);

        Notification::assertSentTo(
            $this->engineerUser,
            TimesheetApprovedNotification::class,
            function ($notification) {
                $payload = $notification->toDatabase($this->engineerUser);

                $this->assertSame('timesheet_approved', $payload['kind']);
                $this->assertSame($this->managerUser->name, $payload['approver_name']);

                // Money never appears anywhere in Time Tracking.
                $keys = implode(' ', array_keys($payload));
                $this->assertStringNotContainsString('salary', $keys);
                $this->assertStringNotContainsString('pay', $keys);
                $this->assertStringNotContainsString('piaster', $keys);

                return true;
            },
        );
    }

    // ----------------------------------------------------------- rejection

    public function test_rejecting_notifies_the_engineer_with_the_reason(): void
    {
        $ts = $this->timesheet($this->engineerEmployee, TimesheetStatus::Submitted);

        $this->as($this->managerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/reject", [
                'reason' => 'Friday is missing.',
            ])
            ->assertStatus(200);

        Notification::assertSentTo(
            $this->engineerUser,
            TimesheetRejectedNotification::class,
            function ($notification) {
                $payload = $notification->toDatabase($this->engineerUser);

                $this->assertSame('timesheet_rejected', $payload['kind']);
                // Being told "rejected" without being told why is useless.
                $this->assertSame('Friday is missing.', $payload['rejection_reason']);
                $this->assertSame($this->managerUser->name, $payload['approver_name']);

                return true;
            },
        );
    }

    public function test_an_admin_rejection_also_reaches_the_engineer(): void
    {
        $ts = $this->timesheet($this->engineerEmployee, TimesheetStatus::Submitted);

        $this->as($this->admin)
            ->postJson("/api/v1/timesheets/{$ts->id}/reject", ['reason' => 'Wrong project.'])
            ->assertStatus(200);

        Notification::assertSentTo($this->engineerUser, TimesheetRejectedNotification::class);
    }

    public function test_a_refused_decision_notifies_nobody(): void
    {
        // Draft, so it cannot be approved — nothing should be sent.
        $ts = $this->timesheet($this->engineerEmployee, TimesheetStatus::Draft);

        $this->as($this->managerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/approve")
            ->assertStatus(422);

        Notification::assertNothingSent();
    }

    public function test_an_employee_without_a_login_is_not_notified(): void
    {
        $orphan = Employee::factory()->create(['user_id' => null]);
        $this->managedProject->employees()->attach($orphan->id, [
            'role' => 'member', 'assigned_at' => now()->toDateString(),
        ]);
        $ts = $this->timesheet($orphan, TimesheetStatus::Submitted);

        // The point is that a user-less employee doesn't blow the request up.
        $this->as($this->managerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/approve")
            ->assertStatus(200);

        Notification::assertNothingSent();
    }
}
