<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\LeaveType
 */
class LeaveTypeResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'name_en' => $this->name_en,
            'name_ar' => $this->name_ar,
            'description' => $this->description,
            'is_paid' => (bool) $this->is_paid,
            'requires_attachment' => (bool) $this->requires_attachment,
            'allow_half_day' => (bool) $this->allow_half_day,
            'allow_negative_balance' => (bool) $this->allow_negative_balance,
            'deduct_from_balance' => (bool) $this->deduct_from_balance,
            'default_days_per_year' => $this->default_days_per_year !== null ? (float) $this->default_days_per_year : null,
            'color' => $this->color,
            'is_active' => (bool) $this->is_active,
            'sort_order' => (int) $this->sort_order,
            // Present only when the controller ran withCount() — the
            // admin screen uses it to disable destructive deletion.
            'requests_count' => $this->whenCounted('leaveRequests'),
            'balances_count' => $this->whenCounted('balances'),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
