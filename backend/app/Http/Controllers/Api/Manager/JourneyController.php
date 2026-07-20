<?php

namespace App\Http\Controllers\Api\Manager;

use App\Domain\Passport\Services\PassportStats;
use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Http\Traits\BuildsJourneyMap;
use App\Models\Activity;
use App\Models\Journey;
use App\Models\StepSubmission;
use App\Models\User;
use Illuminate\Http\JsonResponse;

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

    public function overview(): JsonResponse
    {
        /** @var \App\Models\User $manager */
        $manager = request()->user();
        $deptId  = $manager->department_id;

        $journey = Journey::where('is_active', true)->first();

        $teachers = User::where('role', 'teacher')
            ->whereHas('school', fn ($q) => $q->where('department_id', $deptId))
            ->with('students:id')
            ->withCount('students')
            ->get();

        // The manager's department students — the scope for both the progress rows
        // and the passport/badge counts. Computed up front so the counts are the
        // same set whether or not a journey is active.
        $areaStudentIds = User::where('role', 'student')
            ->whereHas('school', fn ($q) => $q->where('department_id', $deptId))
            ->pluck('id');

        $passportStats = app(PassportStats::class)->byCategory($areaStudentIds);

        if (!$journey) {
            return $this->successResponse([
                'journey'  => null,
                'teachers' => $teachers->map(fn ($t) => [
                    'id' => $t->id, 'name' => $t->name,
                    'students_count' => $t->students_count,
                    'approved_count' => 0, 'pending_count' => 0, 'percentage' => 0,
                ]),
                'summary' => ['total_students' => 0, 'total_approved' => 0, 'total_pending' => 0],
                'passport_stats' => $passportStats,
            ]);
        }

        $phase2StepIds = Activity::where('journey_id', $journey->id)
            ->whereNotNull('station_id')
            ->where('is_active', true)
            ->whereDoesntHave('phase', fn ($q) => $q->where('is_external', true))
            ->pluck('id');

        $allSubs = StepSubmission::whereIn('student_id', $areaStudentIds)
            ->whereIn('step_id', $phase2StepIds)
            ->get(['student_id', 'status', 'grade_awarded', 'step_id']);

        $totalPossible = Activity::whereIn('id', $phase2StepIds)->sum('grade_upper');
        $stepsCount    = $phase2StepIds->count();

        $teacherRows = $teachers->map(function ($teacher) use ($allSubs, $stepsCount, $totalPossible) {
            $myIds  = $teacher->students->pluck('id')->all();
            $mySubs = $allSubs->whereIn('student_id', $myIds);

            $approvedSubs = $mySubs->where('status', 'approved');
            $earned = $approvedSubs->sum('grade_awarded');
            $denominator = $totalPossible * max($teacher->students_count, 1);

            return [
                'id'             => $teacher->id,
                'name'           => $teacher->name,
                'students_count' => $teacher->students_count,
                'approved_count' => $approvedSubs->count(),
                'pending_count'  => $mySubs->where('status', 'submitted')->count(),
                'steps_count'    => $stepsCount,
                'percentage'     => $denominator > 0 ? round(($earned / $denominator) * 100, 1) : 0,
            ];
        });

        return $this->successResponse([
            'journey'  => ['title_ar' => $journey->title_ar],
            'teachers' => $teacherRows,
            'summary'  => [
                'total_students' => $areaStudentIds->count(),
                'total_approved' => $allSubs->where('status', 'approved')->count(),
                'total_pending'  => $allSubs->where('status', 'submitted')->count(),
            ],
            'passport_stats' => $passportStats,
        ]);
    }

    public function teacherStudents(User $teacher): JsonResponse
    {
        /** @var \App\Models\User $manager */
        $manager = request()->user();
        $deptId  = $manager->department_id;

        if ($teacher->school?->department_id !== $deptId || $teacher->role !== 'teacher') {
            return $this->errorResponse('غير مصرح', null, null, 403);
        }

        $journey = Journey::where('is_active', true)->first();

        $students = User::where('role', 'student')
            ->whereHas('teacherAssignment', fn ($q) => $q->where('teacher_id', $teacher->id))
            ->get(['id', 'name']);

        if (!$journey) {
            return $this->successResponse([
                'teacher'  => ['id' => $teacher->id, 'name' => $teacher->name],
                'students' => $students->map(fn ($s) => ['id' => $s->id, 'name' => $s->name, 'approved' => 0, 'pending' => 0, 'total_steps' => 0, 'earned' => 0, 'total' => 0, 'percentage' => 0]),
                'journey'  => null,
            ]);
        }

        $phase2StepIds = Activity::where('journey_id', $journey->id)
            ->whereNotNull('station_id')
            ->where('is_active', true)
            ->whereDoesntHave('phase', fn ($q) => $q->where('is_external', true))
            ->pluck('id');

        $totalPossible = Activity::whereIn('id', $phase2StepIds)->sum('grade_upper');

        $allSubs = StepSubmission::whereIn('student_id', $students->pluck('id'))
            ->whereIn('step_id', $phase2StepIds)
            ->get(['student_id', 'status', 'grade_awarded']);

        $studentRows = $students->map(function ($s) use ($allSubs, $phase2StepIds, $totalPossible) {
            $mySubs  = $allSubs->where('student_id', $s->id);
            $earned  = $mySubs->where('status', 'approved')->sum('grade_awarded');

            return [
                'id'          => $s->id,
                'name'        => $s->name,
                'approved'    => $mySubs->where('status', 'approved')->count(),
                'pending'     => $mySubs->where('status', 'submitted')->count(),
                'total_steps' => $phase2StepIds->count(),
                'earned'      => (int) $earned,
                'total'       => (int) $totalPossible,
                'percentage'  => $totalPossible > 0 ? round(($earned / $totalPossible) * 100, 1) : 0,
            ];
        });

        return $this->successResponse([
            'teacher'  => ['id' => $teacher->id, 'name' => $teacher->name],
            'students' => $studentRows,
            'journey'  => ['title_ar' => $journey->title_ar],
        ]);
    }
}
