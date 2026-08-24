<?php

namespace App\Notifications;

use App\Models\Timesheet;
use App\Notifications\Concerns\TimesheetPayload;
use Illuminate\Notifications\Notification;

/**
 * An engineer submitted a week for approval.
 *
 * Goes to that employee's reviewers — the PMs of projects they are staffed on,
 * plus every active admin (ManagerScopeService::reviewersFor). The submitter is
 * excluded: a manager filing their own week must not be told to review it, and
 * self-approval is blocked anyway.
 *
 * Deliberately NOT ShouldQueue: database channel only, so the whole job is one
 * row insert, and with QUEUE_CONNECTION=database and no worker running it would
 * never arrive at all. Dispatched via DB::afterCommit by the caller. Re-add
 * ShouldQueue if a mail or broadcast channel is ever added to via().
 */
class TimesheetSubmittedNotification extends Notification
{
    use TimesheetPayload;

    public function __construct(
        private readonly Timesheet $timesheet,
        private readonly ?string $employeeName,
    ) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toDatabase(object $notifiable): array
    {
        return $this->timesheetPayload($this->timesheet) + [
            'kind'          => 'timesheet_submitted',
            'employee_name' => $this->employeeName,
        ];
    }
}
