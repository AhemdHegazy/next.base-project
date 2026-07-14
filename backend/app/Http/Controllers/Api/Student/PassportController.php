<?php

namespace App\Http\Controllers\Api\Student;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\PassportRecord;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Storage;

class PassportController extends Controller
{
    use ApiResponse;

    public function show(): JsonResponse
    {
        $student  = auth()->user();
        $passport = PassportRecord::where('student_id', $student->id)
            ->with('category:id,name_ar,name_en')
            ->first();

        if (!$passport) {
            return $this->successResponse(null);
        }

        return $this->successResponse($this->passportData($passport));
    }

    public function download()
    {
        $student  = auth()->user();
        $passport = PassportRecord::where('student_id', $student->id)->first();
        if (!$passport || !$passport->pdf_path) {
            return $this->errorResponse('لا يوجد ملف جاهز للتحميل', 'NOT_READY', null, 404);
        }

        $disk = Storage::disk('public');
        if (!$disk->exists($passport->pdf_path)) {
            return $this->errorResponse('الملف غير موجود', 'NOT_FOUND', null, 404);
        }

        $name = 'جواز-المعرفة-' . ($passport->fields_json['student_name'] ?? $student->name) . '.pdf';
        return $disk->download($passport->pdf_path, $name);
    }

    private function passportData(PassportRecord $p): array
    {
        return [
            'uuid'             => $p->uuid,
            'score_percentage' => (float) $p->score_percentage,
            'total_score'      => $p->total_score,
            'has_badge'        => (bool) $p->has_badge,
            'issued_at'        => $p->issued_at?->toISOString(),
            'category'         => $p->category ? ['id' => $p->category->id, 'name_ar' => $p->category->name_ar] : null,
            'fields'           => $p->fields_json ?? [],
            'pdf_url'          => $p->pdf_path      ? Storage::disk('public')->url($p->pdf_path)      : null,
            'badge_url'        => $p->badge_path    ? Storage::disk('public')->url($p->badge_path)    : null,
            'public_url'       => url("/passport/{$p->uuid}"),
        ];
    }
}