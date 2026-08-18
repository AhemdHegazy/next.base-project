<?php

namespace App\Http\Controllers\Api\Manager;

use App\Domain\Users\Actions\CreateUser;
use App\Domain\Users\Actions\SendWelcomeEmail;
use App\Http\Controllers\Controller;
use App\Http\Requests\Manager\StoreManagerTeacherRequest;
use App\Http\Resources\UserResource;
use App\Http\Traits\ApiResponse;
use App\Models\School;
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

    /**
     * Create a teacher inside the manager's department. School must belong to
     * that department; role / area / department are taken from the manager
     * (and school), never from the client payload.
     */
    public function storeTeacher(
        StoreManagerTeacherRequest $request,
        CreateUser $action,
        SendWelcomeEmail $welcome,
    ): JsonResponse {
        /** @var User $manager */
        $manager = $request->user();
        $data = $request->validated();
        $school = School::query()->findOrFail($data['school_id']);

        $plain = $data['password'];
        $user = $action->execute([
            'name'          => $data['name'],
            'email'         => $data['email'],
            'password'      => $plain,
            'phone'         => $data['phone'] ?? null,
            'address'       => $data['address'],
            'role'          => 'teacher',
            'area_id'       => $manager->area_id ?? $school->area_id,
            'department_id' => $manager->department_id,
            'school_id'     => $school->id,
            'is_active'     => true,
        ]);

        $user->load(['area', 'department', 'school']);
        $welcome->execute($user, $plain);

        return response()->json([
            'success' => true,
            'data'    => new UserResource($user),
        ], 201);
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

    /**
     * Return (and mint if missing) a teacher's invite code, scoped to the manager's department.
     */
    public function ensureInviteLink(User $teacher): JsonResponse
    {
        $deptId = $this->deptId();
        $teacherDeptId = $teacher->department_id
            ?? $teacher->school?->department_id;

        if (! $deptId || $teacher->role !== 'teacher' || $teacherDeptId !== $deptId) {
            return $this->errorResponse('غير مصرح', 'FORBIDDEN', null, 403);
        }

        $minted = empty($teacher->invite_code);
        if ($minted) {
            $teacher->save();
            $teacher->refresh();
        }

        return $this->successResponse([
            'code'   => $teacher->invite_code,
            'minted' => $minted,
        ]);
    }

    public function teacherStudents(Request $request, User $teacher): JsonResponse
    {
        $deptId = $this->deptId();
        $teacherDeptId = $teacher->school?->department_id;

        if (!$deptId || $teacherDeptId !== $deptId || $teacher->role !== 'teacher') {
            return $this->errorResponse('غير مصرح لك بهذا الإجراء', 403);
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
