<?php

namespace App\Http\Requests\EmployeeType;

use App\Enums\PayScheme;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateEmployeeTypeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('update', $this->route('employee_type')) ?? false;
    }

    public function rules(): array
    {
        $id = $this->route('employee_type')?->id;

        return [
            'code' => [
                'sometimes',
                'required',
                'string',
                'max:32',
                Rule::unique('employee_types', 'code')->ignore($id),
            ],
            'name' => ['sometimes', 'required', 'string', 'max:64'],
            'pay_scheme' => ['sometimes', 'required', Rule::enum(PayScheme::class)],
            'description' => ['sometimes', 'nullable', 'string'],
            'is_active' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:65535'],
        ];
    }
}
