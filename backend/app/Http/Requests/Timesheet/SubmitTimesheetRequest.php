<?php

namespace App\Http\Requests\Timesheet;

use App\Models\Timesheet;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Submit body — an optional cut-off date.
 *
 * `through_date` is the last day being submitted; everything after it stays
 * editable. Nullable means the whole week, which is what this endpoint did
 * before partial submit, so an older client that sends no body keeps working.
 *
 * Shape only. Whether the date is actually submittable depends on the sheet's
 * watermarks and on where its hours are, so those rules live in
 * TimesheetService::submit — the same split BulkSaveEntriesRequest uses.
 */
class SubmitTimesheetRequest extends FormRequest
{
    public function authorize(): bool
    {
        $timesheet = $this->route('timesheet');

        return $timesheet instanceof Timesheet
            && ($this->user()?->can('submit', $timesheet) ?? false);
    }

    public function rules(): array
    {
        return [
            'through_date' => ['nullable', 'date_format:Y-m-d'],
        ];
    }
}
