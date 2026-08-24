<?php

namespace App\Http\Requests\EmployeeType;

use App\Enums\PayScheme;
use App\Models\EmployeeType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreEmployeeTypeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', EmployeeType::class) ?? false;
    }

    public function rules(): array
    {
        return [
            'code' => ['required', 'string', 'max:32', 'unique:employee_types,code'],
            'name' => ['required', 'string', 'max:64'],
            'pay_scheme' => ['required', Rule::enum(PayScheme::class)],
            'description' => ['nullable', 'string'],
            'is_active' => ['nullable', 'boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:65535'],
        ];
    }
}
