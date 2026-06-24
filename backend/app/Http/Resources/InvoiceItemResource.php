<?php

namespace App\Http\Resources;

use App\Models\InvoiceItem;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin InvoiceItem
 */
class InvoiceItemResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'position' => $this->position,
            'description' => $this->description,
            'lump_sum_minor_units' => $this->lump_sum_minor_units,
            'billing_percent' => (float) $this->billing_percent,
            'amount_minor_units' => $this->amount_minor_units,
        ];
    }
}
