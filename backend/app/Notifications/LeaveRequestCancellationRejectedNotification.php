<?php

namespace App\Notifications;

use App\Models\LeaveRequest;
use App\Notifications\Concerns\LeaveRequestPayload;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;

/** To the employee: the cancellation was declined — the leave stands. */
class LeaveRequestCancellationRejectedNotification extends Notification implements ShouldQueue
{
    use LeaveRequestPayload, Queueable;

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
