<?php

namespace App\Http\Controllers\Api\Teacher;

use App\Domain\Journey\Services\GuidedReadingCategoryLoader;
use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Activity;
use App\Models\Journey;
use App\Models\StepSubmission;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class JourneyController extends Controller
{
    use ApiResponse;

    public function dashboard(Request $request): JsonResponse
    {
        $teacher  = auth()->user();
        $students = $teacher->students()->with('school:id,name_ar')->get();

        if ($students->isEmpty()) {
            return $this->successResponse(['students' => [], 'pending_count' => 0]);
        }

        $studentIds = $students->pluck('id');
        $journey    = Journey::where('is_active', true)->first();

        $pendingCount = 0;
        $rows = [];

        if ($journey) {
            $stepIds = Activity::where('journey_id', $journey->id)->pluck('id');

            $allSubs = StepSubmission::whereIn('student_id', $studentIds)
                ->whereIn('step_id', $stepIds)
                ->get()
                ->groupBy('student_id');

            $pendingCount = StepSubmission::whereIn('student_id', $studentIds)
                ->whereIn('step_id', $stepIds)
                ->where('status', 'submitted')
                ->count();

            $totalSteps = $stepIds->count();

            foreach ($students as $student) {
                $subs      = $allSubs->get($student->id, collect());
                $approved  = $subs->where('status', 'approved')->count();
                $submitted = $subs->where('status', 'submitted')->count();
                $earned    = $subs->where('status', 'approved')->sum('grade_awarded');

                $rows[] = [
                    'id'               => $student->id,
                    'name'             => $student->name,
                    'school'           => $student->school?->name_ar,
                    'approved_count'   => $approved,
                    'submitted_count'  => $submitted,
                    'total_steps'      => $totalSteps,
                    'earned_points'    => (int) $earned,
                    'score_percentage' => $totalSteps > 0 ? round(($approved / $totalSteps) * 100, 1) : 0,
                ];
            }
        }

        return $this->successResponse([
            'students'      => $rows,
            'pending_count' => $pendingCount,
        ]);
    }

    public function queue(Request $request): JsonResponse
    {
        $teacher    = auth()->user();
        $studentIds = $teacher->students()->pluck('users.id');

        $journey = Journey::where('is_active', true)->first();
        if (!$journey) {
            return $this->successResponse([]);
        }

        $stepIds = Activity::where('journey_id', $journey->id)->pluck('id');

        $submissions = StepSubmission::with(['student:id,name', 'step:id,title_ar,title_en,type,grade_upper,grade_lower,is_primary'])
            ->whereIn('student_id', $studentIds)
            ->whereIn('step_id', $stepIds)
            ->where('status', 'submitted')
            ->orderBy('updated_at')
            ->get()
            ->map(fn ($s) => $this->submissionRow($s));

        return $this->successResponse($submissions);
    }

    public function studentDetail(Request $request, int $studentId): JsonResponse
    {
        $teacher = auth()->user();
        abort_unless($teacher->students()->where('users.id', $studentId)->exists(), 403);

        $journey = Journey::where('is_active', true)
            ->with([
                'phases' => fn ($q) => $q
                    ->where('is_external', false)
                    ->orderBy('order')
                    ->with([
                        'stations' => fn ($q) => $q->orderBy('order')->with([
                            'steps' => fn ($q) => $q->where('is_active', true)->orderBy('order'),
                        ]),
                        'activities' => fn ($q) => $q->where('is_active', true)->orderBy('order'),
                    ]),
            ])
            ->first();

        if (!$journey) {
            return $this->successResponse(['journey' => null, 'phases' => [], 'earned' => 0, 'total_points' => 0]);
        }

        $scoredStepIds = Activity::where('journey_id', $journey->id)
            ->where('is_active', true)
            ->whereDoesntHave('phase', fn ($q) => $q->where('is_external', true))
            ->pluck('id');

        $subs = StepSubmission::where('student_id', $studentId)
            ->whereIn('step_id', $scoredStepIds)
            ->get()
            ->keyBy('step_id');

        $phases = $journey->phases->map(fn ($phase) => [
            'id'             => $phase->id,
            'title_ar'       => $phase->title_ar,
            'title_en'       => $phase->title_en,
            'order'          => $phase->order,
            'duration_hours' => $phase->duration_hours,
            'stations'       => $phase->stations->map(fn ($station) => [
                'id'             => $station->id,
                'title_ar'       => $station->title_ar,
                'title_en'       => $station->title_en,
                'order'          => $station->order,
                'duration_hours' => $station->duration_hours,
                'steps'          => $station->steps->map(fn ($step) => $this->stepRow($step, $subs, $studentId)),
            ]),
            'activities' => $phase->activities->map(fn ($step) => $this->stepRow($step, $subs, $studentId)),
        ]);

        $student = $teacher->students()->where('users.id', $studentId)->first();

        $totalPoints = (int) Activity::whereIn('id', $scoredStepIds)
            ->whereNotNull('grade_upper')
            ->sum('grade_upper');

        return $this->successResponse([
            'student'      => ['id' => $student->id, 'name' => $student->name],
            'journey'      => ['id' => $journey->id, 'title_ar' => $journey->title_ar],
            'phases'       => $phases,
            'earned'       => (int) $subs->where('status', 'approved')->sum('grade_awarded'),
            'total_points' => $totalPoints,
        ]);
    }

    private function stepRow(Activity $step, $subs, int $studentId): array
    {
        $submission = $subs->has($step->id) ? $subs[$step->id] : null;
        $contentJson = $submission?->content_json;

        if ($step->type === 'guided_reading' && $contentJson) {
            $contentJson = app(GuidedReadingCategoryLoader::class)->enrichContent($contentJson, $studentId, $step);
        }

        $row = [
            'id'                 => $step->id,
            'title_ar'           => $step->title_ar,
            'type'               => $step->type,
            'order'              => $step->order,
            'is_primary'         => $step->is_primary,
            'grade_upper'        => $step->grade_upper,
            'grade_lower'        => $step->grade_lower,
            'approval_indicator' => $step->approval_indicator,
            'criterion_upper_ar' => $step->criterion_upper_ar,
            'criterion_lower_ar' => $step->criterion_lower_ar,
            'submission'         => $submission ? [
                'id'              => $submission->id,
                'status'          => $submission->status,
                'grade_awarded'   => $submission->grade_awarded,
                'content_json'    => $contentJson,
                'teacher_note_ar' => $submission->teacher_note_ar,
                'updated_at'      => $submission->updated_at?->toISOString(),
            ] : null,
        ];

        if ($step->type === 'guided_reading') {
            $row['reading_categories'] = app(GuidedReadingCategoryLoader::class)->load($studentId, $step);
        }

        return $row;
    }

    private function submissionRow(StepSubmission $s): array
    {
        return [
            'id'           => $s->id,
            'student'      => $s->student ? ['id' => $s->student->id, 'name' => $s->student->name] : null,
            'step'         => $s->step ? [
                'id'        => $s->step->id,
                'title_ar'  => $s->step->title_ar,
                'type'      => $s->step->type,
                'grade_upper' => $s->step->grade_upper,
                'grade_lower' => $s->step->grade_lower,
                'is_primary'  => $s->step->is_primary,
            ] : null,
            'status'       => $s->status,
            'updated_at'   => $s->updated_at?->toISOString(),
        ];
    }
}
