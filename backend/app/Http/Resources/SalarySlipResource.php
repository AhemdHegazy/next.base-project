<?php

namespace App\Http\Resources;

use App\Models\SalarySlip;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin SalarySlip
 */
class SalarySlipResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'payroll_period_id' => $this->payroll_period_id,
            'employee_id' => $this->employee_id,
            'employee' => $this->whenLoaded('employee', fn () => [
                'id' => $this->employee->id,
                'employee_code' => $this->employee->employee_code,
                'full_name_en' => $this->employee->full_name_en,
                'full_name_ar' => $this->employee->full_name_ar,
                'display_name' => $this->employee->display_name,
                'hourly_rate_piasters' => (int) $this->employee->hourly_rate_piasters,
            ]),
            'hourly_rate_piasters' => (int) $this->hourly_rate_piasters,
            'overtime_multiplier' => (float) $this->overtime_multiplier,
            'regular_hours' => (float) $this->regular_hours,
            'overtime_hours' => (float) $this->overtime_hours,
            'regular_pay_piasters' => (int) $this->regular_pay_piasters,
            'overtime_pay_piasters' => (int) $this->overtime_pay_piasters,
            'total_pay_piasters' => (int) $this->total_pay_piasters,
            'status' => $this->status?->value,
            'paid_at' => $this->paid_at?->toIso8601String(),
            'paid_by' => $this->paid_by,
            'notes' => $this->notes,
            'lines' => SalarySlipLineResource::collection($this->whenLoaded('lines')),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
