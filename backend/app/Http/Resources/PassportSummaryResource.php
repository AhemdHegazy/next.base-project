<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

/**
 * The single passport/badge shape emitted everywhere a student is listed or shown.
 *
 * Wrap a PassportRecord; a missing record is represented by a null `passport` key
 * on the parent payload rather than by this resource.
 *
 * @mixin \App\Models\PassportRecord
 */
class PassportSummaryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'has_passport'  => true,
            'has_badge'     => (bool) $this->has_badge,
            'total_score'   => $this->total_score,
            // المسار المستقبلي / الدور — chosen in the compass, stored on issue.
            'future_path'   => $this->fields_json['future_path'] ?? null,
            'role'          => $this->fields_json['role'] ?? null,
            'badge_url'     => $this->badge_path ? Storage::disk('public')->url($this->badge_path) : null,
            'pdf_url'       => $this->pdf_path ? Storage::disk('public')->url($this->pdf_path) : null,
            'passport_uuid' => $this->uuid,
            'passport_url'  => rtrim((string) config('app.frontend_url'), '/') . '/passport/' . $this->uuid,
        ];
    }
}
