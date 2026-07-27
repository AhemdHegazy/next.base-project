<?php

namespace App\Http\Requests\Leave;

use App\Http\Requests\BaseFormRequest;
use App\Models\EmployeeLeaveBalance;

/**
 * Manual balance edit — a reason is mandatory because every change is
 * written to the leave_balance_adjustments audit trail.
 */
class UpdateLeaveBalanceRequest extends BaseFormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('manage', EmployeeLeaveBalance::class) ?? false;
    }

    public function rules(): array
    {
        return [
            'allocated_days' => ['sometimes', 'numeric', 'min:0', 'max:365'],
            'carried_forward_days' => ['sometimes', 'numeric', 'min:0', 'max:365'],
            'adjustment_days' => ['sometimes', 'numeric', 'min:-365', 'max:365'],
            'reason' => ['required', 'string', 'min:3', 'max:2000'],
        ];
    }
}
