<?php

namespace App\Http\Controllers\Api\Public;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Http\Traits\ResolvesPassportPresentation;
use App\Models\Journey;
use App\Models\PassportDesign;
use App\Models\PassportRecord;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PassportController extends Controller
{
    use ApiResponse;
    use ResolvesPassportPresentation;

    public function show(string $uuid): JsonResponse
    {
        $passport = PassportRecord::where('uuid', $uuid)
            ->with(['student.school.area', 'student.area', 'category:id,name_ar,name_en'])
            ->firstOrFail();

        return $this->successResponse([
            'uuid'             => $passport->uuid,
            'score_percentage' => (float) $passport->score_percentage,
            'total_score'      => $passport->total_score,
            'has_badge'        => (bool) $passport->has_badge,
            'issued_at'        => $passport->issued_at?->toISOString(),
            'student_name'     => $passport->student?->name ?? $passport->fields_json['student_name'] ?? '',
            'category'         => $passport->category ? ['id' => $passport->category->id, 'name_ar' => $passport->category->name_ar] : null,
            'fields'           => $passport->fields_json ?? [],
            'pdf_url'          => $passport->pdf_path   ? Storage::disk('public')->url($passport->pdf_path)   : null,
            'badge_url'        => $passport->badge_path ? Storage::disk('public')->url($passport->badge_path) : null,
            'design'           => $this->passportDesignBlock($passport),
            'values'           => $this->passportValues($passport),
        ]);
    }

    /**
     * Stream a passport design image (cover / inner / badge) through the API so it
     * carries the CORS headers the public /storage URL lacks. The viewer fetches
     * these as same-origin blobs to rasterize the passport pages / badge onto a
     * canvas without tainting it. Keyed by the passport uuid — the same token the
     * public page is already shared with — so no auth is needed.
     */
    public function asset(string $uuid, string $which): StreamedResponse
    {
        abort_unless(in_array($which, ['cover', 'inner', 'badge'], true), 404);

        $passport = PassportRecord::where('uuid', $uuid)->firstOrFail();
        abort_unless($passport->category_id, 404);

        $journey = Journey::where('is_active', true)->first();
        abort_unless($journey, 404);

        $design = PassportDesign::where('journey_id', $journey->id)
            ->where('category_id', $passport->category_id)
            ->first();
        abort_unless($design, 404);

        $path = match ($which) {
            'cover' => $design->cover_image_path,
            'inner' => $design->inner_image_path,
            'badge' => $design->badge_image_path,
        };
        abort_unless($path, 404);

        $disk = Storage::disk('public');
        abort_unless($disk->exists($path), 404);

        return $disk->response($path); // inline
    }
}