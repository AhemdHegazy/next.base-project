<?php

namespace App\Http\Controllers\Api\Student;

use App\Domain\Journey\Services\StudentJourneyProgress;
use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Activity;
use App\Models\Journey;
use App\Models\StepSubmission;
use App\Models\TeacherStudent;
use Illuminate\Http\JsonResponse;

class DashboardController extends Controller
{
    use ApiResponse;

    /**
     * One aggregation for the whole student dashboard + الاحتفاءات page: journey
     * counts, points/percentage, assigned teacher, a recent activity log, and a
     * cumulative day-by-day timeline for the progress chart.
     *
     * Counts/points/journey come straight from StudentJourneyProgress (the same
     * tree the teacher/admin views use), so nothing is re-walked. The log and
     * timeline share a single approved-submissions query — no per-tile calls, no N+1.
     */
    public function index(StudentJourneyProgress $progress): JsonResponse
    {
        $student = auth()->user();
        $tree    = $progress->build($student);

        $journey = Journey::where('is_active', true)->first();

        // The scored steps — active, non-external — the same set the service grades.
        $scoredIds = $journey
            ? Activity::where('journey_id', $journey->id)
                ->where('is_active', true)
                ->whereDoesntHave('phase', fn ($q) => $q->where('is_external', true))
                ->pluck('id')
            : collect();

        // Approved, graded submissions — the source for both the activity log
        // (newest first) and the timeline. The activity is eager-loaded for its
        // title/ceiling, and approved_at is real (the tree only carries updated_at).
        $approved = StepSubmission::where('student_id', $student->id)
            ->whereIn('step_id', $scoredIds)
            ->where('status', 'approved')
            ->whereNotNull('approved_at')
            ->whereNotNull('grade_awarded')
            ->with('step:id,title_ar,grade_upper')
            ->orderByDesc('approved_at')
            ->get();

        $log = $approved->take(20)->map(fn (StepSubmission $s) => [
            'step_id'         => $s->step_id,
            'title_ar'        => $s->step?->title_ar,
            'grade_awarded'   => (int) $s->grade_awarded,
            'grade_upper'     => $s->step?->grade_upper,
            'teacher_note_ar' => $s->teacher_note_ar,
            'approved_at'     => $s->approved_at?->toISOString(),
        ])->values();

        // Cumulative approved points by day, ascending.
        $daily = $approved
            ->groupBy(fn (StepSubmission $s) => $s->approved_at->format('Y-m-d'))
            ->map(fn ($group) => (int) $group->sum('grade_awarded'))
            ->sortKeys();

        $cumulative = 0;
        $timeline   = [];
        foreach ($daily as $date => $points) {
            $cumulative += $points;
            $timeline[]  = ['date' => $date, 'points' => $cumulative];
        }

        $teacherLink = TeacherStudent::where('student_id', $student->id)
            ->with('teacher:id,name')
            ->first();

        return $this->successResponse([
            // Includes the point thresholds (from the same $journey) so the client can
            // render the "how close to the next artifact" motivational line.
            'journey' => $journey ? [
                'id'                 => $journey->id,
                'title_ar'           => $journey->title_ar,
                'passport_threshold' => $journey->passport_threshold,
                'badge_threshold'    => $journey->badge_threshold,
            ] : null,
            'counts'  => $tree['counts'], // total / finished / awaiting / remaining
            'points'  => [
                'earned'     => $tree['earned'],
                'total'      => $tree['total_points'],
                'percentage' => $tree['total_points'] > 0
                    ? (int) round($tree['earned'] / $tree['total_points'] * 100)
                    : 0,
            ],
            'teacher' => $teacherLink?->teacher
                ? ['id' => $teacherLink->teacher->id, 'name' => $teacherLink->teacher->name]
                : null,
            'activity_log' => $log,
            'timeline'     => $timeline,
        ]);
    }
}
