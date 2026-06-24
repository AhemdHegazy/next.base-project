<?php

namespace App\Http\Requests\Invoice;

use App\Models\Invoice;
use App\Models\Project;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateInvoiceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('update', $this->route('invoice')) ?? false;
    }

    public function rules(): array
    {
        $project = $this->route('project');
        $invoice = $this->route('invoice');
        $projectId = $project instanceof Project ? $project->id : null;
        $invoiceId = $invoice instanceof Invoice ? $invoice->id : null;

        return [
            'client_id' => ['sometimes', 'uuid', 'exists:clients,id'],
            'currency_id' => ['sometimes', 'uuid', 'exists:currencies,id'],
            'bank_account_id' => ['nullable', 'uuid', 'exists:bank_accounts,id'],
            'invoice_number' => [
                'sometimes',
                'string',
                'max:64',
                Rule::unique('invoices', 'invoice_number')
                    ->where(fn ($q) => $q->where('project_id', $projectId))
                    ->ignore($invoiceId)
                    ->whereNull('deleted_at'),
            ],
            'subject' => ['sometimes', 'string', 'max:255'],
            'invoice_date' => ['sometimes', 'date'],
            'taxable' => ['sometimes', 'boolean'],
            'vat_applicable' => ['sometimes', 'boolean'],
            'vat_percent' => ['sometimes', 'numeric', 'min:0', 'max:100'],

            'items' => ['sometimes', 'array', 'min:1'],
            'items.*.description' => ['required_with:items', 'string', 'max:1000'],
            'items.*.lump_sum_minor_units' => ['required_with:items', 'integer', 'min:0'],
            'items.*.billing_percent' => ['required_with:items', 'numeric', 'min:0', 'max:100'],

            'signature_html' => ['nullable', 'string', 'max:5000'],
            'footer_html' => ['nullable', 'string', 'max:5000'],
            'logo_path' => ['nullable', 'string', 'max:500'],
            'footer_logo_path' => ['nullable', 'string', 'max:500'],
        ];
    }
}
