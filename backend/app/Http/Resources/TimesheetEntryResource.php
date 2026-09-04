<?php

namespace App\Http\Resources;

use App\Models\TimesheetEntry;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin TimesheetEntry
 */
class TimesheetEntryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'timesheet_id' => $this->timesheet_id,
            'project_id' => $this->project_id,
            'project' => $this->whenLoaded('project', fn () => $this->project ? [
                'id' => $this->project->id,
                'code' => $this->project->code,
                'name' => $this->project->name,
                // Client/service/kind are FKs now — flatten the joined
                // display name so existing grid consumers keep working.
                'client_name' => $this->project->client?->name_en,
                'service_name' => $this->project->service?->name_en,
                'project_kind' => $this->project->projectKind?->code,
            ] : null),
            'work_date' => $this->work_date?->toDateString(),
            // Month-classified split when the endpoint attached one
            // (TimesheetService::attachClassifiedHours); otherwise the
            // plain logged total with no overtime claimed.
            'hours' => round((float) ($this->resource->getAttribute('classified_regular_hours')
                ?? (float) $this->hours + (float) $this->overtime_hours), 2),
            'overtime_hours' => round((float) ($this->resource->getAttribute('classified_overtime_hours') ?? 0.0), 2),
            'is_billable' => (bool) $this->is_billable,
            'non_billable_category' => $this->non_billable_category?->value,
            'notes' => $this->notes,

            // Per-task split of this cell's hours. The grid rehydrates the
            // allocation rows from here; a lightweight task summary is
            // denormalised so the kanban-style ticket renders even if the
            // task isn't in the picker list (e.g. the user lost RACI
            // visibility since logging the time).
            'task_allocations' => $this->whenLoaded('taskAllocations', fn () =>
                $this->taskAllocations->map(fn ($allocation) => [
                    'id' => $allocation->id,
                    'task_id' => $allocation->task_id,
                    'hours' => (float) $allocation->hours,
                    'notes' => $allocation->notes,
                    'task' => $allocation->relationLoaded('task') && $allocation->task ? [
                        'id' => $allocation->task->id,
                        'title' => $allocation->task->title,
                        'project_code' => $allocation->task->relationLoaded('project')
                            ? $allocation->task->project?->code
                            : null,
                        'status_name' => $allocation->task->relationLoaded('status')
                            ? $allocation->task->status?->name
                            : null,
                        'status_color' => $allocation->task->relationLoaded('status')
                            ? $allocation->task->status?->color
                            : null,
                    ] : null,
                ])->all()
            ),
        ];
    }
}
