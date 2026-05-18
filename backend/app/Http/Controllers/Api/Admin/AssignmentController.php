<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\TeacherStudent;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AssignmentController extends Controller
{
    use ApiResponse;

    public function store(Request $request): JsonResponse
    {
        $request->validate([
            'teacher_id' => 'required|exists:users,id',
            'student_id' => 'required|exists:users,id',
        ]);

        $teacher = User::findOrFail($request->teacher_id);
        $student = User::findOrFail($request->student_id);

        if ($teacher->role !== 'teacher') {
            return $this->errorResponse('User is not a teacher', 'NOT_TEACHER', null, 422);
        }

        if ($student->role !== 'student') {
            return $this->errorResponse('User is not a student', 'NOT_STUDENT', null, 422);
        }

        if (TeacherStudent::where('student_id', $student->id)->exists()) {
            return $this->errorResponse('Student is already assigned to a teacher', 'ALREADY_ASSIGNED', null, 422);
        }

        $count = TeacherStudent::where('teacher_id', $teacher->id)->count();
        if ($count >= 100) {
            return $this->errorResponse('Teacher has reached the maximum of 100 students', 'MAX_STUDENTS', null, 422);
        }

        $assignment = TeacherStudent::create([
            'teacher_id' => $teacher->id,
            'student_id' => $student->id,
        ]);

        return $this->successResponse($assignment->load(['teacher', 'student']), null, 201);
    }

    public function destroy(User $student): JsonResponse
    {
        TeacherStudent::where('student_id', $student->id)->delete();

        return $this->successResponse(null, 'Assignment removed');
    }
}
