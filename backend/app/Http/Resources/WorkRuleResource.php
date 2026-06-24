<?php

namespace App\Http\Resources;

use App\Models\WorkRule;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin WorkRule
 */
class WorkRuleResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'standard_hours_per_day' => (float) $this->standard_hours_per_day,
            'standard_working_days_per_month' => (int) $this->standard_working_days_per_month,
            'overtime_multiplier' => (float) $this->overtime_multiplier,
            'weekend_days' => array_map('intval', $this->weekend_days ?? WorkRule::DEFAULT_WEEKEND_DAYS),
            'payday' => $this->payday,
            'updated_by' => $this->updated_by,
            'updated_at' => $this->updated_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
