<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\StudentGrade;
use App\Models\TeacherStudent;
use App\Models\User;
use Illuminate\Http\JsonResponse;

class ReportController extends Controller
{
    use ApiResponse;

    public function index(): JsonResponse
    {
        $data = [
            'totals' => [
                'areas' => \App\Models\Area::count(),
                'departments' => \App\Models\Department::count(),
                'schools' => \App\Models\School::count(),
                'managers' => User::where('role', 'manager')->count(),
                'teachers' => User::where('role', 'teacher')->count(),
                'students' => User::where('role', 'student')->count(),
            ],
            'teacher_load' => TeacherStudent::selectRaw('teacher_id, count(*) as student_count')
                ->with('teacher:id,name,email')
                ->groupBy('teacher_id')
                ->orderByDesc('student_count')
                ->get(),
            'grade_distribution' => StudentGrade::selectRaw('activity_id, score, count(*) as count')
                ->with('activity:id,title_ar,title_en,station')
                ->groupBy('activity_id', 'score')
                ->get(),
        ];

        return $this->successResponse($data);
    }
}
