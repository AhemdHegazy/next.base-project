<?php

namespace App\Http\Controllers\Api\Public;

use App\Domain\Users\Actions\AssignStudentToTeacher;
use App\Domain\Users\Actions\NotifyAssignment;
use App\Exceptions\InviteUnavailable;
use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\RegisterStudentRequest;
use App\Http\Traits\ApiResponse;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

/**
 * Resolves a teacher's invite code for the public /join/{code} screen, and completes
 * student self-registration through that same code.
 *
 * show() deliberately returns only display strings — a name and the geography the
 * student will inherit. Nothing there is authenticated, so no ids and no contact
 * details. register() is the endpoint that actually creates the account.
 */
class InviteController extends Controller
{
    use ApiResponse;

    public function show(string $code): JsonResponse
    {
        $teacher = $this->resolveTeacherOrFail($code);
        $count   = $teacher->assignedStudents()->count();

        return $this->successResponse([
            'teacher'    => ['name' => $teacher->name],
            'area'       => $teacher->area?->name_ar,
            'department' => $teacher->department?->name_ar,
            'school'     => $teacher->school?->name_ar,
            'seats_left' => User::MAX_STUDENTS - $count,
        ]);
    }

    /**
     * Student self-registration through a teacher's invite link.
     *
     * The link's three failure states are re-checked here and not only on resolve — a
     * student can sit on the form while the teacher fills up or is deactivated.
     *
     * Unlike the retired /auth/register-student endpoint, this issues a token
     * immediately so the SPA can sign the student straight in.
     */
    public function register(
        RegisterStudentRequest $request,
        string $code,
        AssignStudentToTeacher $assign,
        NotifyAssignment $notify,
    ): JsonResponse {
        $teacher = $this->resolveTeacherOrFail($code);
        $data    = $request->validated();

        $student = DB::transaction(function () use ($teacher, $data, $assign) {
            $student = User::create([
                'name'          => $data['name'],
                'email'         => $data['email'],
                'password'      => $data['password'],   // hashed by the model's 'password' => 'hashed' cast
                'phone'         => $data['phone'] ?? null,
                'role'          => 'student',
                'is_active'     => true,
                'area_id'       => $teacher->area_id,
                'department_id' => $teacher->department_id,
                'school_id'     => $teacher->school_id,
            ]);

            // assignedBy = null → self-enrolled via link. The guard above already turned "full" into the
            // friendly 409; this call is the backstop that re-checks role/same-area/capacity.
            $assign->execute($teacher, $student, null);

            return $student;
        });

        // After the pivot has committed — a notification written inside the
        // transaction would roll back with it, and would fire before the
        // assignment it announces actually exists.
        $notify->forSelfEnrolled($teacher, $student);

        $token = $student->createToken('api')->plainTextToken;

        return $this->successResponse([
            'user' => [
                'id' => $student->id, 'name' => $student->name, 'email' => $student->email,
                'role' => $student->role, 'area_id' => $student->area_id,
                'department_id' => $student->department_id, 'school_id' => $student->school_id,
            ],
            'access_token' => $token,
            'token_type'   => 'Bearer',
            'expires_in'   => 31536000,
        ], 'تم إنشاء الحساب بنجاح.', 201);
    }

    /** The single place the three refusals are decided, shared by show() and register(). */
    private function resolveTeacherOrFail(string $code): User
    {
        $teacher = User::with(['area', 'department', 'school'])
            ->where('role', 'teacher')
            ->where('invite_code', $code)
            ->first();

        if (! $teacher)            throw InviteUnavailable::notFound();
        if (! $teacher->is_active) throw InviteUnavailable::inactive();
        if ($teacher->assignedStudents()->count() >= User::MAX_STUDENTS) throw InviteUnavailable::full();

        return $teacher;
    }
}
