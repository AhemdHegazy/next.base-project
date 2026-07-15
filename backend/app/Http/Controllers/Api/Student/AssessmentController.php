<?php

namespace App\Http\Controllers\Api\Student;

use App\Domain\Journey\Actions\SyncAssessmentStepSubmission;
use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Activity;
use App\Models\Assessment;
use App\Models\AssessmentAttempt;
use App\Models\Assign;
use App\Models\Journey;
use Illuminate\Http\JsonResponse;

class AssessmentController extends Controller
{
    use ApiResponse;

    public function index(): JsonResponse
    {
        $user = auth()->user();
        $now  = now();

        $assigns = Assign::query()
            ->where('is_active', true)
            ->where(function ($q) use ($now) {
                $q->whereNull('starts_at')->orWhere('starts_at', '<=', $now);
            })
            ->where(function ($q) use ($now) {
                $q->whereNull('ends_at')->orWhere('ends_at', '>=', $now);
            })
            ->where(function ($q) use ($user) {
                $q->where(function ($inner) use ($user) {
                    $inner->where('assignable_type', 'App\\Models\\Department')
                          ->where('assignable_id', $user->department_id);
                })->orWhere(function ($inner) use ($user) {
                    $inner->where('assignable_type', 'App\\Models\\School')
                          ->where('assignable_id', $user->school_id);
                });
            })
            ->with(['assessment:id,title_ar,title_en,description_ar,description_en,duration_minutes,pass_score'])
            ->get();

        $assessmentIds = $assigns->pluck('assessment_id')
            ->merge($this->journeyAssessmentIds())
            ->unique()
            ->filter()
            ->values();

        $latestAttempts = AssessmentAttempt::where('student_id', $user->id)
            ->whereIn('assessment_id', $assessmentIds)
            ->with('level:id,name_ar,name_en,color')
            ->orderByDesc('created_at')
            ->get()
            ->groupBy('assessment_id')
            ->map(fn ($group) => $group->first());

        $fromAssigns = $assigns->map(function ($assign) use ($latestAttempts) {
            return $this->formatAssessmentCard($assign->assessment, $assign->id, $latestAttempts);
        })->filter();

        $assignAssessmentIds = $assigns->pluck('assessment_id')->all();
        $journeyOnly = Assessment::whereIn('id', $this->journeyAssessmentIds())
            ->whereNotIn('id', $assignAssessmentIds)
            ->get()
            ->map(fn ($a) => $this->formatAssessmentCard($a, null, $latestAttempts))
            ->filter();

        return $this->successResponse($fromAssigns->merge($journeyOnly)->values());
    }

    public function show(Assessment $assessment): JsonResponse
    {
        $user = auth()->user();
        $now  = now();

        $assign = $this->findActiveAssign($assessment->id, $user, $now);

        if (! $assign && ! SyncAssessmentStepSubmission::isLinkedToActiveJourney($assessment->id)) {
            return $this->errorResponse('غير مصرح لك بهذا الاختبار', 'UNAUTHORIZED', null, 403);
        }

        // Counts must be scoped to this assessment — a shared domain's questions
        // otherwise total every assessment's, inflating the pre-take summary.
        $assessment->load(['categories' => function ($q) use ($assessment) {
            $scope = fn ($q) => $q->where('assessment_id', $assessment->id)->where('is_active', true);

            $q->withCount(['allQuestions as total_questions' => $scope])
              ->withSum(['allQuestions as total_points' => $scope], 'points')
              ->orderBy('order');
        }]);

        return $this->successResponse([
            'id'             => $assessment->id,
            'title_ar'       => $assessment->title_ar,
            'title_en'       => $assessment->title_en,
            'description_ar' => $assessment->description_ar,
            'description_en' => $assessment->description_en,
            'duration_minutes' => $assessment->duration_minutes,
            'pass_score'     => $assessment->pass_score,
            'categories'     => $assessment->categories->map(fn ($cat) => [
                'id'              => $cat->id,
                'name_ar'         => $cat->name_ar,
                'name_en'         => $cat->name_en,
                'total_questions' => $cat->total_questions,
                'total_points'    => $cat->total_points ?? 0,
            ]),
        ]);
    }

    public function myHistory(): JsonResponse
    {
        $paginator = AssessmentAttempt::where('student_id', auth()->id())
            ->with([
                'assessment:id,title_ar,title_en',
                'level:id,name_ar,name_en,color',
            ])
            ->latest()
            ->paginate(10);

        return $this->paginatedResponse($paginator);
    }

    private function journeyAssessmentIds(): array
    {
        $journey = Journey::where('is_active', true)->first();
        if (! $journey) {
            return [];
        }

        return Activity::query()
            ->where('journey_id', $journey->id)
            ->whereIn('type', ['assessment', 'assessment_pre', 'assessment_post'])
            ->where('is_active', true)
            ->whereHas('phase', fn ($q) => $q->where('is_external', false))
            ->get()
            ->map(fn ($step) => $step->config_json['assessment_id'] ?? null)
            ->filter()
            ->unique()
            ->values()
            ->all();
    }

    private function formatAssessmentCard(?Assessment $assessment, ?int $assignId, $latestAttempts): ?array
    {
        if (! $assessment) {
            return null;
        }

        $attempt = $latestAttempts->get($assessment->id);

        return [
            'assign_id'        => $assignId,
            'id'               => $assessment->id,
            'title_ar'         => $assessment->title_ar,
            'title_en'         => $assessment->title_en,
            'description_ar'   => $assessment->description_ar,
            'description_en'   => $assessment->description_en,
            'duration_minutes' => $assessment->duration_minutes,
            'pass_score'       => $assessment->pass_score,
            'latest_attempt'   => $attempt ? [
                'id'                     => $attempt->id,
                'status'                 => $attempt->status,
                'total_score_percentage' => $attempt->total_score_percentage,
                'passed'                 => $attempt->passed,
                'level'                  => $attempt->level ? [
                    'id'      => $attempt->level->id,
                    'name_ar' => $attempt->level->name_ar,
                    'name_en' => $attempt->level->name_en,
                    'color'   => $attempt->level->color,
                ] : null,
            ] : null,
        ];
    }

    private function findActiveAssign(int $assessmentId, $user, $now): ?Assign
    {
        return Assign::where('assessment_id', $assessmentId)
            ->where('is_active', true)
            ->where(function ($q) use ($now) {
                $q->whereNull('starts_at')->orWhere('starts_at', '<=', $now);
            })
            ->where(function ($q) use ($now) {
                $q->whereNull('ends_at')->orWhere('ends_at', '>=', $now);
            })
            ->where(function ($q) use ($user) {
                $q->where(function ($inner) use ($user) {
                    $inner->where('assignable_type', 'App\\Models\\Department')
                          ->where('assignable_id', $user->department_id);
                })->orWhere(function ($inner) use ($user) {
                    $inner->where('assignable_type', 'App\\Models\\School')
                          ->where('assignable_id', $user->school_id);
                });
            })
            ->first();
    }
}
