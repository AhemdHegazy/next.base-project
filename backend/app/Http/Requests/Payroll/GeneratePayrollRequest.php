<?php

namespace App\Http\Requests\Payroll;

use Illuminate\Foundation\Http\FormRequest;

class GeneratePayrollRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasRole('admin') ?? false;
    }

    public function rules(): array
    {
        return [
            'period_start' => ['required', 'date', 'date_format:Y-m-d'],
            'period_end' => ['required', 'date', 'date_format:Y-m-d', 'after:period_start'],

            // Optional scoping filters — all composable; when none are
            // supplied generation includes every approved hour in range.
            'employee_ids' => ['sometimes', 'array'],
            'employee_ids.*' => ['uuid', 'exists:employees,id'],
            'project_ids' => ['sometimes', 'array'],
            'project_ids.*' => ['uuid', 'exists:projects,id'],
            'client_ids' => ['sometimes', 'array'],
            'client_ids.*' => ['uuid', 'exists:clients,id'],
        ];
    }
}
