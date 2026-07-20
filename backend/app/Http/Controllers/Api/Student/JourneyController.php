<?php

namespace App\Http\Controllers\Api\Student;

use App\Domain\Journey\Services\StepLockResolver;
use App\Domain\Passport\Services\TopCategoryResolver;
use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Activity;
use App\Models\AssessmentAttempt;
use App\Models\AttemptCategoryScore;
use App\Models\GroupPost;
use App\Models\Journey;
use App\Models\PassportRecord;
use App\Models\StepSubmission;
use App\Models\TeacherStudent;
use Illuminate\Http\JsonResponse;

class JourneyController extends Controller
{
    use ApiResponse;

    public function index(): JsonResponse
    {
        $student = auth()->user();

        // The journey stays locked until a facilitator (ميسّر) is assigned.
        $hasTeacher = TeacherStudent::where('student_id', $student->id)->exists();

        $journey = Journey::where('is_active', true)
            ->with(['phases' => function ($q) {
                $q->orderBy('order')->with([
                    'stations' => function ($q) {
                        $q->orderBy('order')->with(['steps' => function ($q) {
                            $q->where('is_active', true)->orderBy('order');
                        }]);
                    },
                    'activities' => function ($q) {
                        $q->where('is_active', true)->orderBy('order');
                    },
                ]);
            }])
            ->first();

        if (!$journey) {
            return $this->successResponse(['journey' => null, 'phases' => [], 'progress' => $this->emptyProgress(), 'has_teacher' => $hasTeacher]);
        }

        // Load all student submissions for this journey in one query
        $stepIds = Activity::where('journey_id', $journey->id)->pluck('id');
        $submissions = StepSubmission::where('student_id', $student->id)
            ->whereIn('step_id', $stepIds)
            ->get()
            ->keyBy('step_id');

        $assessmentAttemptIds = $this->resolveAssessmentAttemptIds($student->id, $journey->id);

        // External phases are not tracked in the platform — hide them from the student entirely.
        $lockResolver = app(StepLockResolver::class);

        $phases = $journey->phases->reject(fn ($phase) => $phase->is_external)->map(function ($phase) use ($submissions, $student, $assessmentAttemptIds, $lockResolver) {
            // One rule, one implementation: the map must show exactly the lock the
            // step endpoint enforces, or a student sees an open step that 403s.
            $lockMap = $lockResolver->lockMapForPhase($phase, $submissions);

            $stations = $phase->stations->map(function ($station) use ($submissions, $lockMap, $student, $assessmentAttemptIds) {
                $steps = $station->steps->map(function ($step) use ($submissions, $lockMap, $student, $assessmentAttemptIds) {
                    return $this->formatStep(
                        $step,
                        $lockMap[$step->id] ?? false,
                        $submissions->get($step->id),
                        $student->id,
                        $assessmentAttemptIds,
                    );
                });

                // A station is locked precisely when its first step is; it is not an
                // independent gate. An empty station is never locked.
                $firstStep = $station->steps->first();
                $stationLocked = $firstStep ? ($lockMap[$firstStep->id] ?? false) : false;

                return [
                    'id'             => $station->id,
                    'title_ar'       => $station->title_ar,
                    'title_en'       => $station->title_en,
                    'order'          => $station->order,
                    'duration_hours' => $station->duration_hours,
                    'is_locked'      => $stationLocked,
                    'steps'          => $steps,
                ];
            });

            $activities = $phase->activities->map(function ($step) use ($submissions, $lockMap, $student, $assessmentAttemptIds) {
                return $this->formatStep(
                    $step,
                    $lockMap[$step->id] ?? false,
                    $submissions->get($step->id),
                    $student->id,
                    $assessmentAttemptIds,
                );
            });

            return [
                'id'             => $phase->id,
                'title_ar'       => $phase->title_ar,
                'title_en'       => $phase->title_en,
                'order'          => $phase->order,
                'duration_hours' => $phase->duration_hours,
                'is_external'    => false,
                'is_locked'      => false,
                'stations'       => $stations,
                'activities'     => $activities,
            ];
        })->values();

        // Calculate Phase 2 progress — exclude any steps that live under an external phase.
        $phase2Steps = Activity::where('journey_id', $journey->id)
            ->whereHas('journeyStation')
            ->whereDoesntHave('phase', fn ($q) => $q->where('is_external', true))
            ->where('is_active', true)
            ->get();

        $totalPoints = $phase2Steps->sum('grade_upper') ?? 0;
        $earnedPoints = $submissions
            ->whereIn('step_id', $phase2Steps->pluck('id'))
            ->where('status', 'approved')
            ->sum('grade_awarded');

        return $this->successResponse([
            // The thresholds drive the student's progress-bar markers. Null means the
            // admin disabled issuance, and the UI draws no marker for it.
            'journey' => [
                'id'                 => $journey->id,
                'title_ar'           => $journey->title_ar,
                'title_en'           => $journey->title_en,
                'passport_threshold' => $journey->passport_threshold,
                'badge_threshold'    => $journey->badge_threshold,
            ],
            'has_teacher' => $hasTeacher,
            'phases'  => $phases,
            'progress' => [
                'earned_points'    => (int) $earnedPoints,
                'total_points'     => (int) $totalPoints,
                'score_percentage' => $totalPoints > 0 ? round(($earnedPoints / $totalPoints) * 100, 1) : 0,
                'approved_count'   => $submissions->where('status', 'approved')->count(),
                'submitted_count'  => $submissions->whereIn('status', ['submitted', 'approved'])->count(),
                'total_steps'      => $phase2Steps->count(),
            ],
        ]);
    }

    public function teacher(): JsonResponse
    {
        $assignment = TeacherStudent::where('student_id', auth()->id())
            ->with('teacher:id,name,email,phone')
            ->first();

        return $this->successResponse($assignment?->teacher);
    }

    public function progress(): JsonResponse
    {
        $student = auth()->user();
        $journey = Journey::where('is_active', true)->first();
        if (!$journey) {
            return $this->successResponse($this->emptyProgress());
        }

        $stepIds = Activity::where('journey_id', $journey->id)
            ->whereNotNull('station_id') // only station steps are tracked; phase-direct activities are documentation
            ->whereDoesntHave('phase', fn ($q) => $q->where('is_external', true))
            ->pluck('id');
        $submissions = StepSubmission::where('student_id', $student->id)
            ->whereIn('step_id', $stepIds)
            ->get();

        $totalPoints = Activity::whereIn('id', $stepIds)->whereNotNull('grade_upper')->sum('grade_upper');
        $earnedPoints = $submissions->where('status', 'approved')->sum('grade_awarded');

        return $this->successResponse([
            'earned_points'    => (int) $earnedPoints,
            'total_points'     => (int) $totalPoints,
            'score_percentage' => $totalPoints > 0 ? round(($earnedPoints / $totalPoints) * 100, 1) : 0,
            'approved_count'   => $submissions->where('status', 'approved')->count(),
            'total_steps'      => $stepIds->count(),
        ]);
    }

    public function progressReport(): JsonResponse
    {
        $student = auth()->user();
        $journey = Journey::where('is_active', true)->first();
        if (!$journey) return $this->successResponse(['steps' => [], 'category_scores' => [], 'summary' => ['earned' => 0, 'total' => 0, 'percentage' => 0]]);

        $phase2Steps = Activity::where('journey_id', $journey->id)
            ->whereNotNull('station_id')
            ->whereDoesntHave('phase', fn ($q) => $q->where('is_external', true))
            ->where('is_active', true)
            ->orderBy('order')
            ->get();

        $stepIds    = $phase2Steps->pluck('id');
        $subs       = StepSubmission::where('student_id', $student->id)
            ->whereIn('step_id', $stepIds)
            ->get()
            ->keyBy('step_id');

        $steps = $phase2Steps->map(fn ($s) => [
            'id'           => $s->id,
            'title_ar'     => $s->title_ar,
            'type'         => $s->type,
            'grade_upper'  => $s->grade_upper,
            'status'       => $subs->get($s->id)?->status ?? 'not_started',
            'grade_awarded'=> $subs->get($s->id)?->grade_awarded,
        ]);

        // Domain scores from post-assessment
        $categoryScores = [];
        $postStep = Activity::where('journey_id', $journey->id)
            ->where('type', 'assessment')
            ->whereJsonContains('config_json->assessment_type', 'post')
            ->first();

        if ($postStep && !empty($postStep->config_json['assessment_id'])) {
            $attempt = AssessmentAttempt::where('student_id', $student->id)
                ->where('assessment_id', $postStep->config_json['assessment_id'])
                ->where('status', 'completed')
                ->latest()->first();

            if ($attempt) {
                $categoryScores = AttemptCategoryScore::where('attempt_id', $attempt->id)
                    ->with(['category:id,name_ar', 'level:id,name_ar,color'])
                    ->orderByDesc('score_percentage')
                    ->get()
                    ->map(fn ($cs) => [
                        'category'         => $cs->category ? ['id' => $cs->category->id, 'name_ar' => $cs->category->name_ar] : null,
                        'score_percentage' => (float) $cs->score_percentage,
                        'earned_points'    => $cs->earned_points,
                        'total_points'     => $cs->total_points,
                        'level'            => $cs->level ? ['name_ar' => $cs->level->name_ar, 'color' => $cs->level->color] : null,
                    ])
                    ->toArray();
            }
        }

        $totalPossible = $phase2Steps->sum('grade_upper');
        $earned        = $subs->where('status', 'approved')->sum('grade_awarded');

        return $this->successResponse([
            'steps'           => $steps,
            'category_scores' => $categoryScores,
            'summary'         => [
                'earned'     => (int) $earned,
                'total'      => (int) $totalPossible,
                'percentage' => $totalPossible > 0 ? round(($earned / $totalPossible) * 100, 1) : 0,
            ],
        ]);
    }

    public function nominations(): JsonResponse
    {
        $student = auth()->user();

        $teacherAssignment = TeacherStudent::where('student_id', $student->id)->first();
        $cohortIds = $teacherAssignment
            ? TeacherStudent::where('teacher_id', $teacherAssignment->teacher_id)->pluck('student_id')->toArray()
            : [$student->id];

        $posts = GroupPost::where('is_nominated', true)
            ->whereIn('author_id', $cohortIds)
            ->with(['author:id,name', 'category:id,name_ar'])
            ->orderByDesc('created_at')
            ->get()
            ->map(fn ($p) => [
                'id'           => $p->id,
                'author'       => $p->author ? ['id' => $p->author->id, 'name' => $p->author->name] : null,
                'category'     => $p->category ? ['id' => $p->category->id, 'name_ar' => $p->category->name_ar] : null,
                'content_json' => $p->content_json,
                'is_mine'      => $p->author_id === $student->id,
            ]);

        return $this->successResponse($posts);
    }

    public function finalReport(): JsonResponse
    {
        $student = auth()->user();
        $journey = Journey::where('is_active', true)->first();
        if (!$journey) return $this->successResponse(null);

        $phase2Ids  = Activity::where('journey_id', $journey->id)
            ->whereNotNull('station_id')
            ->whereDoesntHave('phase', fn ($q) => $q->where('is_external', true))
            ->pluck('id');

        $approvedSubs = StepSubmission::where('student_id', $student->id)
            ->whereIn('step_id', $phase2Ids)
            ->where('status', 'approved')
            ->get();

        $totalPossible = Activity::whereIn('id', $phase2Ids)->sum('grade_upper');
        $earned        = $approvedSubs->sum('grade_awarded');

        $passport = PassportRecord::where('student_id', $student->id)
            ->with('category:id,name_ar')
            ->first();

        $totalSteps = Activity::whereIn('id', $phase2Ids)->count();

        return $this->successResponse([
            'student'        => ['id' => $student->id, 'name' => $student->name],
            'journey'        => ['title_ar' => $journey->title_ar],
            'earned'         => (int) $earned,
            'total'          => (int) $totalPossible,
            'percentage'     => $totalPossible > 0 ? round(($earned / $totalPossible) * 100, 1) : 0,
            'approved_steps' => $approvedSubs->count(),
            'total_steps'    => $totalSteps,
            'passport'       => $passport ? [
                'uuid'             => $passport->uuid,
                'score_percentage' => (float) $passport->score_percentage,
                'domain'           => $passport->category?->name_ar ?? $passport->fields_json['domain'] ?? '',
                'issued_at'        => $passport->issued_at?->toISOString(),
            ] : null,
        ]);
    }

    private function formatStep(Activity $step, bool $isLocked, ?StepSubmission $sub, int $studentId, array $assessmentAttemptIds): array
    {
        $assessmentId = $this->stepAssessmentId($step);
        $attemptId    = null;

        if ($assessmentId) {
            $attemptId = $sub?->content_json['attempt_id'] ?? $assessmentAttemptIds[$assessmentId] ?? null;
        }

        return [
            'id'                   => $step->id,
            'title_ar'             => $step->title_ar,
            'title_en'             => $step->title_en,
            'type'                 => $step->type,
            'order'                => $step->order,
            'is_primary'           => $step->is_primary,
            'duration_hours'       => $step->duration_hours,
            'duration_minutes'     => $step->duration_minutes,
            'grade_upper'          => $step->grade_upper,
            'grade_lower'          => $step->grade_lower,
            'approval_indicator'   => $step->approval_indicator,
            'criterion_upper_ar'   => $step->criterion_upper_ar,
            'criterion_lower_ar'   => $step->criterion_lower_ar,
            'is_locked'            => $isLocked,
            'assessment_id'        => $assessmentId,
            'completed_attempt_id' => $attemptId ? (int) $attemptId : null,
            'submission'           => $sub ? $this->submissionSummary($sub) : null,
        ];
    }

    private function stepAssessmentId(Activity $step): ?int
    {
        if (! in_array($step->type, ['assessment', 'assessment_pre', 'assessment_post'], true)) {
            return null;
        }

        $id = $step->config_json['assessment_id'] ?? null;

        return $id ? (int) $id : null;
    }

    /** @return array<int, int> assessment_id => latest completed attempt_id */
    private function resolveAssessmentAttemptIds(int $studentId, int $journeyId): array
    {
        $assessmentIds = Activity::where('journey_id', $journeyId)
            ->whereIn('type', ['assessment', 'assessment_pre', 'assessment_post'])
            ->get()
            ->map(fn ($s) => (int) ($s->config_json['assessment_id'] ?? 0))
            ->filter()
            ->unique()
            ->values();

        if ($assessmentIds->isEmpty()) {
            return [];
        }

        return AssessmentAttempt::where('student_id', $studentId)
            ->whereIn('assessment_id', $assessmentIds)
            ->where('status', 'completed')
            ->orderByDesc('completed_at')
            ->get()
            ->unique('assessment_id')
            ->mapWithKeys(fn ($a) => [(int) $a->assessment_id => (int) $a->id])
            ->all();
    }

    private function submissionSummary(StepSubmission $sub): array
    {
        return [
            'id'              => $sub->id,
            'status'          => $sub->status,
            'grade_awarded'   => $sub->grade_awarded,
            'teacher_note_ar' => $sub->teacher_note_ar,
            'attempt_id'      => isset($sub->content_json['attempt_id']) ? (int) $sub->content_json['attempt_id'] : null,
            'approved_at'     => $sub->approved_at?->toISOString(),
            'updated_at'      => $sub->updated_at?->toISOString(),
        ];
    }

    private function emptyProgress(): array
    {
        return ['earned_points' => 0, 'total_points' => 0, 'score_percentage' => 0, 'approved_count' => 0, 'total_steps' => 0];
    }

    /**
     * Compass data: per-category percentages + top_category_id (the strongest domain).
     * Shared with the StepController show() payload — same resolver used by passport eligibility.
     */
    public function compass(): JsonResponse
    {
        $student = auth()->user();
        $resolved = app(TopCategoryResolver::class)->resolve($student->id);

        return $this->successResponse([
            'categories'       => $resolved['categories'],
            'top_category_id'  => $resolved['top_category_id'],
            'top_category'     => $resolved['top_category'] ? [
                'id'      => $resolved['top_category']->id,
                'name_ar' => $resolved['top_category']->name_ar,
                'name_en' => $resolved['top_category']->name_en,
            ] : null,
        ]);
    }
}
