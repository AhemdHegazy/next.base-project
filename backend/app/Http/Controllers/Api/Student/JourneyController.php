<?php

namespace App\Http\Controllers\Api\Student;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Activity;
use App\Models\TeacherStudent;
use Illuminate\Http\JsonResponse;

class JourneyController extends Controller
{
    use ApiResponse;

    public function index(): JsonResponse
    {
        $student = auth()->user();
        $activities = Activity::orderBy('station')->orderBy('order')->get();
        $grades = $student->grades()->pluck('score', 'activity_id');

        $stations = $activities->groupBy('station')->map(fn ($acts, $station) => [
            'station' => $station,
            'activities' => $acts->map(fn ($a) => [
                'id' => $a->id,
                'title_ar' => $a->title_ar,
                'title_en' => $a->title_en,
                'type' => $a->type,
                'modality' => $a->modality,
                'duration_hours' => $a->duration_hours,
                'duration_minutes' => $a->duration_minutes,
                'min_score' => $a->min_score,
                'max_score' => $a->max_score,
                'rubric_json' => $a->rubric_json,
                'score' => $grades->get($a->id),
                'graded' => $grades->has($a->id),
            ]),
        ])->values();

        $total = $activities->count();
        $completed = $grades->count();

        return $this->successResponse([
            'stations' => $stations,
            'progress' => ['completed' => $completed, 'total' => $total],
        ]);
    }

    public function teacher(): JsonResponse
    {
        $assignment = TeacherStudent::where('student_id', auth()->id())
            ->with('teacher:id,name,email,phone')
            ->first();

        return $this->successResponse($assignment?->teacher);
    }
}
