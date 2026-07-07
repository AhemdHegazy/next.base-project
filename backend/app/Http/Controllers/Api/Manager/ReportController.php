<?php

namespace App\Http\Controllers\Api\Manager;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Department;
use App\Models\School;
use App\Models\StudentGrade;
use App\Models\User;
use Illuminate\Http\JsonResponse;

class ReportController extends Controller
{
    use ApiResponse;

    public function overview(): JsonResponse
    {
        /** @var \App\Models\User|null $manager */
        $manager = request()->user();
        $deptId  = $manager?->department_id;

        if (!$deptId) {
            return $this->successResponse(['departments' => 0, 'schools' => 0, 'teachers' => 0, 'students' => 0]);
        }

        $schoolIds = School::where('department_id', $deptId)->pluck('id');

        return $this->successResponse([
            'departments' => 1,
            'schools'     => $schoolIds->count(),
            'teachers'    => User::where('role', 'teacher')->whereIn('school_id', $schoolIds)->count(),
            'students'    => User::where('role', 'student')->whereIn('school_id', $schoolIds)->count(),
        ]);
    }

    public function export(): JsonResponse
    {
        abort(501, 'Export not yet implemented.');
    }
}
