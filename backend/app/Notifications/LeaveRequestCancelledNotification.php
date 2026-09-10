<?php

namespace App\Notifications;

use App\Models\LeaveRequest;
use App\Notifications\Concerns\LeaveRequestPayload;
use Illuminate\Notifications\Notification;

/**
 * Cancellation happened. Two audiences share the class:
 *  - owner cancelled a pending request → reviewers are told;
 *  - reviewer approved an approved-leave cancellation
 *    (decidedByReviewer = true) → the employee is told.
 *
 * Deliberately NOT ShouldQueue: database channel only, so the whole job is one
 * row insert, and with QUEUE_CONNECTION=database and no worker running it would
 * never arrive at all. Dispatched after the enclosing transaction commits by
 * the caller. Re-add ShouldQueue if a mail or broadcast channel is ever added
 * to via().
 */
class LeaveRequestCancelledNotification extends Notification
{
    use LeaveRequestPayload;

    public function __construct(
        private readonly LeaveRequest $request,
        private readonly bool $decidedByReviewer = false,
    ) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toDatabase(object $notifiable): array
    {
        return [
            'kind' => 'leave_request_cancelled',
            'decided_by_reviewer' => $this->decidedByReviewer,
        ] + $this->leaveRequestPayload($this->request);
    }
}
