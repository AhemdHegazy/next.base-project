<?php

namespace App\Http\Controllers\Api\Teacher;

use App\Domain\Journey\Services\StudentJourneyProgress;
use App\Http\Controllers\Controller;
use App\Http\Resources\PassportSummaryResource;
use App\Http\Traits\ApiResponse;
use App\Models\Activity;
use App\Models\Journey;
use App\Models\StepSubmission;
use App\Models\User;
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
