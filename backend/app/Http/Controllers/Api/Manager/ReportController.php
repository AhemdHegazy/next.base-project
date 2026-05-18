<?php

namespace App\Http\Controllers\Api\Manager;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\StudentGrade;
use App\Models\User;
use Illuminate\Http\JsonResponse;

class ReportController extends Controller
{
    use ApiResponse;

    public function index(): JsonResponse
    {
        $areaId = auth()->user()->area_id;

        $data = [
            'teachers' => User::where('role', 'teacher')->where('area_id', $areaId)->count(),
            'students' => User::where('role', 'student')->where('area_id', $areaId)->count(),
            'graded_students' => StudentGrade::whereHas('student', fn ($q) => $q->where('area_id', $areaId))
                ->distinct('student_id')
                ->count(),
        ];

        return $this->successResponse($data);
    }
}
