<?php

namespace App\Http\Controllers\Api\Manager;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ManagerUserController extends Controller
{
    use ApiResponse;

    public function teachers(Request $request): JsonResponse
    {
        $users = User::where('role', 'teacher')
            ->where('area_id', auth()->user()->area_id)
            ->with(['school'])
            ->withCount('students')
            ->get();

        return $this->successResponse($users);
    }

    public function students(Request $request): JsonResponse
    {
        $users = User::where('role', 'student')
            ->where('area_id', auth()->user()->area_id)
            ->with(['school', 'teacherAssignment.teacher:id,name,email'])
            ->get();

        return $this->successResponse($users);
    }
}
