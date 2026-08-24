<?php

namespace App\Notifications;

use App\Enums\TaskRaciRole;
use App\Models\Task;
use App\Notifications\Concerns\TaskPayload;
use Illuminate\Notifications\Notification;

/**
 * "Your turn" — the previous RACI stage finished and the task has landed in
 * this person's ToDo. `from_raci_role` is the stage that just completed, so
 * the bell can say "now with Accountable (after Responsible)".
 *
 * Not ShouldQueue — see TaskAssignedNotification for why.
 */
class TaskHandedOffNotification extends Notification
{
    use TaskPayload;

    public function __construct(
        private readonly Task $task,
        private readonly TaskRaciRole $raciRole,
        private readonly ?TaskRaciRole $fromRole,
    ) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toDatabase(object $notifiable): array
    {
        return $this->taskPayload($this->task) + [
            'kind'           => 'task_handed_off',
            'raci_role'      => $this->raciRole->value,
            'from_raci_role' => $this->fromRole?->value,
            'due_date'       => $this->task->due_date?->toDateString(),
        ];
    }
}
