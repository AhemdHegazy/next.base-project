<?php

namespace App\Http\Requests\Leave;

use App\Http\Requests\BaseFormRequest;
use App\Models\EmployeeLeaveBalance;

/**
 * Yearly allocation run: create the missing balance rows for active
 * employees (optionally filtered by login role) from each type's
 * default_days_per_year, or from explicit day overrides. Idempotent —
 * existing rows are never overwritten.
 */
class BulkAllocateLeaveBalancesRequest extends BaseFormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('manage', EmployeeLeaveBalance::class) ?? false;
    }

    public function rules(): array
    {
        return [
            'year' => ['required', 'integer', 'min:2000', 'max:2100'],
            'leave_type_id' => ['sometimes', 'nullable', 'uuid', 'exists:leave_types,id'],
            'roles' => ['sometimes', 'array'],
            'roles.*' => ['string', 'in:user,manager,accountant'],
            'employee_ids' => ['sometimes', 'array'],
            'employee_ids.*' => ['uuid', 'exists:employees,id'],
            'user_ids' => ['sometimes', 'array'],
            'user_ids.*' => ['uuid', 'exists:users,id'],
            'allocated_days' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:365'],
            'carried_forward_days' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:365'],
            'adjustment_days' => ['sometimes', 'nullable', 'numeric', 'min:-365', 'max:365'],
        ];
    }
}
