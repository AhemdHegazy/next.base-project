<?php

namespace App\Notifications;

use App\Models\Timesheet;
use App\Models\User;
use App\Notifications\Concerns\TimesheetPayload;
use Carbon\Carbon;
use Illuminate\Notifications\Notification;

/**
 * A reviewer walked the lock back so the engineer can fix something.
 *
 * Goes to the engineer, whose grid silently gains editable days — without
 * this they would have no reason to look. The reason travels in the payload
 * for the same rationale as TimesheetRejectedNotification.
 *
 * Not ShouldQueue — see TimesheetSubmittedNotification for why.
 */
class TimesheetReopenedNotification extends Notification
{
    use TimesheetPayload;

    public function __construct(
        private readonly Timesheet $timesheet,
        private readonly User $actor,
        private readonly Carbon $from,
        private readonly ?string $reason,
    ) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toDatabase(object $notifiable): array
    {
        return $this->timesheetPayload($this->timesheet) + [
            'kind'          => 'timesheet_reopened',
            'approver_name' => $this->actor->name,
            'reopened_from' => $this->from->toDateString(),
            'reopen_reason' => $this->reason,
        ];
    }
}
