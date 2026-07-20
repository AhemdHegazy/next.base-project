<?php

namespace App\Http\Traits;

use App\Models\Journey;
use App\Models\PassportDesign;
use App\Models\PassportRecord;

/**
 * Shared passport presentation resolution for the student and public passport
 * endpoints. Both return the same `design` (images + field positions) and flat
 * `values` blocks the client renders with the shared PassportRender component.
 *
 * The design is resolved by the passport's category on the active journey —
 * mirroring PassportPdfService's own lookup — and `values` follows the same
 * precedence as the certificate blade's $valueMap, so the on-screen overlay,
 * the sample preview and the generated PDF all show the same thing.
 */
trait ResolvesPassportPresentation
{
    /**
     * The design layout for a passport's category on the active journey, or null
     * when there's no category / no active journey / no design (the client then
     * falls back to the plain text passport card).
     *
     * @return array<string, mixed>|null
     */
    protected function passportDesignBlock(PassportRecord $p): ?array
    {
        if (!$p->category_id) {
            return null;
        }

        $journey = Journey::where('is_active', true)->first();
        if (!$journey) {
            return null;
        }

        $design = PassportDesign::where('journey_id', $journey->id)
            ->where('category_id', $p->category_id)
            ->first();

        if (!$design) {
            return null;
        }

        return [
            'cover_image_url' => $design->cover_image_url,
            'inner_image_url' => $design->inner_image_url,
            'badge_image_url' => $design->badge_image_url,
            'cover_color'     => $design->cover_color,
            'field_positions' => $design->field_positions ?? [],
        ];
    }

    /**
     * The six flat values placed on the inner image, with `domain` resolved to
     * the category name (same precedence as the blade's $valueMap).
     *
     * @return array<string, string>
     */
    protected function passportValues(PassportRecord $p): array
    {
        $f = $p->fields_json ?? [];

        // school/city fall back to the student's live location when the frozen
        // fields_json is empty (older passports were issued before the profile
        // carried a school/area, or with the pre-fix null `->name` lookup).
        return [
            'student_name' => $f['student_name'] ?? ($p->student?->name ?? ''),
            'domain'       => $p->category?->name_ar ?? ($f['domain'] ?? ''),
            'school'       => ($f['school'] ?? '') ?: ($p->student?->school?->name_ar ?? ''),
            'city'         => ($f['city'] ?? '') ?: ($p->student?->school?->area?->name_ar ?? $p->student?->area?->name_ar ?? ''),
            'role'         => $f['role'] ?? 'مؤثر مهاري',
            'future_path'  => $f['future_path'] ?? '',
        ];
    }
}
