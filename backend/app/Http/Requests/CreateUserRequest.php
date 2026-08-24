<?php

namespace App\Http\Requests;

use App\Enums\PayScheme;
use App\Models\EmployeeType;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class CreateUserRequest extends BaseFormRequest
{
    public function rules(): array
    {
        return [
            'name' => 'required|string|max:255',
            // Soft-deleted accounts do not reserve email/phone — reuse is
            // allowed until a restore feature lands (then restore must
            // re-check against active rows).
            'email' => ['required', 'email', Rule::unique('users', 'email')->whereNull('deleted_at')],
            'password' => 'required|string|min:6',
            'phone' => ['nullable', 'string', 'max:20', Rule::unique('users', 'phone')->whereNull('deleted_at')],
            'role' => ['required', Rule::in(['user', 'manager', 'admin', 'accountant'])],

            // Optional "also create an employee record" block. When present,
            // the essential HR fields are required; the rest default in the
            // service. Ignored for the accountant role (no employee record).
            'employee' => ['sometimes', 'array'],
            'employee.full_name_en' => ['required_with:employee', 'string', 'max:255'],
            'employee.full_name_ar' => ['required_with:employee', 'string', 'max:255'],
            'employee.department' => ['required_with:employee', 'string', 'max:64'],
            'employee.employee_type_id' => ['required_with:employee', 'uuid', 'exists:employee_types,id'],
            'employee.hire_date' => ['required_with:employee', 'date'],
            'employee.basic_salary' => ['nullable', 'integer', 'min:0'],
            'employee.hourly_rate_piasters' => ['nullable', 'integer', 'min:0'],
            'employee.position_id' => ['sometimes', 'nullable', 'uuid', 'exists:positions,id'],
            'employee.national_id' => [
                'sometimes',
                'nullable',
                'string',
                'max:32',
                Rule::unique('employees', 'national_id')->whereNull('deleted_at'),
            ],
            'employee.manager_id' => ['sometimes', 'nullable', 'uuid', 'exists:employees,id'],
            'employee.address' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v): void {
            $typeId = $this->input('employee.employee_type_id');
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
                if ($this->input('employee.basic_salary') === null) {
                    $v->errors()->add('employee.basic_salary', 'Basic salary is required for full-time employment types.');
                }
            } else {
                if ($this->input('employee.hourly_rate_piasters') === null) {
                    $v->errors()->add('employee.hourly_rate_piasters', 'Hourly rate is required for this employment type.');
                }
            }
        });
    }
}
