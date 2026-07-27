<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\EmployeeLeaveBalance
 */
class EmployeeLeaveBalanceResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'employee_id' => $this->employee_id,
            'employee' => $this->whenLoaded('employee', fn () => $this->employee ? [
                'id' => $this->employee->id,
                'employee_code' => $this->employee->employee_code,
                'display_name' => $this->employee->display_name,
                'department' => $this->employee->department,
            ] : null),
            'leave_type_id' => $this->leave_type_id,
            'leave_type' => $this->whenLoaded('leaveType', fn () => $this->leaveType ? [
                'id' => $this->leaveType->id,
                'code' => $this->leaveType->code,
                'name_en' => $this->leaveType->name_en,
                'name_ar' => $this->leaveType->name_ar,
                'color' => $this->leaveType->color,
                'is_active' => (bool) $this->leaveType->is_active,
                'allow_negative_balance' => (bool) $this->leaveType->allow_negative_balance,
                'deduct_from_balance' => (bool) $this->leaveType->deduct_from_balance,
            ] : null),
            'year' => (int) $this->year,
            'allocated_days' => (float) $this->allocated_days,
            'carried_forward_days' => (float) $this->carried_forward_days,
            'adjustment_days' => (float) $this->adjustment_days,
            'used_days' => (float) $this->used_days,
            'pending_days' => (float) $this->pending_days,
            // Derived: allocated + carried + adjustment − used − pending.
            'available_days' => $this->available_days,
            'total_entitlement' => $this->total_entitlement,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
