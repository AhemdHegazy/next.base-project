<?php

namespace App\Http\Controllers\Api\Student;

use App\Domain\Assessments\Actions\SaveAnswer;
use App\Domain\Assessments\Actions\StartAttempt;
use App\Domain\Assessments\Actions\SubmitAttempt;
use App\Domain\Assessments\Services\AssessmentScoringService;
use App\Domain\Journey\Actions\SyncAssessmentStepSubmission;
use App\Http\Controllers\Controller;
use App\Http\Resources\TakeCategoryResource;
use App\Http\Traits\ApiResponse;
use App\Jobs\CheckPassportEligibility;
use App\Models\Assessment;
use App\Models\AssessmentAttempt;
use App\Models\Level;
use App\Models\Option;
use App\Models\Question;
use App\Models\Recommendation;
use App\Models\Assign;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AttemptController extends Controller
{
    use ApiResponse;

    public function start(Assessment $assessment, StartAttempt $action): JsonResponse
    {
        $user = auth()->user();
        $now  = now();

        $assign = Assign::where('assessment_id', $assessment->id)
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

        if ($assign) {
            $attempt = $action->execute($user, $assign);
        } elseif (SyncAssessmentStepSubmission::isLinkedToActiveJourney($assessment->id)) {
            $attempt = $action->executeForJourney($user, $assessment);
        } else {
            return $this->errorResponse('غير مصرح لك بهذا القياس', 'UNAUTHORIZED', null, 403);
        }

        return $this->successResponse($this->buildTakePayload($attempt, $assessment), 'بدأ القياس');
    }

    /**
     * Full take-screen payload for an in-progress attempt (resume / journey redirect).
     */
    public function take(AssessmentAttempt $attempt): JsonResponse
    {
        if ($attempt->student_id !== auth()->id() || $attempt->status !== 'in_progress') {
            return $this->errorResponse('غير مصرح', 'UNAUTHORIZED', null, 403);
        }

        $assessment = $attempt->assessment()->firstOrFail();

        return $this->successResponse($this->buildTakePayload($attempt, $assessment));
    }

    public function show(AssessmentAttempt $attempt): JsonResponse
    {
        if ($attempt->student_id !== auth()->id() || $attempt->status !== 'in_progress') {
            return $this->errorResponse('غير مصرح', 'UNAUTHORIZED', null, 403);
        }

        $savedAnswers = $this->savedAnswersMap($attempt);

        return $this->successResponse([
            'attempt_id'            => $attempt->id,
            'assessment_id'         => $attempt->assessment_id,
            'started_at'            => $attempt->started_at->toISOString(),
            'status'                => $attempt->status,
            'saved_answers'         => $savedAnswers,
            'answered_question_ids' => array_map('intval', array_keys($savedAnswers)),
        ]);
    }

    public function answer(Request $request, AssessmentAttempt $attempt, SaveAnswer $action): JsonResponse
    {
        if ($attempt->student_id !== auth()->id()) {
            return $this->errorResponse('غير مصرح', 'UNAUTHORIZED', null, 403);
        }

        if ($attempt->status !== 'in_progress') {
            return $this->errorResponse('القياس غير قيد التقدم', 'ATTEMPT_NOT_ACTIVE', null, 422);
        }

        $request->validate([
            'question_id' => ['required', 'integer', 'exists:questions,id'],
            'option_id'   => ['required', 'integer', 'exists:options,id'],
        ]);

        $question = Question::findOrFail($request->question_id);
        $option   = Option::findOrFail($request->option_id);

        $action->execute($attempt, $question, $option);

        $totalActiveQuestions = Question::where('assessment_id', $attempt->assessment_id)
            ->where('is_active', true)
            ->count();

        return $this->successResponse([
            'is_saved'        => true,
            'question_id'     => $question->id,
            'answered_count'  => $attempt->answers()->count(),
            'total_questions' => $totalActiveQuestions,
        ]);
    }

    public function submit(
        AssessmentAttempt $attempt,
        SubmitAttempt $action,
        AssessmentScoringService $scorer
    ): JsonResponse {
        if ($attempt->student_id !== auth()->id()) {
            return $this->errorResponse('غير مصرح', 'UNAUTHORIZED', null, 403);
        }

        if ($attempt->status !== 'in_progress') {
            return $this->errorResponse('القياس غير قيد التقدم', 'ATTEMPT_NOT_ACTIVE', null, 422);
        }

        $scored = $action->execute($attempt, $scorer);

        $stepSubmission = app(SyncAssessmentStepSubmission::class)->execute($scored);

        $journeyStep = SyncAssessmentStepSubmission::findStepForAssessment($attempt->assessment_id);
        if ($journeyStep && SyncAssessmentStepSubmission::isPostAssessmentStep($journeyStep)) {
            CheckPassportEligibility::dispatch($attempt->student_id);
        }

        $results = $this->buildResults($scored);
        if ($stepSubmission) {
            $results['journey_step'] = [
                'step_id'       => $stepSubmission->step_id,
                'status'        => $stepSubmission->status,
                'grade_awarded' => $stepSubmission->grade_awarded,
            ];
        }

        return $this->successResponse($results);
    }

    public function results(AssessmentAttempt $attempt): JsonResponse
    {
        if ($attempt->student_id !== auth()->id()) {
            return $this->errorResponse('غير مصرح', 'UNAUTHORIZED', null, 403);
        }

        if ($attempt->status !== 'completed') {
            return $this->errorResponse('القياس لم يكتمل بعد', 'ATTEMPT_NOT_COMPLETED', null, 422);
        }

        $attempt->load([
            'assessment:id,title_ar,title_en,pass_score',
            'categoryScores.category:id,name_ar,name_en',
            'categoryScores.level:id,name_ar,name_en,color',
            'skillScores.skill:id,name_ar,name_en,icon,color,category_id',
            'skillScores.skill.category:id,name_ar,name_en,color',
            'skillScores.level:id,name_ar,name_en,color',
            'level:id,name_ar,name_en,color',
        ]);

        return $this->successResponse($this->buildResults($attempt));
    }

    private function buildResults(AssessmentAttempt $attempt): array
    {
        $attempt->loadMissing([
            'assessment:id,title_ar,title_en,pass_score',
            'categoryScores.category:id,name_ar,name_en',
            'categoryScores.level:id,name_ar,name_en,color',
            'skillScores.skill:id,name_ar,name_en,icon,color,category_id',
            'skillScores.skill.category:id,name_ar,name_en,color',
            'skillScores.level:id,name_ar,name_en,color',
            'level:id,name_ar,name_en,color',
        ]);

        $overallPct = $attempt->total_score_percentage ?? 0;
        // Bands are raw points (see DefaultLevelBands). Sum from domain rows so
        // the hero can show الدرجة نفسها, and re-resolve levels on read so
        // attempts scored before points-based matching still land in the right band.
        $earnedPoints = (int) $attempt->categoryScores->sum('earned_points');
        $totalPoints  = (int) $attempt->categoryScores->sum('total_points');
        $overallLevel = Level::forAssessment($attempt->assessment_id, $earnedPoints);

        // Category scores with recommendations
        $categoryScores = $attempt->categoryScores->map(function ($cs) use ($attempt) {
            $categoryLevel = Level::forCategory((int) $cs->category_id, (int) $cs->earned_points);

            // Scoped to this assessment: domain-scoped recommendations are shared by
            // domain, so without it a sibling assessment's copies show up as extras.
            $recs = Recommendation::where('category_id', $cs->category_id)
                ->where('assessment_id', $attempt->assessment_id)
                ->whereNull('skill_id')
                ->where('is_active', true)
                ->where('min_score', '<=', $cs->score_percentage)
                ->where('max_score', '>=', $cs->score_percentage)
                ->get(['title_ar', 'title_en', 'body_ar', 'body_en', 'type']);

            return [
                'category'         => $cs->category ? [
                    'id'      => $cs->category->id,
                    'name_ar' => $cs->category->name_ar,
                    'name_en' => $cs->category->name_en,
                ] : null,
                'earned_points'    => $cs->earned_points,
                'total_points'     => $cs->total_points,
                'score_percentage' => $cs->score_percentage,
                'level'            => $categoryLevel ? [
                    'name_ar' => $categoryLevel->name_ar,
                    'name_en' => $categoryLevel->name_en,
                    'color'   => $categoryLevel->color,
                ] : null,
                'recommendations'  => $recs->map(fn ($r) => [
                    'title_ar' => $r->title_ar,
                    'title_en' => $r->title_en,
                    'body_ar'  => $r->body_ar,
                    'body_en'  => $r->body_en,
                    'type'     => $r->type,
                ])->values(),
            ];
        })->values();

        // Skill scores
        $skillScores = $attempt->skillScores->map(function ($ss) {
            $skillLevel = Level::forSkill((int) $ss->skill_id, (int) $ss->earned_points);

            return [
                'skill' => $ss->skill ? [
                    'id'       => $ss->skill->id,
                    'name_ar'  => $ss->skill->name_ar,
                    'name_en'  => $ss->skill->name_en,
                    'icon'     => $ss->skill->icon ?? null,
                    'color'    => $ss->skill->color ?? null,
                    // The domain this skill belongs to, so results can show/group by it.
                    'category' => $ss->skill->category ? [
                        'id'      => $ss->skill->category->id,
                        'name_ar' => $ss->skill->category->name_ar,
                        'name_en' => $ss->skill->category->name_en,
                        'color'   => $ss->skill->category->color,
                    ] : null,
                ] : null,
                'earned_points'    => $ss->earned_points,
                'total_points'     => $ss->total_points,
                'score_percentage' => $ss->score_percentage,
                'level'            => $skillLevel ? [
                    'name_ar' => $skillLevel->name_ar,
                    'name_en' => $skillLevel->name_en,
                    'color'   => $skillLevel->color,
                ] : null,
            ];
        })->values();

        // Overall recommendations
        $overallRecs = Recommendation::where('assessment_id', $attempt->assessment_id)
            ->whereNull('category_id')
            ->whereNull('skill_id')
            ->where('is_active', true)
            ->where('min_score', '<=', $overallPct)
            ->where('max_score', '>=', $overallPct)
            ->get(['title_ar', 'title_en', 'body_ar', 'body_en', 'type']);

        return [
            'attempt' => [
                'id'                     => $attempt->id,
                'completed_at'           => $attempt->completed_at?->toISOString(),
                'earned_points'          => $earnedPoints,
                'total_points'           => $totalPoints,
                'total_score_percentage' => $attempt->total_score_percentage,
                'passed'                 => $attempt->passed,
                'level'                  => $overallLevel ? [
                    'id'      => $overallLevel->id,
                    'name_ar' => $overallLevel->name_ar,
                    'name_en' => $overallLevel->name_en,
                    'color'   => $overallLevel->color,
                ] : null,
            ],
            'assessment' => $attempt->assessment ? [
                'id'         => $attempt->assessment->id,
                'title_ar'   => $attempt->assessment->title_ar,
                'title_en'   => $attempt->assessment->title_en,
                'pass_score' => $attempt->assessment->pass_score,
            ] : null,
            'category_scores'          => $categoryScores,
            'skill_scores'             => $skillScores,
            'overall_recommendations'  => $overallRecs->map(fn ($r) => [
                'title_ar' => $r->title_ar,
                'title_en' => $r->title_en,
                'body_ar'  => $r->body_ar,
                'body_en'  => $r->body_en,
                'type'     => $r->type,
            ])->values(),
        ];
    }

    /** @return array<int, int> question_id => option_id */
    private function savedAnswersMap(AssessmentAttempt $attempt): array
    {
        return $attempt->answers()
            ->pluck('option_id', 'question_id')
            ->map(fn ($optionId) => (int) $optionId)
            ->all();
    }

    private function buildTakePayload(AssessmentAttempt $attempt, Assessment $assessment): array
    {
        // Domains are shared, so every domain-scoped relation MUST be constrained to
        // this assessment — otherwise the student is served every other assessment's
        // questions and answer scales.
        $assessment->load([
            'options',
            'categories.allOptions'   => fn ($q) => $q->where('assessment_id', $assessment->id),
            'categories.allQuestions' => fn ($q) => $q->where('assessment_id', $assessment->id)
                ->where('is_active', true)
                ->orderBy('order'),
            'categories.allQuestions.options',
        ]);

        foreach ($assessment->categories as $category) {
            foreach ($category->allQuestions as $question) {
                $question->setRelation('category', $category);
                // The assessment tier of resolvedTakeOptions() hangs off the question
                // now that a domain no longer belongs to one.
                $question->setRelation('assessment', $assessment);
            }
        }

        $expiresAt = $assessment->duration_minutes
            ? $attempt->started_at->addMinutes($assessment->duration_minutes)->toISOString()
            : null;

        return [
            'attempt_id'    => $attempt->id,
            'expires_at'    => $expiresAt,
            'saved_answers' => $this->savedAnswersMap($attempt),
            'assessment'    => [
                'id'         => $assessment->id,
                'title_ar'   => $assessment->title_ar,
                'title_en'   => $assessment->title_en,
                'categories' => TakeCategoryResource::collection(
                    $assessment->categories->sortBy('order')->values()
                ),
            ],
        ];
    }
}
