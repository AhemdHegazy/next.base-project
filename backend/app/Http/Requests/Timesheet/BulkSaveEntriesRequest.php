<?php

namespace App\Http\Requests\Timesheet;

use App\Models\Timesheet;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Validates the payload for `POST /timesheets/{timesheet}/entries/bulk`.
 *
 * Field-level rules only — cross-row checks (24h cap, week range)
 * live in `TimesheetService::validateRows()` because they need full
 * context the FormRequest can't easily provide.
 */
class BulkSaveEntriesRequest extends FormRequest
{
    public function authorize(): bool
    {
        $timesheet = $this->route('timesheet');

        return $timesheet instanceof Timesheet
            && ($this->user()?->can('update', $timesheet) ?? false);
    }

    public function rules(): array
    {
        return [
            // `present` + `array` (not `required`) so an empty `rows: []`
            // is a legitimate payload — an engineer who deletes every row
            // in the grid is telling us "the saved state for this week is
            // nothing", and `TimesheetService::bulkSaveEntries` handles
            // that correctly by wiping entries and zeroing the totals.
            // `required` rejects empty arrays and would make "delete all
            // rows" unsaveable, stranding the prior entries in the DB.
            'rows' => ['present', 'array'],
            'rows.*.project_id' => ['nullable', 'uuid', 'exists:projects,id'],
            'rows.*.non_billable_category' => [
                'nullable',
                'string',
                'max:32',
                Rule::exists('non_billable_categories', 'key'),
            ],
            'rows.*.work_date' => ['required', 'date'],
            'rows.*.hours' => ['nullable', 'numeric', 'min:0', 'max:24'],
            'rows.*.overtime_hours' => ['nullable', 'numeric', 'min:0', 'max:24'],
            'rows.*.notes' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
