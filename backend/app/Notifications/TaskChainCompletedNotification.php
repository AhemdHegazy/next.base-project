<?php

namespace App\Notifications;

use App\Enums\TaskRaciRole;
use App\Models\Task;
use App\Models\User;
use App\Notifications\Concerns\TaskPayload;
use Illuminate\Notifications\Notification;

/**
 * The RACI chain ran to its end: every populated role has signed off and the
 * task is genuinely Done. Sent to every admin plus the task's reporter —
 * admins are informed, they do NOT become holders.
 *
 * Not ShouldQueue — see TaskAssignedNotification for why.
 */
class TaskChainCompletedNotification extends Notification
{
    use TaskPayload;

    public function __construct(
        private readonly Task $task,
        private readonly User $completedBy,
        private readonly ?TaskRaciRole $lastRole,
    ) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toDatabase(object $notifiable): array
    {
        return $this->taskPayload($this->task) + [
            'kind'           => 'task_chain_completed',
            'completed_by'   => $this->completedBy->name,
            'last_raci_role' => $this->lastRole?->value,
        ];
    }
}
