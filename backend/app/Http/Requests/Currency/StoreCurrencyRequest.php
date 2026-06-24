<?php

namespace App\Http\Requests\Currency;

use App\Models\Currency;
use Illuminate\Foundation\Http\FormRequest;

class StoreCurrencyRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Currency::class) ?? false;
    }

    public function rules(): array
    {
        return [
            'code' => ['required', 'string', 'size:3', 'alpha', 'unique:currencies,code'],
            'name' => ['required', 'string', 'max:64'],
            'symbol' => ['required', 'string', 'max:8'],
            'decimals' => ['nullable', 'integer', 'min:0', 'max:4'],
            'is_default' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
        ];
    }
}
