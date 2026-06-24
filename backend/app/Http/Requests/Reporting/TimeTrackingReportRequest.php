<?php

namespace App\Http\Requests\Reporting;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Validates the query string for `GET /reports/time-tracking`.
 *
 * The `auth:api` + `role:admin,manager` route middleware already
 * handle authentication and the role check, so `authorize()` simply
 * returns true — the request only reaches this class when the user
 * is allowed to call the endpoint.
 */
class TimeTrackingReportRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'from' => ['required', 'date', 'before_or_equal:to'],
            // 24-month cap stops accidental "all time" queries from
            // dragging the DB; the chart/UI is meaningless past that
            // window anyway.
            'to' => ['required', 'date', 'after_or_equal:from', 'before_or_equal:'.now()->addYears(2)->toDateString()],

            'employee_ids' => ['sometimes', 'array'],
            'employee_ids.*' => ['uuid', 'exists:employees,id'],

            'client_ids' => ['sometimes', 'array'],
            'client_ids.*' => ['uuid', 'exists:clients,id'],

            'project_ids' => ['sometimes', 'array'],
            'project_ids.*' => ['uuid', 'exists:projects,id'],

            'project_kind_ids' => ['sometimes', 'array'],
            'project_kind_ids.*' => ['uuid', 'exists:project_kinds,id'],

            'service_ids' => ['sometimes', 'array'],
            'service_ids.*' => ['uuid', 'exists:services,id'],
        ];
    }
}
