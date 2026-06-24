<?php

namespace App\Console\Commands;

use App\Models\Task;
use App\Notifications\TaskDueSoonNotification;
use Illuminate\Console\Command;

class SendTaskDueReminders extends Command
{
    protected $signature = 'tasks:send-due-reminders';

    protected $description = 'Notify responsible/accountable employees when engineer_due_date is within 3 days.';

    public function handle(): int
    {
        $today     = now()->toDateString();
        $threshold = now()->addDays(3)->toDateString();

        Task::with(['assignments.employee.user', 'project'])
            ->whereHas('status', fn ($q) => $q->where('is_terminal', false))
            ->whereBetween('engineer_due_date', [$today, $threshold])
            ->chunk(100, function ($tasks): void {
                foreach ($tasks as $task) {
                    foreach ($task->assignments as $assignment) {
                        if (!in_array($assignment->raci_role->value, ['responsible', 'accountable'])) {
                            continue;
                        }

                        $user = $assignment->employee->user ?? null;
                        if (!$user) {
                            continue;
                        }

                        $daysRemaining = (int) now()->diffInDays($task->engineer_due_date);
                        $user->notify(new TaskDueSoonNotification($task, $assignment->raci_role, $daysRemaining));
                    }
                }
            });

        $this->info('Task due reminders sent.');

        return self::SUCCESS;
    }
}
