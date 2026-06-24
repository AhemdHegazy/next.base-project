<?php

namespace App\Http\Requests\Reporting;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Validates the query string for `GET /reports/invoicing`.
 *
 * The `auth:api` + `role:admin,manager` route middleware already
 * handle authentication and the role check, so `authorize()` simply
 * returns true.
 */
class InvoicingReportRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'from' => ['required', 'date', 'before_or_equal:to'],
            // 24-month cap stops accidental "all time" queries; matches
            // TimeTrackingReportRequest.
            'to' => ['required', 'date', 'after_or_equal:from', 'before_or_equal:'.now()->addYears(2)->toDateString()],

            'client_ids' => ['sometimes', 'array'],
            'client_ids.*' => ['uuid', 'exists:clients,id'],

            'project_ids' => ['sometimes', 'array'],
            'project_ids.*' => ['uuid', 'exists:projects,id'],

            'country_ids' => ['sometimes', 'array'],
            'country_ids.*' => ['uuid', 'exists:countries,id'],

            'service_ids' => ['sometimes', 'array'],
            'service_ids.*' => ['uuid', 'exists:services,id'],

            'project_kind_ids' => ['sometimes', 'array'],
            'project_kind_ids.*' => ['uuid', 'exists:project_kinds,id'],

            'currency_id' => ['sometimes', 'nullable', 'uuid', 'exists:currencies,id'],
        ];
    }
}
