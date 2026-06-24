<?php

namespace App\Http\Requests\BankAccount;

use Illuminate\Foundation\Http\FormRequest;

class UpdateBankAccountRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('update', $this->route('bankAccount')) ?? false;
    }

    public function rules(): array
    {
        return [
            'account_name' => ['sometimes', 'required', 'string', 'max:128'],
            'bank_name' => ['sometimes', 'required', 'string', 'max:128'],
            'branch' => ['nullable', 'string', 'max:128'],
            'account_number' => ['sometimes', 'required', 'string', 'max:64'],
            'iban' => ['nullable', 'string', 'max:64'],
            'swift_bic' => ['nullable', 'string', 'max:32'],
            'currency_id' => ['sometimes', 'required', 'uuid', 'exists:currencies,id'],
            'is_default' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
            'extra_info' => ['nullable', 'string', 'max:500'],
        ];
    }
}
