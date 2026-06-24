<?php

namespace App\Http\Resources;

use App\Models\InvoiceBranding;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

/**
 * @mixin InvoiceBranding
 */
class InvoiceBrandingResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'signature_html' => $this->signature_html,
            'footer_html' => $this->footer_html,
            'logo_path' => $this->logo_path,
            'logo_url' => $this->logo_path
                ? Storage::disk('public')->url($this->logo_path)
                : null,
            'footer_logo_path' => $this->footer_logo_path,
            'footer_logo_url' => $this->footer_logo_path
                ? Storage::disk('public')->url($this->footer_logo_path)
                : null,
            'stamp_path' => $this->stamp_path,
            'stamp_url' => $this->stamp_path
                ? Storage::disk('public')->url($this->stamp_path)
                : null,
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
