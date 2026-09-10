<?php

namespace App\Notifications;

use App\Models\LeaveRequest;
use App\Notifications\Concerns\LeaveRequestPayload;
use Illuminate\Notifications\Notification;

/**
 * To the employee: their leave request was rejected (reason included).
 *
 * Deliberately NOT ShouldQueue: database channel only, so the whole job is one
 * row insert, and with QUEUE_CONNECTION=database and no worker running it would
 * never arrive at all. Dispatched after the enclosing transaction commits by
 * the caller. Re-add ShouldQueue if a mail or broadcast channel is ever added
 * to via().
 */
class LeaveRequestRejectedNotification extends Notification
{
    use LeaveRequestPayload;

    public function __construct(
        private readonly LeaveRequest $request,
    ) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toDatabase(object $notifiable): array
    {
        return [
            'kind' => 'leave_request_rejected',
            'rejection_reason' => $this->request->rejection_reason,
        ] + $this->leaveRequestPayload($this->request);
    }
}
