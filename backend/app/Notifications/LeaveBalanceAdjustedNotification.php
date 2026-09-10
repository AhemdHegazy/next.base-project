<?php

namespace App\Notifications;

use App\Models\EmployeeLeaveBalance;
use Illuminate\Notifications\Notification;

/**
 * To the employee: an admin manually adjusted their leave balance.
 *
 * Deliberately NOT ShouldQueue: database channel only, so the whole job is one
 * row insert, and with QUEUE_CONNECTION=database and no worker running it would
 * never arrive at all. Dispatched after the enclosing transaction commits by
 * the caller. Re-add ShouldQueue if a mail or broadcast channel is ever added
 * to via().
 */
class LeaveBalanceAdjustedNotification extends Notification
{
    public function __construct(
        private readonly EmployeeLeaveBalance $balance,
        private readonly string $reason,
    ) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toDatabase(object $notifiable): array
    {
        return [
            'kind' => 'leave_balance_adjusted',
            'balance_id' => $this->balance->id,
            'employee_id' => $this->balance->employee_id,
            'leave_type' => $this->balance->leaveType?->name_en,
            'year' => $this->balance->year,
            'available_days' => $this->balance->available_days,
            'reason' => $this->reason,
        ];
    }
}
