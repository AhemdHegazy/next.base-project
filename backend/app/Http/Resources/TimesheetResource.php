<?php

namespace App\Http\Resources;

use App\Models\Timesheet;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Timesheet
 */
class TimesheetResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'employee_id' => $this->employee_id,
            'employee' => $this->whenLoaded('employee', fn () => $this->employee ? [
                'id' => $this->employee->id,
                'employee_code' => $this->employee->employee_code,
                'display_name' => $this->employee->display_name,
                'department' => $this->employee->department,
            ] : null),
            'week_start_date' => $this->week_start_date?->toDateString(),
            'week_end_date' => $this->week_end_date?->toDateString(),
            'month' => (int) $this->month,
            'year' => (int) $this->year,
            'status' => $this->status?->value,
            'total_hours' => (float) $this->total_hours,
            'total_overtime' => (float) $this->total_overtime,
            'filtered_hours' => $this->filteredHoursFor($request),
            'filtered_overtime' => $this->filteredOvertimeFor($request),
            'submitted_at' => $this->submitted_at?->toIso8601String(),
            'approved_by' => $this->approved_by,
            'approver' => $this->whenLoaded('approver', fn () => $this->approver ? [
                'id' => $this->approver->id,
                'name' => $this->approver->name,
            ] : null),
            'approved_at' => $this->approved_at?->toIso8601String(),
            'rejection_reason' => $this->rejection_reason,
            'entries' => TimesheetEntryResource::collection($this->whenLoaded('entries')),
            // Live hours-budget warnings produced by a bulk-save when the
            // engineer's hours pushed a project over its estimate. Empty
            // on every other response (the transient attribute is only set
            // by TimesheetService::bulkSaveEntries).
            'warnings' => $this->resource->getAttribute('budget_warnings') ?? [],
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }

    /**
     * Hours on the filtered project set. Present when the list query
     * attached `filtered_hours` (a single `project_id` or a manager's
     * led-project scope). Null otherwise so the UI keeps week totals.
     */
    private function filteredHoursFor(Request $request): ?float
    {
        if (array_key_exists('filtered_hours', $this->resource->getAttributes())) {
            return round((float) $this->resource->getAttribute('filtered_hours'), 2);
        }

        $projectId = $this->projectFilterId($request);
        if ($projectId === null) {
            return null;
        }

        if ($this->relationLoaded('entries')) {
            return round((float) $this->entries->where('project_id', $projectId)->sum('hours'), 2);
        }

        return null;
    }

    private function filteredOvertimeFor(Request $request): ?float
    {
        if (array_key_exists('filtered_overtime', $this->resource->getAttributes())) {
            return round((float) $this->resource->getAttribute('filtered_overtime'), 2);
        }

        $projectId = $this->projectFilterId($request);
        if ($projectId === null) {
            return null;
        }

        if ($this->relationLoaded('entries')) {
            return round((float) $this->entries->where('project_id', $projectId)->sum('overtime_hours'), 2);
        }

        return null;
    }

    private function projectFilterId(Request $request): ?string
    {
        $projectId = $request->input('project_id');

        return is_string($projectId) && $projectId !== '' ? $projectId : null;
    }
}
