<?php

namespace Tests\Feature\Leave;

use App\Notifications\LeaveBalanceAdjustedNotification;
use App\Notifications\LeaveRequestApprovedNotification;
use App\Notifications\LeaveRequestCancellationRejectedNotification;
use App\Notifications\LeaveRequestCancellationRequestedNotification;
use App\Notifications\LeaveRequestCancelledNotification;
use App\Notifications\LeaveRequestModificationRequestedNotification;
use App\Notifications\LeaveRequestRejectedNotification;
use App\Notifications\LeaveRequestResubmittedNotification;
use App\Notifications\LeaveRequestSubmittedNotification;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use PHPUnit\Framework\Attributes\DataProvider;

/**
 * Guards *delivery*, which every other leave test is blind to.
 *
 * The rest of the suite calls `Notification::fake()`, and the fake records a
 * notification whether or not a queue worker exists — so the suite stayed
 * green the whole time these notifications were silently piling up in the
 * `jobs` table. `QUEUE_CONNECTION=database` and nothing runs a worker outside
 * `composer dev`, so a queued database-channel notification never arrives.
 *
 * The Task and Timesheet notifications already avoid this deliberately; these
 * assertions stop the leave ones from drifting back.
 */
class LeaveNotificationDeliveryTest extends LeaveTestCase
{
    use RefreshDatabase;

    /** @return array<string, array{class-string}> */
    public static function leaveNotifications(): array
    {
        return [
            'submitted' => [LeaveRequestSubmittedNotification::class],
            'resubmitted' => [LeaveRequestResubmittedNotification::class],
            'approved' => [LeaveRequestApprovedNotification::class],
            'rejected' => [LeaveRequestRejectedNotification::class],
            'modification requested' => [LeaveRequestModificationRequestedNotification::class],
            'cancelled' => [LeaveRequestCancelledNotification::class],
            'cancellation requested' => [LeaveRequestCancellationRequestedNotification::class],
            'cancellation rejected' => [LeaveRequestCancellationRejectedNotification::class],
            'balance adjusted' => [LeaveBalanceAdjustedNotification::class],
        ];
    }

    /** @param  class-string  $notification */
    #[DataProvider('leaveNotifications')]
    public function test_leave_notification_is_not_queued(string $notification): void
    {
        $this->assertFalse(
            is_subclass_of($notification, ShouldQueue::class),
            sprintf(
                '%s implements ShouldQueue. via() is database-only, so with '
                .'QUEUE_CONNECTION=database and no worker running it would never be '
                .'delivered. Drop ShouldQueue, or add a mail/broadcast channel and a '
                .'supervised worker.',
                class_basename($notification),
            ),
        );
    }

    public function test_every_admin_is_notified_when_an_engineer_submits(): void
    {
        Notification::fake();
        $type = $this->annualType();
        $this->allocate($this->engineer, $type, 21);

        $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->assertStatus(201);

        // Admins are reviewers for everyone (ManagerScopeService::reviewersFor
        // merges every active admin in), so HR sees the request even when no
        // manager leads the engineer's project.
        Notification::assertSentTo($this->admin, LeaveRequestSubmittedNotification::class);
    }
}
