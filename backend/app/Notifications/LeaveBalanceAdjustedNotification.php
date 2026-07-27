<?php

namespace App\Notifications;

use App\Models\EmployeeLeaveBalance;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;

/** To the employee: an admin manually adjusted their leave balance. */
class LeaveBalanceAdjustedNotification extends Notification implements ShouldQueue
{
    use Queueable;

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
