<?php

namespace App\Notifications;

use App\Models\Timesheet;
use App\Models\User;
use App\Notifications\Concerns\TimesheetPayload;
use Illuminate\Notifications\Notification;

/**
 * A reviewer approved the engineer's week. Goes to the engineer only — the
 * sheet is now locked and eligible for payroll.
 *
 * No pay figure is included, deliberately: money never appears anywhere in
 * Time Tracking (see CLAUDE.md), and a notification is no exception.
 *
 * Not ShouldQueue — see TimesheetSubmittedNotification for why.
 */
class TimesheetApprovedNotification extends Notification
{
    use TimesheetPayload;

    public function __construct(
        private readonly Timesheet $timesheet,
        private readonly User $approver,
    ) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toDatabase(object $notifiable): array
    {
        return $this->timesheetPayload($this->timesheet) + [
            'kind'          => 'timesheet_approved',
            'approver_name' => $this->approver->name,
        ];
    }
}
