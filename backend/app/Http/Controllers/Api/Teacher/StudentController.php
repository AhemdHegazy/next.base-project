<?php

namespace App\Http\Controllers\Api\Teacher;

use App\Domain\Users\Actions\AssignStudentToTeacher;
use App\Http\Controllers\Controller;
use App\Http\Requests\Teacher\StoreTeacherStudentRequest;
use App\Http\Resources\UserResource;
use App\Http\Traits\ApiResponse;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class StudentController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $perPage = min((int) ($request->per_page ?? 15), 100);
        $query = auth()->user()->students()->with(['school', 'area', 'passportRecord']);

        if ($request->filled('search')) {
            $query->where(fn ($q) => $q->where('name', 'like', "%{$request->search}%")
                ->orWhere('email', 'like', "%{$request->search}%"));
        }

        return $this->paginatedResponse($query->paginate($perPage), UserResource::class);
    }

    public function show(User $student): JsonResponse
    {
        $isAssigned = auth()->user()->students()->where('users.id', $student->id)->exists();
        abort_unless($isAssigned, 403);

        return $this->successResponse(new UserResource($student->load(['school', 'area', 'passportRecord'])));
    }

    /**
     * Teacher-created student. Scope comes from the teacher; no welcome email —
     * the teacher shares email + password with the student out of band.
     */
    public function store(
        StoreTeacherStudentRequest $request,
        AssignStudentToTeacher $assign,
    ): JsonResponse {
        /** @var User $teacher */
        $teacher = $request->user();

        if ($teacher->isAtCapacity()) {
            return $this->errorResponse(
                'وصلت إلى الحد الأقصى لعدد الطلاب ('.User::MAX_STUDENTS.').',
                'TEACHER_AT_CAPACITY',
                null,
                422,
            );
        }

        $data = $request->validated();

        $student = DB::transaction(function () use ($teacher, $data, $assign) {
            // Plain password — hashed by User's `password` => `hashed` cast.
            // Do not use CreateUser here (it Hash::make's again and double-hashes).
            $student = User::create([
                'name'          => $data['name'],
                'email'         => $data['email'],
                'password'      => $data['password'],
                'phone'         => $data['phone'] ?? null,
                'role'          => 'student',
                'is_active'     => true,
                'area_id'       => $teacher->area_id,
                'department_id' => $teacher->department_id,
                'school_id'     => $teacher->school_id,
            ]);

            $assign->execute($teacher, $student, $teacher);

            return $student;
        });

        return response()->json([
            'success' => true,
            'data'    => new UserResource($student->load(['school', 'area'])),
            'message' => 'تم إنشاء حساب الطالب. شارك البريد وكلمة المرور معه لتسجيل الدخول.',
        ], 201);
    }
}
