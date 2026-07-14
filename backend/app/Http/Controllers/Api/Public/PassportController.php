<?php

namespace App\Http\Controllers\Api\Public;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\PassportRecord;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Storage;

class PassportController extends Controller
{
    use ApiResponse;

    public function show(string $uuid): JsonResponse
    {
        $passport = PassportRecord::where('uuid', $uuid)
            ->with(['student:id,name', 'category:id,name_ar,name_en'])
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
        ]);
    }
}