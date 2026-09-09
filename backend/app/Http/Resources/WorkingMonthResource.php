<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One calendar month's payroll period: the working days it contains and
 * the hour commitment those days imply.
 *
 * Built by WorkRuleController::months() from WorkingMonthCalculator, so
 * these are the same numbers payroll and the overtime classification
 * use — weekends and public holidays excluded.
 *
 * @property-read array<string, mixed> $resource
 */
class WorkingMonthResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'year' => (int) $this->resource['year'],
            'month' => (int) $this->resource['month'],
            /** `YYYY-MM`. */
            'key' => $this->resource['key'],
            'label' => $this->resource['label'],
            'short_label' => $this->resource['short_label'],
            'start_date' => $this->resource['start_date'],
            'end_date' => $this->resource['end_date'],
            'working_days' => (int) $this->resource['working_days'],
            'full_time_month_hours' => (float) $this->resource['full_time_hours'],
            'part_time_month_hours' => (float) $this->resource['part_time_hours'],
            'public_holidays' => (int) $this->resource['public_holidays'],
            'holidays' => $this->resource['holidays'] ?? [],
            'is_current' => (bool) $this->resource['is_current'],
        ];
    }
}
