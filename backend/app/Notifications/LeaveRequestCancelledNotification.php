<?php

namespace App\Notifications;

use App\Models\LeaveRequest;
use App\Notifications\Concerns\LeaveRequestPayload;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;

/**
 * Cancellation happened. Two audiences share the class:
 *  - owner cancelled a pending request → reviewers are told;
 *  - reviewer approved an approved-leave cancellation
 *    (decidedByReviewer = true) → the employee is told.
 */
class LeaveRequestCancelledNotification extends Notification implements ShouldQueue
{
    use LeaveRequestPayload, Queueable;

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
