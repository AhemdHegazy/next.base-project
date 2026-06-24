<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProjectPaymentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'amount_piasters' => $this->amount_piasters,
            'paid_on' => $this->paid_on->toDateString(),
            'collected' => (bool) $this->collected,
            'note' => $this->note,
            'invoice_id' => $this->invoice_id,
            'invoice' => $this->when(
                $this->relationLoaded('invoice') && $this->invoice,
                fn () => [
                    'id' => $this->invoice->id,
                    'invoice_number' => $this->invoice->invoice_number,
                    'status' => $this->invoice->status,
                    'total_minor_units' => $this->invoice->total_minor_units,
                    'invoice_date' => $this->invoice->invoice_date?->toDateString(),
                    'currency' => $this->invoice->currency ? [
                        'code' => $this->invoice->currency->code,
                        'decimals' => $this->invoice->currency->decimals,
                    ] : null,
                ],
            ),
            'attachment' => new ProjectAttachmentResource($this->whenLoaded('attachment')),
            'created_by' => $this->whenLoaded('createdBy', fn () => $this->createdBy ? [
                'id' => $this->createdBy->id,
                'name' => $this->createdBy->name,
            ] : null),
            'created_at' => $this->created_at->toIso8601String(),
        ];
    }
}
