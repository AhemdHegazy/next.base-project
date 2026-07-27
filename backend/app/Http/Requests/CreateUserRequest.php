<?php

namespace App\Http\Requests;

use Illuminate\Validation\Rule;

class CreateUserRequest extends BaseFormRequest
{
    public function rules(): array
    {
        return [
            'name' => 'required|string|max:255',
            'email' => 'required|email|unique:users,email',
            'password' => 'required|string|min:6',
            'phone' => ['nullable', 'string', 'max:20', 'unique:users,phone'],
            'role' => ['required', Rule::in(['user', 'manager', 'admin', 'accountant'])],

            // Optional "also create an employee record" block. When present,
            // the essential HR fields are required; the rest default in the
            // service. Ignored for the accountant role (no employee record).
            'employee' => ['sometimes', 'array'],
            'employee.full_name_en' => ['required_with:employee', 'string', 'max:255'],
            'employee.full_name_ar' => ['required_with:employee', 'string', 'max:255'],
            'employee.department' => ['required_with:employee', 'string', 'max:64'],
            'employee.employment_type' => ['required_with:employee', Rule::in(['full_time', 'part_time', 'contract'])],
            'employee.hire_date' => ['required_with:employee', 'date'],
            'employee.basic_salary' => ['required_with:employee', 'integer', 'min:0'], // piasters
            'employee.position_id' => ['sometimes', 'nullable', 'uuid', 'exists:positions,id'],
            'employee.national_id' => ['sometimes', 'nullable', 'string', 'max:32', 'unique:employees,national_id'],
            'employee.manager_id' => ['sometimes', 'nullable', 'uuid', 'exists:employees,id'],
            'employee.address' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ];
    }
}
