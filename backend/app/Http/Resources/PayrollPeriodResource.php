<?php

namespace App\Http\Resources;

use App\Models\PayrollPeriod;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin PayrollPeriod
 */
class PayrollPeriodResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'period_start' => $this->period_start?->toDateString(),
            'period_end' => $this->period_end?->toDateString(),
            'payday' => $this->payday,
            'status' => $this->status?->value,
            'paid_at' => $this->paid_at?->toIso8601String(),
            'paid_by' => $this->paid_by,
            'generated_by' => $this->generated_by,
            'slips_count' => $this->whenCounted('slips'),
            'slips_sum_total_pay_piasters' => $this->whenAggregated('slips', 'total_pay_piasters', 'sum'),
            'slips' => SalarySlipResource::collection($this->whenLoaded('slips')),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
