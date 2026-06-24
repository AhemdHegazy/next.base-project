<?php

namespace App\Http\Requests\Payroll;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Validates the query string for the per-employee Salary-tab preview
 * (FEAT-003). The caller picks the period one of two ways:
 *   - `month=YYYY-MM`                          → the whole calendar month
 *   - `date_from=YYYY-MM-DD&date_to=YYYY-MM-DD` → an explicit inclusive range
 *
 * At least one of `month` / `date_from` must be present. The endpoint is
 * read-only and admin-only (route `role:admin` + controller `generate`
 * policy); this request mirrors the rest of the Payroll module by gating on
 * the admin role.
 */
class EmployeeSalaryPreviewRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasRole('admin') ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'month' => ['required_without:date_from', 'nullable', 'date_format:Y-m'],
            'date_from' => ['required_without:month', 'nullable', 'date_format:Y-m-d'],
            'date_to' => ['required_with:date_from', 'nullable', 'date_format:Y-m-d', 'after_or_equal:date_from'],
        ];
    }
}
