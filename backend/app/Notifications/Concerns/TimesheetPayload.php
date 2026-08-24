<?php

namespace App\Notifications\Concerns;

use App\Models\Timesheet;

/**
 * The keys every timesheet notification shares. NotificationBell routes on
 * `timesheet_id` and titles on the week range, so both must always be present.
 */
trait TimesheetPayload
{
    /** @return array<string, mixed> */
    protected function timesheetPayload(Timesheet $timesheet): array
    {
        return [
            'timesheet_id'    => $timesheet->id,
            'week_start_date' => $timesheet->week_start_date?->toDateString(),
            'week_end_date'   => $timesheet->week_end_date?->toDateString(),
            // Decimal hours, matching how the API stores them everywhere else.
            // The frontend formats them with formatDuration().
            'total_hours'     => (float) $timesheet->total_hours,
        ];
    }
}
