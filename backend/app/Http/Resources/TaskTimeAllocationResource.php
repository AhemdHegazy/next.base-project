<?php

namespace App\Http\Resources;

use App\Models\TimesheetEntryTaskAllocation;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One row of the per-task logged-hours breakdown: a single timesheet
 * day-cell slice with its date, owning employee, and timesheet status.
 *
 * @mixin TimesheetEntryTaskAllocation
 */
class TaskTimeAllocationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $entry = $this->whenLoaded('entry');
        $timesheet = $entry?->relationLoaded('timesheet') ? $entry->timesheet : null;
        $employee = $timesheet?->relationLoaded('employee') ? $timesheet->employee : null;

        return [
            'id' => $this->id,
            'task_id' => $this->task_id,
            'hours' => (float) $this->hours,
            'notes' => $this->notes,
            'work_date' => $entry?->work_date?->toDateString(),
            'timesheet_id' => $timesheet?->id,
            'timesheet_status' => $timesheet?->status?->value,
            'employee' => $employee ? [
                'id' => $employee->id,
                'display_name' => $employee->display_name,
                'employee_code' => $employee->employee_code,
            ] : null,
        ];
    }
}
