<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Users\Actions\AssignStudentToTeacher;
use App\Domain\Users\Actions\NotifyAssignment;
use App\Domain\Users\Actions\UnassignStudent;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AssignStudentRequest;
use App\Http\Resources\UserResource;
use App\Http\Traits\ApiResponse;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AssignmentController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $perPage = min((int) ($request->per_page ?? 25), 100);

        $teachers = User::where('role', 'teacher')
            ->withCount('assignedStudents')
            ->with(['area', 'school'])
            ->paginate($perPage);

        return $this->paginatedResponse($teachers, UserResource::class);
    }

    public function assign(AssignStudentRequest $request, AssignStudentToTeacher $action, NotifyAssignment $notify): JsonResponse
    {
        $teacher = User::findOrFail($request->teacher_id);
        $student = User::findOrFail($request->student_id);

        $action->execute($teacher, $student, $request->user());
        $notify->forSingle($teacher, $student); // after the pivot is committed

        return response()->json(['success' => true, 'data' => null, 'message' => 'Student assigned'], 201);
    }

    public function unassign(User $student, UnassignStudent $action): JsonResponse
    {
        $action->execute($student);
        return response()->json(['success' => true, 'data' => null]);
    }
}
