<?php

namespace App\Http\Requests\Timesheet;

use App\Models\Timesheet;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Reject body — requires a non-empty reason so engineers know what to fix.
 */
class RejectTimesheetRequest extends FormRequest
{
    public function authorize(): bool
    {
        $timesheet = $this->route('timesheet');

        return $timesheet instanceof Timesheet
            && ($this->user()?->can('approve', $timesheet) ?? false);
    }

    public function rules(): array
    {
        return [
            'reason' => ['required', 'string', 'min:5', 'max:1000'],
        ];
    }
}
