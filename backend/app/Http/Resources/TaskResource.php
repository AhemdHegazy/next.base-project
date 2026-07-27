<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TaskResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $user = $request->user();
        $assignments = $this->whenLoaded('assignments', fn () =>
            $this->assignments->map(fn ($a) => [
                'id'          => $a->id,
                'employee_id' => $a->employee_id,
                'raci_role'   => $a->raci_role->value,
                'employee'    => $a->relationLoaded('employee') && $a->employee
                    ? $this->employeeSummary($a->employee)
                    : null,
            ])->all()
        );

        return [
            'id'                => $this->id,
            'project_id'        => $this->project_id,
            'title'             => $this->title,
            'description'       => $this->description,
            'task_status_id'    => $this->task_status_id,
            'status'            => $this->whenLoaded('status', fn () => new TaskStatusResource($this->status)),
            'due_date'          => $this->due_date?->toDateString(),
            'reporter_user_id'  => $this->reporter_user_id,
            'reporter'          => $this->whenLoaded('reporter', fn () => [
                'id'   => $this->reporter->id,
                'name' => $this->reporter->name,
            ]),
            'order'             => $this->order,

            // Total hours logged against this task across every timesheet
            // day-cell. Prefer the `withSum` alias (set by the list/detail
            // queries, no N+1); fall back to a direct sum only for the
            // odd single-object response that didn't preload it.
            'logged_hours'      => (float) ($this->logged_hours
                ?? $this->timeAllocations()->sum('hours')),

            'assignments'       => $assignments,
            'raci'              => $this->whenLoaded('assignments', fn () => $this->groupedRaci()),
            'attachments_count' => $this->whenCounted('attachments'),
            'comments_count'    => $this->whenCounted('comments'),
            'attachments'       => TaskAttachmentResource::collection($this->whenLoaded('attachments')),
            'comments'          => TaskCommentResource::collection($this->whenLoaded('comments')),
            'project'           => $this->whenLoaded('project', fn () => [
                'id'     => $this->project->id,
                'name'   => $this->project->name,
                'code'   => $this->project->code,
                'client' => $this->project->relationLoaded('client') && $this->project->client ? [
                    'id'      => $this->project->client->id,
                    'name_en' => $this->project->client->name_en,
                    'name_ar' => $this->project->client->name_ar,
                ] : null,
                'project_manager' => $this->project->relationLoaded('projectManager') && $this->project->projectManager ? [
                    'id'           => $this->project->projectManager->id,
                    'display_name' => $this->project->projectManager->display_name,
                ] : null,
                'managers' => $this->project->relationLoaded('managers')
                    ? $this->project->managers->map(fn ($manager) => $this->employeeSummary($manager))->values()->all()
                    : [],
            ]),
            'created_at'        => $this->created_at?->toIso8601String(),
            'updated_at'        => $this->updated_at?->toIso8601String(),

            // Per-record capability flags computed from TaskPolicy for the
            // current user — the frontend drives action buttons off these,
            // never off role strings.
            'can_edit'             => $user?->can('update', $this->resource) ?? false,
            'can_delete'           => $user?->can('delete', $this->resource) ?? false,
            'can_change_status'    => $user?->can('changeStatus', $this->resource) ?? false,
            'can_edit_assignments' => $user?->can('editAssignments', $this->resource) ?? false,
        ];
    }

    private function groupedRaci(): array
    {
        $roles = ['responsible', 'accountable', 'consulted', 'informed'];

        return collect($roles)->mapWithKeys(fn (string $role) => [
            $role => $this->assignments
                ->filter(fn ($assignment) => $assignment->raci_role->value === $role)
                ->map(fn ($assignment) => $assignment->relationLoaded('employee') && $assignment->employee
                    ? $this->employeeSummary($assignment->employee)
                    : [
                        'id' => $assignment->employee_id,
                        'name' => 'Unknown employee',
                        'display_name' => 'Unknown employee',
                        'employee_code' => null,
                        'avatar_url' => null,
                    ])
                ->values()
                ->all(),
        ])->all();
    }

    private function employeeSummary($employee): array
    {
        return [
            'id' => $employee->id,
            'name' => $employee->display_name,
            'display_name' => $employee->display_name,
            'employee_code' => $employee->employee_code,
            'avatar_url' => $employee->avatar_url ?? null,
        ];
    }
}
