<?php

namespace App\Notifications;

use App\Models\LeaveRequest;
use App\Notifications\Concerns\LeaveRequestPayload;
use Illuminate\Notifications\Notification;

/**
 * To the employee: the cancellation was declined — the leave stands.
 *
 * Deliberately NOT ShouldQueue: database channel only, so the whole job is one
 * row insert, and with QUEUE_CONNECTION=database and no worker running it would
 * never arrive at all. Dispatched after the enclosing transaction commits by
 * the caller. Re-add ShouldQueue if a mail or broadcast channel is ever added
 * to via().
 */
class LeaveRequestCancellationRejectedNotification extends Notification
{
    use LeaveRequestPayload;

    public function __construct(
        private readonly LeaveRequest $request,
        private readonly ?string $note = null,
    ) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toDatabase(object $notifiable): array
    {
        return [
            'kind' => 'leave_request_cancellation_rejected',
            'note' => $this->note,
        ] + $this->leaveRequestPayload($this->request);
    }
}
