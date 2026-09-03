<?php

namespace App\Http\Requests\Employee;

use App\Enums\EmployeeStatus;
use App\Enums\EmploymentType;
use App\Models\Employee;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Validates the request body for `POST /api/v1/employees`.
 *
 * Authorization is delegated to `EmployeePolicy::create`. The optional
 * `account` block lets HR provision a login at the same time as
 * creating the employee record — only admins are allowed to set the
 * resulting role.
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
            // Auto-generated server-side if omitted, but admins can override.
            'employee_code' => [
                'nullable',
                'string',
                'max:32',
                Rule::unique('employees', 'employee_code')->whereNull('deleted_at'),
            ],

            'full_name_en' => ['required', 'string', 'max:255'],
            'full_name_ar' => ['required', 'string', 'max:255'],

            'department' => ['required', 'string', 'max:64'],
            // Position is now a FK to the positions reference table.
            'position_id' => ['nullable', 'uuid', 'exists:positions,id'],

            'employment_type' => ['required', Rule::enum(EmploymentType::class)],

            'hire_date' => ['required', 'date'],
            'graduation_date' => ['nullable', 'date', 'before_or_equal:hire_date'],

            // Money is integer piasters end-to-end.
            'basic_salary' => ['required', 'integer', 'min:0'],
            // Optional on create — HR often sets the hourly rate on a
            // follow-up edit once they've decided the OT policy for a
            // new hire. Defaults to 0 at the DB level.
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

            // Optional self-referential reporting line.
            'manager_id' => ['nullable', 'uuid', 'exists:employees,id'],

            'notes' => ['nullable', 'string'],

            // Optional `account` block — provisions a login.
            'account' => ['sometimes', 'array'],
            'account.email' => [
                'required_with:account',
                'email',
                'max:255',
                Rule::unique('users', 'email')->whereNull('deleted_at'),
            ],
            'account.role' => ['required_with:account', Rule::in(['user', 'manager', 'admin'])],
            // Password optional — service generates a temp one if missing.
            'account.password' => ['nullable', 'string', 'min:8', 'max:128'],
        ];
    }

    public function messages(): array
    {
        return [
            'basic_salary.integer' => 'Basic salary must be provided as integer piasters (1 EGP = 100 piasters).',
            'hourly_rate_piasters.integer' => 'Hourly rate must be provided as integer piasters (1 EGP = 100 piasters).',
        ];
    }
}
