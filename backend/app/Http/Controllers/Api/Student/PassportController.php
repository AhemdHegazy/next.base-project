<?php

namespace App\Http\Controllers\Api\Student;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\PassportRecord;
use Illuminate\Http\JsonResponse;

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

    private function passportData(PassportRecord $p): array
    {
        return [
            'uuid'             => $p->uuid,
            'score_percentage' => (float) $p->score_percentage,
            'issued_at'        => $p->issued_at?->toISOString(),
            'category'         => $p->category ? ['id' => $p->category->id, 'name_ar' => $p->category->name_ar] : null,
            'fields'           => $p->fields_json ?? [],
            'pdf_path'         => $p->pdf_path,
            'badge_path'       => $p->badge_path,
            'public_url'       => url("/passport/{$p->uuid}"),
        ];
    }
}
