<?php

namespace App\Http\Controllers\Api\Teacher;

use App\Domain\Journey\Services\GuidedReadingCategoryLoader;
use App\Domain\Journey\Services\SkillPlanLoader;
use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Jobs\CheckPassportEligibility;
use App\Models\Plan;
use App\Models\StepSubmission;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SubmissionController extends Controller
{
    use ApiResponse;

    public function show(int $submissionId): JsonResponse
    {
        $teacher = auth()->user();
        $sub = StepSubmission::with(['student:id,name', 'step'])
            ->findOrFail($submissionId);

        abort_unless($teacher->students()->where('users.id', $sub->student_id)->exists(), 403);

        $contentJson = $sub->content_json;
        if ($sub->step?->type === 'guided_reading' && $contentJson) {
            $contentJson = app(GuidedReadingCategoryLoader::class)->enrichContent($contentJson, $sub->student_id, $sub->step);
        }

        $readingCategories = $sub->step?->type === 'guided_reading'
            ? app(GuidedReadingCategoryLoader::class)->load($sub->student_id, $sub->step)
            : null;

        $planPayload = null;
        if ($sub->step?->type === 'skill_plan') {
            $payload = app(SkillPlanLoader::class)->load($sub->student_id, $sub->step);
            $planPayload = [
                'plan'               => $payload['plan'],
                'assessment_summary' => $payload['assessment_summary'],
                'plan_options'       => $payload['plan_options'],
            ];
        }

        return $this->successResponse([
            'submission' => [
                'id'              => $sub->id,
                'status'          => $sub->status,
                'content_json'    => $contentJson,
                'grade_awarded'   => $sub->grade_awarded,
                'teacher_note_ar' => $sub->teacher_note_ar,
                'approved_at'     => $sub->approved_at?->toISOString(),
                'updated_at'      => $sub->updated_at?->toISOString(),
            ],
            'student' => $sub->student ? ['id' => $sub->student->id, 'name' => $sub->student->name] : null,
            'step'    => $sub->step ? [
                'id'                 => $sub->step->id,
                'title_ar'           => $sub->step->title_ar,
                'type'               => $sub->step->type,
                'is_primary'         => $sub->step->is_primary,
                'grade_upper'        => $sub->step->grade_upper,
                'grade_lower'        => $sub->step->grade_lower,
                'criterion_upper_ar' => $sub->step->criterion_upper_ar,
                'criterion_lower_ar' => $sub->step->criterion_lower_ar,
                'config_json'        => $sub->step->config_json,
            ] : null,
            'reading_categories' => $readingCategories,
            'plan_payload'       => $planPayload,
        ]);
    }

    public function approve(Request $request, int $submissionId): JsonResponse
    {
        $teacher = auth()->user();
        $sub = StepSubmission::with('step')->findOrFail($submissionId);
        abort_unless($teacher->students()->where('users.id', $sub->student_id)->exists(), 403);

        $request->validate([
            'tier'    => 'nullable|in:upper,lower',
            'note_ar' => 'nullable|string|max:2000',
        ]);

        $tier = $sub->step->is_primary ? 'upper' : ($request->input('tier') ?? 'upper');
        abort_if(!$sub->step->is_primary && !in_array($tier, ['upper', 'lower'], true), 422, 'يجب اختيار مستوى الاعتماد');

        $grade = $tier === 'upper'
            ? $sub->step->grade_upper
            : $sub->step->grade_lower;

        $sub->update([
            'status'          => 'approved',
            'grade_awarded'   => $grade,
            'approved_by'     => $teacher->id,
            'approved_at'     => now(),
            'teacher_note_ar' => $request->note_ar,
        ]);

        CheckPassportEligibility::dispatch($sub->student_id);

        return $this->successResponse(['id' => $sub->id, 'status' => 'approved', 'grade_awarded' => $grade]);
    }

    public function revise(Request $request, int $submissionId): JsonResponse
    {
        $teacher = auth()->user();
        $sub = StepSubmission::findOrFail($submissionId);
        abort_unless($teacher->students()->where('users.id', $sub->student_id)->exists(), 403);

        $request->validate(['note_ar' => 'required|string|max:2000']);

        $sub->update([
            'status'          => 'in_progress',
            'teacher_note_ar' => $request->note_ar,
        ]);

        return $this->successResponse(['id' => $sub->id, 'status' => 'in_progress']);
    }
}
