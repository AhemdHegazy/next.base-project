<?php

namespace App\Http\Resources;

use App\Models\Invoice;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

/**
 * @mixin Invoice
 */
class InvoiceResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'project_id' => $this->project_id,
            'client_id' => $this->client_id,
            'currency_id' => $this->currency_id,
            'bank_account_id' => $this->bank_account_id,

            'invoice_number' => $this->invoice_number,
            'subject' => $this->subject,
            'invoice_date' => $this->invoice_date?->toDateString(),

            'taxable' => (bool) $this->taxable,
            'vat_applicable' => (bool) $this->vat_applicable,
            'vat_percent' => (float) $this->vat_percent,
            'tax_treatment' => $this->resolveTaxTreatment(),

            'subtotal_minor_units' => $this->subtotal_minor_units,
            'vat_minor_units' => $this->vat_minor_units,
            'total_minor_units' => $this->total_minor_units,

            'signature_html' => $this->signature_html_snapshot,
            'footer_html' => $this->footer_html_snapshot,
            'logo_path' => $this->logo_path_snapshot,
            'logo_url' => $this->logo_path_snapshot
                ? Storage::disk('public')->url($this->logo_path_snapshot)
                : null,
            'footer_logo_path' => $this->footer_logo_path_snapshot,
            'footer_logo_url' => $this->footer_logo_path_snapshot
                ? Storage::disk('public')->url($this->footer_logo_path_snapshot)
                : null,

            'status' => $this->status->value,
            'sent_at' => $this->sent_at?->toIso8601String(),
            'paid_at' => $this->paid_at?->toIso8601String(),

            'client' => $this->whenLoaded('client', fn () => [
                'id' => $this->client->id,
                'name' => $this->client->name ?? null,
                'email' => $this->client->email ?? null,
            ]),
            'currency' => new CurrencyResource($this->whenLoaded('currency')),
            'bank_account' => new BankAccountResource($this->whenLoaded('bankAccount')),
            'items' => InvoiceItemResource::collection($this->whenLoaded('items')),
            'created_by' => $this->whenLoaded('createdBy', fn () => $this->createdBy ? [
                'id' => $this->createdBy->id,
                'name' => $this->createdBy->name,
            ] : null),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }

    /**
     * Collapse `taxable` + `vat_applicable` into the three discrete
     * states the UI radio group works with.
     */
    private function resolveTaxTreatment(): string
    {
        if (! $this->taxable) {
            return 'not_taxable';
        }
        return $this->vat_applicable ? 'taxable_with_vat' : 'taxable_no_vat';
    }
}
