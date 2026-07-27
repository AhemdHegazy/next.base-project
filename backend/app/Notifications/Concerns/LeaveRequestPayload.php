<?php

namespace App\Notifications\Concerns;

use App\Models\LeaveRequest;

/**
 * Shared toDatabase() payload for every leave notification. Follows the
 * codebase convention: flat data array, `kind` discriminator so the
 * frontend bell can render + route without display strings in the DB.
 */
trait LeaveRequestPayload
{
    /** @return array<string, mixed> */
    protected function leaveRequestPayload(LeaveRequest $request): array
    {
        return [
            'leave_request_id' => $request->id,
            'request_number' => $request->request_number,
            'employee_id' => $request->employee_id,
            'employee_name' => $request->employee?->display_name,
            'leave_type' => $request->leaveType?->name_en,
            'start_date' => $request->start_date?->toDateString(),
            'end_date' => $request->end_date?->toDateString(),
            'total_days' => (float) $request->total_days,
            'status' => $request->status->value,
        ];
    }
}
