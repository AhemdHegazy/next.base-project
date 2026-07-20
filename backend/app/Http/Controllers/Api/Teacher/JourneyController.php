<?php

namespace App\Http\Controllers\Api\Teacher;

use App\Domain\Journey\Services\AttendanceQueueResolver;
use App\Domain\Journey\Services\StudentJourneyProgress;
use App\Domain\Passport\Services\PassportStats;
use App\Http\Controllers\Controller;
use App\Http\Resources\PassportSummaryResource;
use App\Http\Traits\ApiResponse;
use App\Http\Traits\BuildsJourneyMap;
use App\Models\Activity;
use App\Models\Journey;
use App\Models\StepSubmission;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

class JourneyController extends Controller
{
    use ApiResponse;
    use BuildsJourneyMap;

    /** Read-only structure preview of the active journey — the same view as the admin map. */
    public function map(): JsonResponse
    {
        $journey = Journey::where('is_active', true)->first();
        if (! $journey) {
            return $this->successResponse(['journey' => null, 'phases' => []]);
        }

        return $this->successResponse($this->journeyMapPayload($journey));
    }

    public function dashboard(Request $request): JsonResponse
    {
        $teacher  = auth()->user();
        $students = $teacher->students()->with('school:id,name_ar')->get();

        $studentIds    = $students->pluck('id');
        $passportStats = app(PassportStats::class)->byCategory($studentIds);

        if ($students->isEmpty()) {
            return $this->successResponse(['students' => [], 'pending_count' => 0, 'passport_stats' => $passportStats]);
        }

        $journey = Journey::where('is_active', true)->first();

        $pendingCount = 0;
        $rows = [];

        if ($journey) {
            $stepIds = $this->internalStepIds($journey);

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
            'passport_stats' => $passportStats,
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

        $stepIds = $this->internalStepIds($journey);

        $submissions = StepSubmission::with(['student:id,name', 'step:id,title_ar,title_en,type,grade_upper,grade_lower,is_primary'])
            ->whereIn('student_id', $studentIds)
            ->whereIn('step_id', $stepIds)
            ->where('status', 'submitted')
            ->orderBy('updated_at')
            ->get()
            ->map(fn ($s) => $this->submissionRow($s));

        // Attendance steps carry no student submission, so they never reach the
        // 'submitted' query above. Surface them as grouped rows — one per
        // attendance step a student is stuck on, with the waiting-student count —
        // ahead of the per-student submission rows.
        $attendance = app(AttendanceQueueResolver::class)
            ->pending($journey, $studentIds)
            ->map(fn ($group) => $this->attendanceRow($group['step'], count($group['student_ids'])))
            ->values();

        return $this->successResponse($attendance->concat($submissions)->values());
    }

    public function studentDetail(Request $request, int $studentId): JsonResponse
    {
        $teacher = auth()->user();
        abort_unless($teacher->students()->where('users.id', $studentId)->exists(), 403);

        $student  = User::with('passportRecord')->findOrFail($studentId);
        $progress = app(StudentJourneyProgress::class)->build($student);

        // Mirrors the admin twin (Api/Admin/JourneyOverviewController@studentDetail),
        // which already ships a `passport` key — the teacher side was never done.
        return $this->successResponse(array_merge($progress, [
            'passport' => $student->passportRecord
                ? new PassportSummaryResource($student->passportRecord)
                : null,
        ]));
    }

    /**
     * The steps that count toward a student's journey: active steps in internal
     * (non-external) phases. External phases run before the platform, so their
     * steps must never inflate the معتمدة (approved) or التقدم (progress) columns
     * — nor surface in the review queue. Mirrors StudentJourneyProgress's scored
     * step set so this dashboard agrees with the per-student detail drill-down.
     *
     * @return Collection<int, int>
     */
    private function internalStepIds(Journey $journey): Collection
    {
        return Activity::where('journey_id', $journey->id)
            ->where('is_active', true)
            ->whereDoesntHave('phase', fn ($q) => $q->where('is_external', true))
            ->pluck('id');
    }

    private function submissionRow(StepSubmission $s): array
    {
        return [
            'id'           => $s->id,
            'kind'         => 'submission',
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

    /**
     * A grouped attendance row for the review queue: the facilitator has to mark
     * this step, and `waiting_count` students are stuck on it. Keyed by step id
     * (prefixed) so it never collides with a numeric submission id in the UI.
     */
    private function attendanceRow(Activity $step, int $waitingCount): array
    {
        return [
            'id'            => 'attendance-'.$step->id,
            'kind'          => 'attendance',
            'student'       => null,
            'step'          => [
                'id'          => $step->id,
                'title_ar'    => $step->title_ar,
                'type'        => 'attendance',
                'grade_upper' => $step->grade_upper,
            ],
            'waiting_count' => $waitingCount,
            'updated_at'    => null,
        ];
    }
}
