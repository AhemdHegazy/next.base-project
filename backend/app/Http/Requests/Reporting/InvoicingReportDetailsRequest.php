<?php

namespace App\Http\Requests\Reporting;

use Illuminate\Validation\Rule;

class InvoicingReportDetailsRequest extends InvoicingReportRequest
{
    public function rules(): array
    {
        return array_merge(parent::rules(), [
            'metric' => ['required', Rule::in([
                'projects_value',
                'wip_projects',
                'wip_clients',
                'total_collected',
                'total_remaining',
                'drafts_not_collected',
                'total_invoicing',
            ])],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'sort_by' => ['sometimes', 'string', Rule::in([
                'invoice_date',
                'invoice_number',
                'client_name',
                'project_name',
                'invoice_amount',
                'contract_value',
                'collected_amount',
                'remaining_amount',
                'status',
            ])],
            'sort_direction' => ['sometimes', 'string', Rule::in(['asc', 'desc'])],
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
        ]);
    }
}
