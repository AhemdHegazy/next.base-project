<?php

namespace App\Notifications;

use App\Models\Project;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;

/**
 * Fired once per breach when a project's total logged hours (across all
 * employees, all non-rejected timesheets) first crosses its estimated
 * hours. Sent to the engineer whose save pushed it over and to the
 * project manager.
 *
 * De-duplication lives in {@see \App\Services\TimesheetService}: it only
 * dispatches on the under→over transition (guarded by the project's
 * `hours_breached_at` marker), so repeated saves while over budget don't
 * re-notify. The `type` discriminator lets the frontend bell render this
 * differently from task notifications.
 */
class ProjectHoursExceededNotification extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(
        private readonly Project $project,
        private readonly float $estimatedHours,
        private readonly float $actualHours,
        private readonly float $overBy,
    ) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toDatabase(object $notifiable): array
    {
        return [
            'kind' => 'project_hours_exceeded',
            'project_id' => $this->project->id,
            'project_code' => $this->project->code,
            'project_name' => $this->project->name,
            'estimated_hours' => $this->estimatedHours,
            'actual_hours' => $this->actualHours,
            'over_by' => $this->overBy,
        ];
    }
}
