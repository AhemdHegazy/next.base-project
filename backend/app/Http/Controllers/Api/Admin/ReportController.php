<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Area;
use App\Models\Department;
use App\Models\School;
use App\Models\StudentGrade;
use App\Models\TeacherStudent;
use App\Models\User;
use Illuminate\Http\JsonResponse;

class ReportController extends Controller
{
    use ApiResponse;

    public function overview(): JsonResponse
    {
        return $this->successResponse([
            'totals' => [
                'areas'       => Area::count(),
                'departments' => Department::count(),
                'schools'     => School::count(),
                'managers'    => User::where('role', 'manager')->count(),
                'teachers'    => User::where('role', 'teacher')->count(),
                'students'    => User::where('role', 'student')->count(),
            ],
            'grade_distribution' => StudentGrade::selectRaw('activity_id, score, count(*) as count')
                ->with('activity:id,title_ar,title_en,station')
                ->groupBy('activity_id', 'score')
                ->get(),
        ]);
    }

    public function byArea(): JsonResponse
    {
        $areas = Area::withCount([
            'departments',
            'schools',
            'users as teachers_count' => fn ($q) => $q->where('role', 'teacher'),
            'users as students_count' => fn ($q) => $q->where('role', 'student'),
        ])->get();

        return $this->successResponse($areas);
    }

    public function byTeacher(): JsonResponse
    {
        $teachers = User::where('role', 'teacher')
            ->withCount('assignedStudents')
            ->with(['area:id,name_ar,name_en', 'school:id,name_ar,name_en'])
            ->get();

        return $this->successResponse($teachers);
    }

    public function export(): JsonResponse
    {
        // Phase 9 implementation: Excel export via PhpSpreadsheet
        abort(501, 'Export not yet implemented.');
    }
}
