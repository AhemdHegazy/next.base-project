<?php

namespace App\Http\Controllers\Api\Teacher;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\User;
use Illuminate\Http\JsonResponse;

class StudentController extends Controller
{
    use ApiResponse;

    public function index(): JsonResponse
    {
        $students = auth()->user()->students()->with(['school', 'grades.activity'])->get();

        return $this->successResponse($students);
    }

    public function show(User $student): JsonResponse
    {
        $isAssigned = auth()->user()->students()->where('users.id', $student->id)->exists();
        abort_unless($isAssigned, 403);

        return $this->successResponse($student->load(['school', 'grades.activity']));
    }
}
