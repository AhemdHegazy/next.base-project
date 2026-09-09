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
            // `hours` is the TOTAL hours the engineer worked that day on
            // that row. The server classifies it into regular + overtime
            // at read time against the calendar-month commitment (and
            // treats public-holiday hours as overtime). Any inbound
            // `overtime_hours` is silently ignored — the server is the
            // sole source of truth.
            'rows.*.hours' => ['nullable', 'numeric', 'min:0', 'max:24'],
            'rows.*.notes' => ['nullable', 'string', 'max:1000'],

            // Optional per-task split of a project row's cell hours. Field
            // shape only — the cross-field rules (sum === cell hours,
            // task↔project match, RACI visibility, non-billable rows may
            // not carry allocations, tasks-flag gating) live in
            // TimesheetService::validateRows where the full context is
            // available. `exists` is intentionally omitted here so an
            // unknown / not-visible task surfaces as a single clear 422
            // from the service rather than a generic field error.
            'rows.*.task_allocations' => ['nullable', 'array'],
            'rows.*.task_allocations.*.task_id' => ['required', 'uuid'],
            'rows.*.task_allocations.*.hours' => ['required', 'numeric', 'min:0', 'max:24'],
            'rows.*.task_allocations.*.notes' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
