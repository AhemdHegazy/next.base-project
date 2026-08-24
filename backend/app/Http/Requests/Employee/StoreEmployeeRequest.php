<?php

namespace App\Http\Requests\Employee;

use App\Enums\EmployeeStatus;
use App\Enums\PayScheme;
use App\Models\Employee;
use App\Models\EmployeeType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Validates the request body for `POST /api/v1/employees`.
 */
class StoreEmployeeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Employee::class) ?? false;
    }

    public function rules(): array
    {
        return [
            'employee_code' => [
                'nullable',
                'string',
                'max:32',
                Rule::unique('employees', 'employee_code')->whereNull('deleted_at'),
            ],

            'full_name_en' => ['required', 'string', 'max:255'],
            'full_name_ar' => ['required', 'string', 'max:255'],

            'department' => ['required', 'string', 'max:64'],
            'position_id' => ['nullable', 'uuid', 'exists:positions,id'],

            'employee_type_id' => ['required', 'uuid', 'exists:employee_types,id'],

            'hire_date' => ['required', 'date'],
            'graduation_date' => ['nullable', 'date', 'before_or_equal:hire_date'],

            'basic_salary' => ['nullable', 'integer', 'min:0'],
            'hourly_rate_piasters' => ['nullable', 'integer', 'min:0'],

            'phone' => ['nullable', 'string', 'max:32'],
            'address' => ['nullable', 'string'],
            'national_id' => [
                'nullable',
                'string',
                'max:32',
                Rule::unique('employees', 'national_id')->whereNull('deleted_at'),
            ],

            'status' => ['nullable', Rule::enum(EmployeeStatus::class)],
            'manager_id' => ['nullable', 'uuid', 'exists:employees,id'],
            'notes' => ['nullable', 'string'],

            'account' => ['sometimes', 'array'],
            'account.email' => [
                'required_with:account',
                'email',
                'max:255',
                Rule::unique('users', 'email')->whereNull('deleted_at'),
            ],
            'account.role' => ['required_with:account', Rule::in(['user', 'manager', 'admin'])],
            'account.password' => ['nullable', 'string', 'min:8', 'max:128'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v): void {
            $typeId = $this->input('employee_type_id');
            if (! $typeId) {
                return;
            }

            $type = EmployeeType::query()->find($typeId);
            if (! $type) {
                return;
            }

            $scheme = $type->pay_scheme instanceof PayScheme
                ? $type->pay_scheme
                : PayScheme::tryFrom($type->pay_scheme);

            if ($scheme === PayScheme::FullTime) {
                if ($this->input('basic_salary') === null) {
                    $v->errors()->add('basic_salary', 'Basic salary is required for full-time employment types.');
                }
            } else {
                if ($this->input('hourly_rate_piasters') === null) {
                    $v->errors()->add('hourly_rate_piasters', 'Hourly rate is required for this employment type.');
                }
            }
        });
    }

    public function messages(): array
    {
        return [
            'basic_salary.integer' => 'Basic salary must be provided as integer piasters (1 EGP = 100 piasters).',
            'hourly_rate_piasters.integer' => 'Hourly rate must be provided as integer piasters (1 EGP = 100 piasters).',
        ];
    }
}
