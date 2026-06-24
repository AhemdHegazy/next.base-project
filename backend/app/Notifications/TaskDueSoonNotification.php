<?php

namespace App\Notifications;

use App\Enums\TaskRaciRole;
use App\Models\Task;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;

class TaskDueSoonNotification extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(
        private readonly Task $task,
        private readonly TaskRaciRole $raciRole,
        private readonly int $daysRemaining,
    ) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toDatabase(object $notifiable): array
    {
        return [
            'task_id'        => $this->task->id,
            'task_title'     => $this->task->title,
            'project_id'     => $this->task->project_id,
            'project_name'   => $this->task->project?->name,
            'raci_role'      => $this->raciRole->value,
            'due_date'       => $this->task->engineer_due_date?->toDateString(),
            'days_remaining' => $this->daysRemaining,
        ];
    }
}
