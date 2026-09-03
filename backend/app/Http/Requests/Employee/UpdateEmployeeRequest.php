<?php

namespace App\Http\Requests\Employee;

use App\Enums\EmployeeStatus;
use App\Enums\EmploymentType;
use App\Models\Employee;
use Closure;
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
 *  - `basic_salary` / `hourly_rate_piasters` are gated to literal admins
 *    (see `adminOnlyFieldRule()`) — `EmployeePolicy::update()` admits a
 *    manager for any employee in their `ManagerScopeService` reach
 *    (including themselves), and compensation must stay admin-only: it's
 *    hidden from a manager's read entirely (`EmployeeResource`) and this
 *    branch's own docs say managers don't get salary fields. Writing your
 *    own pay is the same class of rule as "no self-approval, ever".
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
                Rule::unique('employees', 'employee_code')->ignore($employeeId)->whereNull('deleted_at'),
            ],

            'full_name_en' => ['sometimes', 'string', 'max:255'],
            'full_name_ar' => ['sometimes', 'string', 'max:255'],

            'department' => ['sometimes', 'string', 'max:64'],
            // Position is now a FK to the positions reference table.
            'position_id' => ['sometimes', 'nullable', 'uuid', 'exists:positions,id'],

            'employment_type' => ['sometimes', Rule::enum(EmploymentType::class)],

            'hire_date' => ['sometimes', 'date'],
            'graduation_date' => ['sometimes', 'nullable', 'date', 'before_or_equal:hire_date'],

            'basic_salary' => ['sometimes', 'integer', 'min:0', $this->adminOnlyFieldRule('basic_salary')],
            'hourly_rate_piasters' => ['sometimes', 'integer', 'min:0', $this->adminOnlyFieldRule('hourly_rate_piasters')],

            'phone' => ['sometimes', 'nullable', 'string', 'max:32'],
            'address' => ['sometimes', 'nullable', 'string'],
            'national_id' => [
                'sometimes', 'nullable', 'string', 'max:32',
                Rule::unique('employees', 'national_id')->ignore($employeeId)->whereNull('deleted_at'),
            ],

            'status' => ['sometimes', Rule::enum(EmployeeStatus::class)],

            'manager_id' => ['sometimes', 'nullable', 'uuid', 'exists:employees,id'],

            'notes' => ['sometimes', 'nullable', 'string'],
        ];
    }

    /**
     * Build a closure rule that rejects the field when a non-admin actor
     * tries to actually CHANGE it — a change check, not a presence check,
     * mirroring `UpdateProjectRequest::adminOnlyFieldRule()`. Compensation
     * is hidden from a manager's read entirely, so unlike the project form
     * there is no shipped manager edit flow that round-trips these two
     * fields today — but the same semantics apply for consistency and so
     * a future manager-facing edit surface that omits/round-trips them
     * doesn't get a nasty surprise: submitting the field is only rejected
     * if it actually differs from what's persisted.
     */
    private function adminOnlyFieldRule(string $field): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail) use ($field): void {
            if ($this->user()?->isAdmin()) {
                return;
            }

            /** @var Employee|null $employee */
            $employee = $this->route('employee');
            $current = $employee?->getAttribute($field);

            $currentInt = ($current === null || $current === '') ? null : (int) $current;
            $submittedInt = ($value === null || $value === '') ? null : (int) $value;

            if ($employee && $currentInt === $submittedInt) {
                return;
            }

            $fail("The {$field} field can only be set by an administrator.");
        };
    }
}
