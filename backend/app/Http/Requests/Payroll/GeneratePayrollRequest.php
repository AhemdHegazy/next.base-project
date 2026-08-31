<?php

namespace App\Http\Requests\Payroll;

use App\Enums\AccessPermission;
use App\Services\AccessService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class GeneratePayrollRequest extends FormRequest
{
    public function authorize(): bool
    {
        $user = $this->user();
        if (! $user) {
            return false;
        }

        $access = app(AccessService::class);
        if ($access->can($user, AccessPermission::PayrollCreate)) {
            return true;
        }

        $employeeIds = $this->input('employee_ids');

        return $access->can($user, AccessPermission::PayrollCreateSingle)
            && is_array($employeeIds)
            && count($employeeIds) > 0;
    }

    public function rules(): array
    {
        return [
            'period_start' => ['required', 'date', 'date_format:Y-m-d'],
            'period_end' => ['required', 'date', 'date_format:Y-m-d', 'after_or_equal:period_start'],

            'employee_ids' => ['sometimes', 'array'],
            'employee_ids.*' => ['uuid', 'exists:employees,id'],
            'project_ids' => ['sometimes', 'array'],
            'project_ids.*' => ['uuid', 'exists:projects,id'],
            'client_ids' => ['sometimes', 'array'],
            'client_ids.*' => ['uuid', 'exists:clients,id'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v): void {
            $start = $this->input('period_start');
            $end = $this->input('period_end');

            if (! $start || ! $end) {
                return;
            }

            $startDate = \Carbon\Carbon::parse($start)->startOfDay();
            $endDate = \Carbon\Carbon::parse($end)->startOfDay();

            if (! $startDate->isSameDay($startDate->copy()->startOfMonth())) {
                $v->errors()->add('period_start', 'Payroll period must start on the 1st of a calendar month.');
            }

            if (! $endDate->isSameDay($startDate->copy()->endOfMonth()->startOfDay())) {
                $v->errors()->add('period_end', 'Payroll period must end on the last day of the same calendar month.');
            }
        });
    }
}
