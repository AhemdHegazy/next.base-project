<?php

namespace App\Http\Requests\Timesheet;

use App\Models\Timesheet;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Reopen body — which day to reopen from, and why.
 *
 * The reason is required for the same rationale as a rejection: the engineer
 * sees days quietly become editable again and needs to know what to fix. It
 * travels in the notification and the log; there is no column for it.
 *
 * Range validation needs the sheet's watermarks and lives in
 * TimesheetService::reopen.
 */
class ReopenTimesheetRequest extends FormRequest
{
    public function authorize(): bool
    {
        $timesheet = $this->route('timesheet');

        return $timesheet instanceof Timesheet
            && ($this->user()?->can('reopen', $timesheet) ?? false);
    }

    public function rules(): array
    {
        return [
            'from_date' => ['required', 'date_format:Y-m-d'],
            'reason' => ['required', 'string', 'min:5', 'max:1000'],
        ];
    }
}
