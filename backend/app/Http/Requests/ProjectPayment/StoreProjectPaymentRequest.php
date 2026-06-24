<?php

namespace App\Http\Requests\ProjectPayment;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreProjectPaymentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Coerce the multipart-form `collected` value (which arrives as a
     * string like "1"/"0"/"true") into a real boolean before validation
     * runs, defaulting to `true` so the existing record-payment flow
     * keeps working without explicitly sending the flag.
     */
    protected function prepareForValidation(): void
    {
        $this->merge([
            'collected' => $this->boolean('collected', true),
        ]);
    }

    public function rules(): array
    {
        return [
            'amount_piasters' => ['required', 'integer', 'min:1'],
            'paid_on' => ['required', 'date'],
            'collected' => ['nullable', 'boolean'],
            'note' => ['nullable', 'string', 'max:2000'],
            'invoice_id' => [
                'nullable',
                'uuid',
                Rule::exists('invoices', 'id')->where('project_id', $this->route('project')->id),
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'amount_piasters.required' => 'The payment amount is required.',
            'amount_piasters.min' => 'The payment amount must be at least 1 piaster.',
            'paid_on.required' => 'The payment date is required.',
            'invoice_id.exists' => 'The selected invoice does not belong to this project.',
        ];
    }
}
