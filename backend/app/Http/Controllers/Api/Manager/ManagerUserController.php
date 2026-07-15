<?php

namespace App\Http\Controllers\Api\Manager;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Http\Traits\ApiResponse;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ManagerUserController extends Controller
{
    use ApiResponse;

    private function deptId(): ?int
    {
        /** @var \App\Models\User|null $user */
        $user = request()->user();
        return $user?->department_id;
    }

    public function teachers(Request $request): JsonResponse
    {
        $deptId = $this->deptId();
        if (!$deptId) return $this->successResponse(['data' => [], 'meta' => []]);

        $query = User::where('role', 'teacher')
            ->whereHas('school', fn ($q) => $q->where('department_id', $deptId))
            ->with(['school.department'])
            ->withCount('students');

        if ($request->filled('search')) {
            $query->where(fn ($q) => $q->where('name', 'like', "%{$request->search}%")
                ->orWhere('email', 'like', "%{$request->search}%"));
        }
        if ($request->filled('school_id')) {
            $query->where('school_id', $request->school_id);
        }

        if ($request->boolean('no_pagination')) {
            return $this->successResponse($query->get());
        }

        return $this->successResponse($query->paginate(min($request->integer('per_page', 15), 100)));
    }

    public function students(Request $request): JsonResponse
    {
        $deptId = $this->deptId();
        if (!$deptId) return $this->successResponse(['data' => [], 'meta' => []]);

        $query = User::where('role', 'student')
            ->whereHas('school', fn ($q) => $q->where('department_id', $deptId))
            ->with(['school', 'teacherAssignment.teacher:id,name,email', 'passportRecord']);

        if ($request->filled('search')) {
            $query->where(fn ($q) => $q->where('name', 'like', "%{$request->search}%")
                ->orWhere('email', 'like', "%{$request->search}%"));
        }
        if ($request->filled('teacher_id')) {
            $query->whereHas('teacherAssignment', fn ($q) => $q->where('teacher_id', $request->teacher_id));
        }
        if ($request->filled('school_id')) {
            $query->where('school_id', $request->school_id);
        }

        if ($request->boolean('no_pagination')) {
            return $this->successResponse(UserResource::collection($query->get()));
        }

        return $this->paginatedResponse($query->paginate(min($request->integer('per_page', 15), 100)), UserResource::class);
    }

    public function teacherStudents(Request $request, User $teacher): JsonResponse
    {
        $deptId = $this->deptId();
        $teacherDeptId = $teacher->school?->department_id;

        if (!$deptId || $teacherDeptId !== $deptId || $teacher->role !== 'teacher') {
            return $this->errorResponse('Unauthorized', 403);
        }

        $query = User::where('role', 'student')
            ->whereHas('teacherAssignment', fn ($q) => $q->where('teacher_id', $teacher->id))
            ->with(['school']);

        if ($request->filled('search')) {
            $query->where(fn ($q) => $q->where('name', 'like', "%{$request->search}%")
                ->orWhere('email', 'like', "%{$request->search}%"));
        }

        return $this->successResponse($query->paginate(15));
    }
}
