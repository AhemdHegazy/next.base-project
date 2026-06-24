<?php

namespace App\Http\Requests\ProjectPayment;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateProjectPaymentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Coerce string booleans coming from FormData. `collected` stays
     * `null` if the client didn't send it, so the service can treat
     * it as "leave alone".
     */
    protected function prepareForValidation(): void
    {
        if ($this->has('collected')) {
            $this->merge([
                'collected' => $this->boolean('collected'),
            ]);
        }
    }

    public function rules(): array
    {
        return [
            'amount_piasters' => ['sometimes', 'required', 'integer', 'min:1'],
            'paid_on' => ['sometimes', 'required', 'date'],
            'collected' => ['sometimes', 'boolean'],
            'note' => ['nullable', 'string', 'max:2000'],
            'invoice_id' => [
                'sometimes',
                'nullable',
                'uuid',
                Rule::exists('invoices', 'id')->where('project_id', $this->route('project')->id),
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'amount_piasters.min' => 'The payment amount must be at least 1 piaster.',
            'invoice_id.exists' => 'The selected invoice does not belong to this project.',
        ];
    }
}
