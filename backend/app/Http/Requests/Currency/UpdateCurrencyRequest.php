<?php

namespace App\Http\Requests\Currency;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateCurrencyRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('update', $this->route('currency')) ?? false;
    }

    public function rules(): array
    {
        $currencyId = $this->route('currency')?->id;

        return [
            'code' => [
                'sometimes',
                'required',
                'string',
                'size:3',
                'alpha',
                Rule::unique('currencies', 'code')->ignore($currencyId),
            ],
            'name' => ['sometimes', 'required', 'string', 'max:64'],
            'symbol' => ['sometimes', 'required', 'string', 'max:8'],
            'decimals' => ['sometimes', 'integer', 'min:0', 'max:4'],
            'is_default' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
