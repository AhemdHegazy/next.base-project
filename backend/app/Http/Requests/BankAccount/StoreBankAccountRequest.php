<?php

namespace App\Http\Requests\BankAccount;

use App\Models\BankAccount;
use Illuminate\Foundation\Http\FormRequest;

class StoreBankAccountRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', BankAccount::class) ?? false;
    }

    public function rules(): array
    {
        return [
            'account_name' => ['required', 'string', 'max:128'],
            'bank_name' => ['required', 'string', 'max:128'],
            'branch' => ['nullable', 'string', 'max:128'],
            'account_number' => ['required', 'string', 'max:64'],
            'iban' => ['nullable', 'string', 'max:64'],
            'swift_bic' => ['nullable', 'string', 'max:32'],
            'currency_id' => ['required', 'uuid', 'exists:currencies,id'],
            'is_default' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
            'extra_info' => ['nullable', 'string', 'max:500'],
        ];
    }
}
