<?php

namespace App\Http\Requests\Employee;

use App\Enums\EmployeeStatus;
use App\Enums\EmploymentType;
use App\Models\Employee;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Validates the request body for `PUT /api/v1/employees/{employee}`.
 *
 * Identical to StoreEmployeeRequest except:
 *  - every field is `sometimes` (partial updates allowed)
 *  - unique rules ignore the current row so saving without changing
 *    a unique field doesn't fail validation
 *  - the `account` block is not allowed (use the dedicated
 *    `POST /employees/{id}/create-account` endpoint instead)
 */
class UpdateEmployeeRequest extends FormRequest
{
    public function authorize(): bool
    {
        $employee = $this->route('employee');

        return $employee instanceof Employee
            && ($this->user()?->can('update', $employee) ?? false);
    }

    public function rules(): array
    {
        $employeeId = $this->route('employee')?->id;

        return [
            'employee_code' => [
                'sometimes', 'string', 'max:32',
                Rule::unique('employees', 'employee_code')->ignore($employeeId),
            ],

            'full_name_en' => ['sometimes', 'string', 'max:255'],
            'full_name_ar' => ['sometimes', 'string', 'max:255'],

            'department' => ['sometimes', 'string', 'max:64'],
            // Position is now a FK to the positions reference table.
            'position_id' => ['sometimes', 'nullable', 'uuid', 'exists:positions,id'],

            'employment_type' => ['sometimes', Rule::enum(EmploymentType::class)],

            'hire_date' => ['sometimes', 'date'],
            'graduation_date' => ['sometimes', 'nullable', 'date', 'before_or_equal:hire_date'],

            'basic_salary' => ['sometimes', 'integer', 'min:0'],
            'hourly_rate_piasters' => ['sometimes', 'integer', 'min:0'],

            'phone' => ['sometimes', 'nullable', 'string', 'max:32'],
            'address' => ['sometimes', 'nullable', 'string'],
            'national_id' => [
                'sometimes', 'nullable', 'string', 'max:32',
                Rule::unique('employees', 'national_id')->ignore($employeeId),
            ],

            'status' => ['sometimes', Rule::enum(EmployeeStatus::class)],

            'manager_id' => ['sometimes', 'nullable', 'uuid', 'exists:employees,id'],

            'notes' => ['sometimes', 'nullable', 'string'],
        ];
    }
}
