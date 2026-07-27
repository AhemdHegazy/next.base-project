<?php

namespace App\Notifications;

use App\Models\LeaveRequest;
use App\Notifications\Concerns\LeaveRequestPayload;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;

/** To the reviewer(s): the employee updated and resubmitted a request. */
class LeaveRequestResubmittedNotification extends Notification implements ShouldQueue
{
    use LeaveRequestPayload, Queueable;

    public function __construct(
        private readonly LeaveRequest $request,
    ) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toDatabase(object $notifiable): array
    {
        return ['kind' => 'leave_request_resubmitted'] + $this->leaveRequestPayload($this->request);
    }
}
