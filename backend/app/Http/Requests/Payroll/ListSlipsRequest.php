<?php

namespace App\Http\Requests\Payroll;

use App\Enums\SalarySlipStatus;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Validates the query-string filters for the period salary-slip listing
 * (and the Employees-tab + bulk exports, which honour the same filters).
 *
 * Every filter is optional and composable — when none are supplied the
 * listing returns every slip in the period. Scoping to the period itself
 * is handled by the route-model-bound {period}; this request only
 * sanitises the shape of the incoming filters.
 *
 * Money ranges arrive as integer piasters (the frontend converts the
 * EGP the user types ×100) so they compare directly against
 * salary_slips.total_pay_piasters.
 */
class ListSlipsRequest extends FormRequest
{
    public function authorize(): bool
    {
        // Read access for admin + accountant (FEAT-010). This request also backs
        // the admin-only Excel exports, but those routes carry `role:admin`
        // middleware that blocks accountants before this runs — so widening here
        // can't open exports to accountants.
        $user = $this->user();

        return (bool) ($user?->hasRole('admin') || $user?->hasRole('accountant'));
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'search' => ['sometimes', 'string', 'max:255'],
            'status' => ['sometimes', Rule::enum(SalarySlipStatus::class)],
            'project_id' => ['sometimes', 'uuid', 'exists:projects,id'],
            'client_id' => ['sometimes', 'uuid', 'exists:clients,id'],
            'has_overtime' => ['sometimes', 'boolean'],
            'min_hours' => ['sometimes', 'numeric', 'min:0'],
            'max_hours' => ['sometimes', 'numeric', 'min:0'],
            'min_pay_piasters' => ['sometimes', 'integer', 'min:0'],
            'max_pay_piasters' => ['sometimes', 'integer', 'min:0'],
            'sort' => ['sometimes', Rule::in(['name', 'total_hours', 'total_pay', 'status'])],
            'direction' => ['sometimes', Rule::in(['asc', 'desc'])],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }

    /**
     * Enforce min <= max for each range, but only when BOTH bounds are
     * supplied — a lone min or max is a valid open-ended range. (A plain
     * `gte:min_hours` rule would error when only the max is present.)
     */
    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            if ($this->filled('min_hours') && $this->filled('max_hours')
                && (float) $this->input('max_hours') < (float) $this->input('min_hours')) {
                $validator->errors()->add('max_hours', 'The max hours must be greater than or equal to the min hours.');
            }

            if ($this->filled('min_pay_piasters') && $this->filled('max_pay_piasters')
                && (int) $this->input('max_pay_piasters') < (int) $this->input('min_pay_piasters')) {
                $validator->errors()->add('max_pay_piasters', 'The max pay must be greater than or equal to the min pay.');
            }
        });
    }
}
