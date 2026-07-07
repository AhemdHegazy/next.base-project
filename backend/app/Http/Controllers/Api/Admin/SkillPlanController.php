<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Domain\Journey\Services\SkillPlanLoader;
use App\Models\Plan;
use App\Models\StepSubmission;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SkillPlanController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $request->validate([
            'journey_id' => 'nullable|integer',
            'status'     => 'nullable|in:not_started,in_progress,submitted,approved',
            'student'    => 'nullable|string|max:255',
            'date_from'  => 'nullable|date',
            'date_to'    => 'nullable|date',
            'page'       => 'nullable|integer|min:1',
            'per_page'   => 'nullable|integer|min:1|max:100',
        ]);

        $perPage = (int) ($request->input('per_page', 20));

        $query = Plan::query()
            ->with([
                'student:id,name,email',
                'journey:id,title_ar,title_en',
                'step:id,title_ar,type',
                'assessmentAttempt:id,assessment_id,total_score_percentage,level_id,passed,status',
                'stepSubmission:id,status,approved_at,grade_awarded,teacher_note_ar',
            ])
            ->orderByDesc('updated_at');

        if ($journeyId = $request->input('journey_id')) {
            $query->where('journey_id', $journeyId);
        }

        if ($status = $request->input('status')) {
            $query->whereHas('stepSubmission', fn ($q) => $q->where('status', $status));
        }

        if ($search = trim((string) $request->input('student'))) {
            $query->whereHas('student', function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('email', 'like', "%{$search}%");
            });
        }

        if ($dateFrom = $request->input('date_from')) {
            $query->whereDate('updated_at', '>=', $dateFrom);
        }
        if ($dateTo = $request->input('date_to')) {
            $query->whereDate('updated_at', '<=', $dateTo);
        }

        $paginator = $query->paginate($perPage);

        $items = collect($paginator->items())->map(fn (Plan $plan) => $this->planListItem($plan))->all();

        return $this->successResponse([
            'data' => $items,
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page'    => $paginator->lastPage(),
                'per_page'     => $paginator->perPage(),
                'total'        => $paginator->total(),
            ],
        ]);
    }

    public function show(int $planId): JsonResponse
    {
        $plan = Plan::with([
            'student:id,name,email',
            'journey:id,title_ar,title_en',
            'step:id,title_ar,type,config_json',
            'assessmentAttempt:id,assessment_id,total_score_percentage,level_id,passed,status,completed_at',
            'stepSubmission:id,status,approved_at,grade_awarded,teacher_note_ar,approved_by',
            'sections',
            'works',
        ])->findOrFail($planId);

        $payload = app(SkillPlanLoader::class)->load($plan->student_id, $plan->step);

        return $this->successResponse([
            'plan'               => $payload['plan'],
            'assessment_summary' => $payload['assessment_summary'],
            'plan_options'       => $payload['plan_options'],
            'student'            => $plan->student ? [
                'id'    => $plan->student->id,
                'name'  => $plan->student->name,
                'email' => $plan->student->email,
            ] : null,
            'journey' => $plan->journey ? [
                'id'       => $plan->journey->id,
                'title_ar' => $plan->journey->title_ar,
                'title_en' => $plan->journey->title_en,
            ] : null,
            'step' => $plan->step ? [
                'id'          => $plan->step->id,
                'title_ar'    => $plan->step->title_ar,
                'type'        => $plan->step->type,
                'config_json' => $plan->step->config_json,
            ] : null,
            'submission' => $plan->stepSubmission ? [
                'id'              => $plan->stepSubmission->id,
                'status'          => $plan->stepSubmission->status,
                'grade_awarded'   => $plan->stepSubmission->grade_awarded,
                'teacher_note_ar' => $plan->stepSubmission->teacher_note_ar,
                'approved_at'     => $plan->stepSubmission->approved_at?->toISOString(),
            ] : null,
        ]);
    }

    public function destroy(int $planId): JsonResponse
    {
        $plan = Plan::findOrFail($planId);
        $plan->delete();

        return $this->successResponse(null, 'تم حذف الخطة');
    }

    public function updateNote(Request $request, int $planId): JsonResponse
    {
        $data = $request->validate([
            'comment' => 'nullable|string|max:5000',
        ]);

        $plan = Plan::findOrFail($planId);
        $plan->update(['comment' => $data['comment'] ?? null]);

        return $this->successResponse(['id' => $plan->id, 'comment' => $plan->comment], 'تم تحديث ملاحظة الخطة');
    }

    private function planListItem(Plan $plan): array
    {
        $attempt = $plan->assessmentAttempt;
        $submission = $plan->stepSubmission;

        return [
            'id'                  => $plan->id,
            'student'             => $plan->student ? [
                'id'    => $plan->student->id,
                'name'  => $plan->student->name,
                'email' => $plan->student->email,
            ] : null,
            'journey'             => $plan->journey ? [
                'id'       => $plan->journey->id,
                'title_ar' => $plan->journey->title_ar,
            ] : null,
            'step'                => $plan->step ? [
                'id'       => $plan->step->id,
                'title_ar' => $plan->step->title_ar,
                'type'     => $plan->step->type,
            ] : null,
            'seeding_assessment'  => $attempt ? [
                'id'           => $attempt->assessment_id,
                'score_percent' => $attempt->total_score_percentage,
                'passed'       => $attempt->passed,
                'status'       => $attempt->status,
            ] : null,
            'status'              => $submission?->status ?? 'not_started',
            'grade_awarded'       => $submission?->grade_awarded,
            'teacher_note_ar'     => $submission?->teacher_note_ar,
            'approved_at'         => $submission?->approved_at?->toISOString(),
            'updated_at'          => $plan->updated_at?->toISOString(),
        ];
    }
}