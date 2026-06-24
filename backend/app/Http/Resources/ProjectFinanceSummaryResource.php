<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProjectFinanceSummaryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'contract_price_piasters' => $this->resource['contract_price_piasters'],
            'total_paid_piasters' => $this->resource['total_paid_piasters'],
            'total_drafted_piasters' => $this->resource['total_drafted_piasters'] ?? 0,
            'remaining_piasters' => $this->resource['remaining_piasters'],
            'percent_paid' => $this->resource['percent_paid'],
            'payment_count' => $this->resource['payment_count'],
            'collected_count' => $this->resource['collected_count'] ?? $this->resource['payment_count'],
            'draft_count' => $this->resource['draft_count'] ?? 0,
            'attachment_count' => $this->resource['attachment_count'],
            'total_hours' => $this->resource['total_hours'] ?? null,
            'actual_price_piasters' => $this->resource['actual_price_piasters'] ?? null,
            'next_payment_date' => $this->resource['next_payment_date'],
            'next_payment_value_piasters' => $this->resource['next_payment_value_piasters'],
        ];
    }
}
