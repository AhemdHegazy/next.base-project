<?php

namespace App\Http\Controllers\Api\Student;

use App\Domain\Passport\Services\PassportPdfService;
use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Http\Traits\ResolvesPassportPresentation;
use App\Models\PassportRecord;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class PassportController extends Controller
{
    use ApiResponse;
    use ResolvesPassportPresentation;

    public function show(): JsonResponse
    {
        $student  = auth()->user();
        $passport = PassportRecord::where('student_id', $student->id)
            ->with(['category:id,name_ar,name_en', 'student.school.area', 'student.area'])
            ->first();

        if (!$passport) {
            return $this->successResponse(null);
        }

        // Heal older records that earned the badge before a design image existed
        // (or for a category whose badge image was never uploaded).
        if ($passport->has_badge && ! $passport->badge_path) {
            app(PassportPdfService::class)->resolveBadge($passport);
            $passport->refresh();
        }

        return $this->successResponse($this->passportData($passport));
    }

    /**
     * Acknowledge a celebration so it never fires again — advances the gate.
     *
     * The level only ever moves up (0→1→2) and is capped at what's earned
     * (2 only when the المؤثر المهاري badge is held), so the client can never
     * mark a celebration for an artifact the student hasn't actually earned.
     * Idempotent: calling it twice with the same level is a no-op.
     */
    public function celebrate(Request $request): JsonResponse
    {
        $data = $request->validate(['level' => 'required|integer|in:1,2']);

        $passport = PassportRecord::where('student_id', auth()->id())->firstOrFail();

        $cap    = $passport->has_badge ? 2 : 1;
        $target = min((int) $data['level'], $cap);
        if ($target > $passport->celebration_level) {
            $passport->update(['celebration_level' => $target]);
        }

        return $this->successResponse(['celebration_level' => (int) $passport->celebration_level]);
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
        // Resolve the design once — it also carries the cover image the header
        // thumbnail wants, so we don't repeat the category/journey lookup.
        $design = $this->passportDesignBlock($p);

        return [
            'uuid'                => $p->uuid,
            'score_percentage'    => (float) $p->score_percentage,
            'total_score'         => $p->total_score,
            'has_badge'           => (bool) $p->has_badge,
            'has_passport'        => true,
            'celebration_level'   => (int) $p->celebration_level,
            'pending_celebration' => $this->pendingCelebration($p),
            'issued_at'           => $p->issued_at?->toISOString(),
            'category'            => $p->category ? ['id' => $p->category->id, 'name_ar' => $p->category->name_ar] : null,
            'fields'              => $p->fields_json ?? [],
            'pdf_url'             => $p->pdf_path   ? Storage::disk('public')->url($p->pdf_path)   : null,
            'badge_url'           => $p->badge_path ? Storage::disk('public')->url($p->badge_path) : null,
            'cover_image_url'     => $design['cover_image_url'] ?? null,
            'public_url'          => url("/passport/{$p->uuid}"),
            'design'              => $design,
            'values'              => $this->passportValues($p),
        ];
    }

    /**
     * What celebration the client still owes, from (has_badge, celebration_level):
     * 'badge' when the badge is earned but not yet celebrated (level < 2),
     * else 'passport' when the passport itself hasn't been celebrated (level < 1),
     * else null. A record existing at all means the passport was earned.
     */
    private function pendingCelebration(PassportRecord $p): ?string
    {
        if ($p->has_badge && $p->celebration_level < 2) {
            return 'badge';
        }
        if ($p->celebration_level < 1) {
            return 'passport';
        }

        return null;
    }
}