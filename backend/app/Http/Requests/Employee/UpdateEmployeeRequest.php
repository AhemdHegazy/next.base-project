<?php

namespace App\Http\Requests\Employee;

use App\Enums\EmployeeStatus;
use App\Enums\PayScheme;
use App\Models\Employee;
use App\Models\EmployeeType;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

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
            'position_id' => ['sometimes', 'nullable', 'uuid', 'exists:positions,id'],

            'employee_type_id' => ['sometimes', 'uuid', 'exists:employee_types,id'],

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

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v): void {
            /** @var Employee|null $employee */
            $employee = $this->route('employee');
            $typeId = $this->input('employee_type_id') ?? $employee?->employee_type_id;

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

            $basicSalary = $this->has('basic_salary')
                ? $this->input('basic_salary')
                : $employee?->basic_salary;
            $hourlyRate = $this->has('hourly_rate_piasters')
                ? $this->input('hourly_rate_piasters')
                : $employee?->hourly_rate_piasters;

            if ($scheme === PayScheme::FullTime && ($basicSalary === null || (int) $basicSalary < 0)) {
                $v->errors()->add('basic_salary', 'Basic salary is required for full-time employment types.');
            }

            if ($scheme !== PayScheme::FullTime && ($hourlyRate === null || (int) $hourlyRate <= 0)) {
                if ($this->user()?->isAdmin() || $this->has('hourly_rate_piasters')) {
                    $v->errors()->add('hourly_rate_piasters', 'Hourly rate is required for this employment type.');
                }
            }
        });
    }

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
