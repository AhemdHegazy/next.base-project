<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Activity;
use App\Models\Area;
use App\Models\Journey;
use App\Models\PassportRecord;
use App\Models\StepSubmission;
use App\Models\User;
use Illuminate\Http\JsonResponse;

class JourneyOverviewController extends Controller
{
    use ApiResponse;

    public function overview(): JsonResponse
    {
        $journey = Journey::where('is_active', true)->first();

        if (!$journey) {
            return $this->successResponse(null);
        }

        $phase2StepIds = Activity::where('journey_id', $journey->id)
            ->whereNotNull('station_id')
            ->where('is_active', true)
            ->pluck('id');

        $totalPossible = Activity::whereIn('id', $phase2StepIds)->sum('grade_upper');
        $stepsCount    = $phase2StepIds->count();

        $allStudents    = User::where('role', 'student')->where('is_active', true)->get(['id', 'area_id']);
        $allStudentIds  = $allStudents->pluck('id');

        $allSubs = StepSubmission::whereIn('student_id', $allStudentIds)
            ->whereIn('step_id', $phase2StepIds)
            ->get(['student_id', 'status', 'grade_awarded', 'step_id']);

        $passportCount = PassportRecord::count();

        $approvedSubs = $allSubs->where('status', 'approved');
        $totalApproved = $approvedSubs->count();
        $totalEarned   = $approvedSubs->sum('grade_awarded');
        $denominator   = $totalPossible * max($allStudents->count(), 1);

        // Per-area breakdown
        $areas = Area::all(['id', 'name_ar', 'name_en']);

        $areaRows = $areas->map(function ($area) use ($allStudents, $allSubs, $totalPossible, $stepsCount) {
            $areaStudentIds = $allStudents->where('area_id', $area->id)->pluck('id')->all();
            $areaSubs       = $allSubs->whereIn('student_id', $areaStudentIds);
            $approvedArea   = $areaSubs->where('status', 'approved');
            $earned         = $approvedArea->sum('grade_awarded');
            $denominator    = $totalPossible * max(count($areaStudentIds), 1);

            return [
                'id'             => $area->id,
                'name_ar'        => $area->name_ar,
                'students_count' => count($areaStudentIds),
                'approved_count' => $approvedArea->count(),
                'pending_count'  => $areaSubs->where('status', 'submitted')->count(),
                'steps_count'    => $stepsCount,
                'percentage'     => $denominator > 0 ? round(($earned / $denominator) * 100, 1) : 0,
            ];
        })->filter(fn ($r) => $r['students_count'] > 0)->values();

        // Per-teacher overview (top 20 by student count)
        $teachers = User::where('role', 'teacher')
            ->where('is_active', true)
            ->with('students:id')
            ->withCount('students')
            ->orderByDesc('students_count')
            ->take(50)
            ->get();

        $teacherRows = $teachers->map(function ($teacher) use ($allSubs, $totalPossible, $stepsCount) {
            $myIds       = $teacher->students->pluck('id')->all();
            $mySubs      = $allSubs->whereIn('student_id', $myIds);
            $approvedT   = $mySubs->where('status', 'approved');
            $earned      = $approvedT->sum('grade_awarded');
            $denominator = $totalPossible * max($teacher->students_count, 1);

            return [
                'id'             => $teacher->id,
                'name'           => $teacher->name,
                'students_count' => $teacher->students_count,
                'approved_count' => $approvedT->count(),
                'pending_count'  => $mySubs->where('status', 'submitted')->count(),
                'steps_count'    => $stepsCount,
                'percentage'     => $denominator > 0 ? round(($earned / $denominator) * 100, 1) : 0,
            ];
        });

        return $this->successResponse([
            'journey' => ['id' => $journey->id, 'title_ar' => $journey->title_ar],
            'summary' => [
                'total_students'   => $allStudents->count(),
                'total_approved'   => $totalApproved,
                'total_pending'    => $allSubs->where('status', 'submitted')->count(),
                'passports_issued' => $passportCount,
                'overall_pct'      => $denominator > 0 ? round(($totalEarned / $denominator) * 100, 1) : 0,
            ],
            'areas'    => $areaRows,
            'teachers' => $teacherRows,
        ]);
    }
}
