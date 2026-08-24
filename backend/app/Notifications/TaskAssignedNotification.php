<?php

namespace App\Notifications;

use App\Enums\TaskRaciRole;
use App\Models\Task;
use App\Notifications\Concerns\TaskPayload;
use Illuminate\Notifications\Notification;

/**
 * "You have a new task" — sent to the holders of the FIRST populated role in
 * the RACI chain when a task is created, and to anyone later added straight
 * into the currently-active role.
 *
 * Deliberately NOT ShouldQueue: via() is database-only, so the whole job is
 * one row insert — queueing it costs more than doing it inline, and with
 * QUEUE_CONNECTION=database it would never arrive at all unless a worker
 * happens to be running. Dispatched via DB::afterCommit() by the caller.
 * Re-add ShouldQueue if a mail or broadcast channel is ever added to via().
 */
class TaskAssignedNotification extends Notification
{
    use TaskPayload;

    public function __construct(
        private readonly Task $task,
        private readonly TaskRaciRole $raciRole,
    ) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toDatabase(object $notifiable): array
    {
        return $this->taskPayload($this->task) + [
            'kind'      => 'task_assigned',
            'raci_role' => $this->raciRole->value,
            'due_date'  => $this->task->due_date?->toDateString(),
        ];
    }
}
