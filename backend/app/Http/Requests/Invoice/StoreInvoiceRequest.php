<?php

namespace App\Http\Requests\Invoice;

use App\Models\Invoice;
use App\Models\Project;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreInvoiceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', [Invoice::class, $this->route('project')]) ?? false;
    }

    public function rules(): array
    {
        $project = $this->route('project');
        $projectId = $project instanceof Project ? $project->id : null;

        return [
            'client_id' => ['required', 'uuid', 'exists:clients,id'],
            'currency_id' => ['required', 'uuid', 'exists:currencies,id'],
            'bank_account_id' => ['nullable', 'uuid', 'exists:bank_accounts,id'],
            'invoice_number' => [
                'required',
                'string',
                'max:64',
                Rule::unique('invoices', 'invoice_number')
                    ->where(fn ($q) => $q->where('project_id', $projectId))
                    ->whereNull('deleted_at'),
            ],
            'subject' => ['required', 'string', 'max:255'],
            'invoice_date' => ['required', 'date'],
            'taxable' => ['nullable', 'boolean'],
            'vat_applicable' => ['nullable', 'boolean'],
            'vat_percent' => ['nullable', 'numeric', 'min:0', 'max:100'],

            'items' => ['required', 'array', 'min:1'],
            'items.*.description' => ['required', 'string', 'max:1000'],
            'items.*.lump_sum_minor_units' => ['required', 'integer', 'min:0'],
            'items.*.billing_percent' => ['required', 'numeric', 'min:0', 'max:100'],

            'signature_html' => ['nullable', 'string', 'max:5000'],
            'footer_html' => ['nullable', 'string', 'max:5000'],
            'logo_path' => ['nullable', 'string', 'max:500'],
            'footer_logo_path' => ['nullable', 'string', 'max:500'],
            'create_draft_payment' => ['nullable', 'boolean'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $project = $this->route('project');
        if (! $project instanceof Project) {
            return;
        }

        $validator->after(function (Validator $v) use ($project): void {
            $clientId = $this->input('client_id');
            if ($clientId && $project->client_id !== null && $clientId !== $project->client_id) {
                $v->errors()->add(
                    'client_id',
                    'The selected client must match the project\'s client.',
                );
            }
        });
    }
}
