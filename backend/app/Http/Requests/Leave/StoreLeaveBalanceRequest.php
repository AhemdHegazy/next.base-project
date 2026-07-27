<?php

namespace App\Http\Requests\Leave;

use App\Http\Requests\BaseFormRequest;
use App\Models\EmployeeLeaveBalance;

/** Admin creates one (employee, type, year) balance allocation. */
class StoreLeaveBalanceRequest extends BaseFormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('manage', EmployeeLeaveBalance::class) ?? false;
    }

    public function rules(): array
    {
        return [
            'leave_type_id' => ['required', 'uuid', 'exists:leave_types,id'],
            'year' => ['required', 'integer', 'min:2000', 'max:2100'],
            'allocated_days' => ['required', 'numeric', 'min:0', 'max:365'],
            'carried_forward_days' => ['sometimes', 'numeric', 'min:0', 'max:365'],
            'adjustment_days' => ['sometimes', 'numeric', 'min:-365', 'max:365'],
        ];
    }
}
