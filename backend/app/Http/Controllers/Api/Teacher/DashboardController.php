<?php

namespace App\Http\Controllers\Api\Teacher;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Activity;
use App\Models\StudentGrade;
use Illuminate\Http\JsonResponse;

class DashboardController extends Controller
{
    use ApiResponse;

    public function stats(): JsonResponse
    {
        $teacher  = auth()->user();
        $students = $teacher->students()->with('grades')->get();
        $total    = $students->count();
        $graded   = $students->filter(fn ($s) => $s->grades->count() > 0)->count();

        $avgScore = StudentGrade::where('teacher_id', $teacher->id)->avg('score');

        $actCounts = Activity::selectRaw('station, count(*) as cnt')
            ->groupBy('station')
            ->pluck('cnt', 'station');

        $byStation = collect([1, 2, 3])->map(function ($station) use ($teacher, $actCounts, $total) {
            $graded = StudentGrade::where('teacher_id', $teacher->id)
                ->whereHas('activity', fn ($q) => $q->where('station', $station))
                ->distinct('student_id')
                ->count('student_id');

            return [
                'station'          => $station,
                'graded'           => $graded,
                'total_students'   => $total,
                'total_activities' => (int) ($actCounts[$station] ?? 0),
            ];
        })->values();

        return $this->successResponse([
            'total_students'   => $total,
            'graded_students'  => $graded,
            'pending_students' => $total - $graded,
            'avg_score'        => $avgScore !== null ? round((float) $avgScore, 1) : null,
            'by_station'       => $byStation,
        ]);
    }
}
