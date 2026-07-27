<?php

namespace App\Http\Requests\Leave;

use App\Http\Requests\BaseFormRequest;
use App\Models\EmployeeLeaveBalance;

/**
 * Yearly allocation run: create the missing balance rows for every
 * active employee from each type's default_days_per_year. Idempotent —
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
        ];
    }
}
