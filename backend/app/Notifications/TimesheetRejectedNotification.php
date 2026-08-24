<?php

namespace App\Notifications;

use App\Models\Timesheet;
use App\Models\User;
use App\Notifications\Concerns\TimesheetPayload;
use Illuminate\Notifications\Notification;

/**
 * A reviewer sent the week back. Goes to the engineer, who can now edit and
 * resubmit — so the reason travels in the payload and is what the bell shows
 * as the subtitle: being told "rejected" without being told why is useless.
 *
 * Not ShouldQueue — see TimesheetSubmittedNotification for why.
 */
class TimesheetRejectedNotification extends Notification
{
    use TimesheetPayload;

    public function __construct(
        private readonly Timesheet $timesheet,
        private readonly User $approver,
        private readonly ?string $reason,
    ) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toDatabase(object $notifiable): array
    {
        return $this->timesheetPayload($this->timesheet) + [
            'kind'             => 'timesheet_rejected',
            'approver_name'    => $this->approver->name,
            'rejection_reason' => $this->reason,
        ];
    }
}
