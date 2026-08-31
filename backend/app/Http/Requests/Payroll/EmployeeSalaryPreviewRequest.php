<?php

namespace App\Http\Requests\Payroll;

use App\Enums\AccessPermission;
use App\Services\AccessService;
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
        $user = $this->user();

        return $user
            ? app(AccessService::class)->can($user, AccessPermission::PayrollViewEmployee)
            : false;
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

    public function withValidator(\Illuminate\Validation\Validator $validator): void
    {
        $validator->after(function (\Illuminate\Validation\Validator $v): void {
            if ($this->filled('month')) {
                return;
            }

            $from = $this->input('date_from');
            $to = $this->input('date_to');
            if (! $from || ! $to) {
                return;
            }

            $start = \Carbon\Carbon::parse($from)->startOfDay();
            $end = \Carbon\Carbon::parse($to)->startOfDay();
            $expectedEnd = $start->copy()->endOfMonth()->startOfDay();

            if (! $start->isSameDay($start->copy()->startOfMonth()) || ! $end->isSameDay($expectedEnd)) {
                $v->errors()->add('date_from', 'Salary preview requires a full calendar month (1st through last day).');
            }
        });
    }
}
