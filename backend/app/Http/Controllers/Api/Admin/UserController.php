<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Users\Actions\CreateUser;
use App\Domain\Users\Actions\DeleteUser;
use App\Domain\Users\Actions\NotifyAssignment;
use App\Domain\Users\Actions\SendWelcomeEmail;
use App\Domain\Users\Actions\SetUserActive;
use App\Domain\Users\Actions\SetUserPassword;
use App\Domain\Users\Actions\UpdateUser;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\SetUserPasswordRequest;
use App\Http\Requests\Admin\StoreUserRequest;
use App\Http\Requests\Admin\UpdateUserRequest;
use App\Http\Resources\UserResource;
use App\Http\Traits\ApiResponse;
use App\Mail\TemporaryPasswordMail;
use App\Models\School;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

class UserController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $perPage = min((int) ($request->per_page ?? 25), 100);

        $query = User::with(['area', 'department', 'school']);

        if ($request->role) $query->where('role', $request->role);

        // Only students can hold a passport — eager-load it for that list alone
        // (one extra query, no N+1) and let the other role lists skip it entirely.
        if ($request->role === 'student') $query->with('passportRecord');

        if ($request->area_id) $query->where('area_id', $request->area_id);
        if ($request->department_id) $query->where('department_id', $request->department_id);
        if ($request->school_id) $query->where('school_id', $request->school_id);
        if ($request->has('is_active')) $query->where('is_active', (bool) $request->is_active);
        if ($request->search) {
            $query->where(fn ($q) =>
                $q->where('name', 'like', "%{$request->search}%")
                  ->orWhere('email', 'like', "%{$request->search}%")
            );
        }

        if ($request->role === 'teacher') {
            $query->withCount('students as students_count');
        }

        if ($request->role === 'manager') {
            // The subqueries read from `users` too, so the inner table needs an alias —
            // otherwise `department_id` resolves to the subquery's own row and the
            // correlation collapses into `x = x`, counting every user in the system.
            $query->select('users.*')
                ->selectSub(
                    DB::table('users as dept_teachers')
                        ->selectRaw('COUNT(*)')
                        ->whereColumn('dept_teachers.department_id', 'users.department_id')
                        ->where('dept_teachers.role', 'teacher'),
                    'teachers_count'
                )->selectSub(
                    DB::table('users as dept_students')
                        ->selectRaw('COUNT(*)')
                        ->whereColumn('dept_students.department_id', 'users.department_id')
                        ->where('dept_students.role', 'student'),
                    'students_count'
                );
        }

        return $this->paginatedResponse($query->paginate($perPage), UserResource::class);
    }

    public function store(StoreUserRequest $request, CreateUser $action, SendWelcomeEmail $welcome): JsonResponse
    {
        $data = $request->validated();

        // StoreUserRequest marks `password` required, so the fallback is future-proofing
        // for the day the field becomes optional — it keeps the account usable either way.
        $plain = $data['password'] ?? Str::password(10);
        $data['password'] = $plain;   // CreateUser hashes it

        $user = $action->execute($data);
        $user->load(['area', 'department', 'school']);

        // Best-effort: SendWelcomeEmail swallows failures, so a mail outage
        // can never undo a successful creation.
        $welcome->execute($user, $plain);

        return response()->json(['success' => true, 'data' => new UserResource($user)], 201);
    }

    public function sendEmail(User $user, SendWelcomeEmail $welcome): JsonResponse
    {
        $ok = $welcome->execute($user);   // no password on resend — we never store plaintext

        // `success` stays true even when the send failed: the frontend client throws on
        // success:false, which would make the "تعذر" branch unreachable and surface a
        // generic English error instead. The outcome rides inside `data` instead.
        return response()->json([
            'success' => true,
            'data'    => ['sent' => $ok],
            'message' => $ok ? 'تم إرسال البريد' : 'تعذر إرسال البريد',
        ]);
    }

    public function sendEmailsBulk(Request $request, SendWelcomeEmail $welcome): JsonResponse
    {
        $ids = $request->validate([
            'user_ids'   => 'required|array|min:1',
            'user_ids.*' => 'integer|exists:users,id',
        ])['user_ids'];

        $sent = 0;
        User::whereIn('id', $ids)->chunkById(100, function ($users) use ($welcome, &$sent) {
            foreach ($users as $u) {
                if ($welcome->execute($u)) $sent++;
            }
        });

        return response()->json([
            'success' => true,
            'data'    => ['sent' => $sent],
            'message' => "تم إرسال $sent بريد",
        ]);
    }

    public function show(User $user): JsonResponse
    {
        $user->load(['area', 'department', 'school', 'passportRecord']);
        return response()->json(['success' => true, 'data' => new UserResource($user)]);
    }

    public function update(UpdateUserRequest $request, User $user, UpdateUser $action): JsonResponse
    {
        $user = $action->execute($user, $request->validated());
        return response()->json(['success' => true, 'data' => new UserResource($user)]);
    }

    public function destroy(User $user, DeleteUser $action): JsonResponse
    {
        $action->execute($user);
        return response()->json(['success' => true, 'data' => null]);
    }

    public function activate(User $user, SetUserActive $action): JsonResponse
    {
        $action->execute($user, true);
        return response()->json(['success' => true, 'data' => null, 'message' => 'User activated']);
    }

    public function deactivate(User $user, SetUserActive $action): JsonResponse
    {
        $action->execute($user, false);
        return response()->json(['success' => true, 'data' => null, 'message' => 'User deactivated']);
    }

    public function autoAssignStudents(User $user, NotifyAssignment $notify): JsonResponse
    {
        abort_if($user->role !== 'teacher', 422, 'المستخدم ليس ميسراً');

        // Resolve department: prefer direct column, fall back through school
        $deptId = $user->department_id
            ?? $user->school?->department_id
            ?? optional(School::find($user->school_id))->department_id;

        abort_if(!$deptId, 422, 'الميسر غير مرتبط بإدارة تعليمية');

        $current  = $user->assignedStudents()->count();
        $capacity = User::MAX_STUDENTS - $current;

        if ($capacity <= 0) {
            return $this->successResponse(['assigned' => 0, 'total' => $current]);
        }

        $takenIds = DB::table('teacher_student')->pluck('student_id');

        $studentIds = User::where('role', 'student')
            ->where(fn ($q) => $q
                ->where('department_id', $deptId)
                ->orWhereHas('school', fn ($sq) => $sq->where('department_id', $deptId))
            )
            ->whereNotIn('id', $takenIds)
            ->limit($capacity)
            ->pluck('id');

        if ($studentIds->isEmpty()) {
            return $this->successResponse(['assigned' => 0, 'total' => $current]);
        }

        $adminId   = request()->user()?->id;
        $now       = now();
        $pivotRows = $studentIds->mapWithKeys(
            fn ($id) => [$id => ['assigned_at' => $now, 'assigned_by' => $adminId]]
        )->all();

        $user->assignedStudents()->attach($pivotRows);

        $notify->forBulk($user, User::whereIn('id', $studentIds)->get(['id', 'name', 'email']));

        return $this->successResponse(['assigned' => $studentIds->count(), 'total' => $current + $studentIds->count()]);
    }

    /**
     * Return (and mint if missing) a teacher's public student-registration invite code.
     * Covers legacy rows that bypassed the User::saving hook.
     */
    public function ensureInviteLink(User $user): JsonResponse
    {
        abort_if($user->role !== 'teacher', 422, 'رابط التسجيل متاح للميسرين فقط.');

        $minted = empty($user->invite_code);
        if ($minted) {
            $user->save(); // User::saving fills invite_code for teachers
            $user->refresh();
        }

        return $this->successResponse([
            'code'   => $user->invite_code,
            'minted' => $minted,
        ]);
    }

    public function setPassword(SetUserPasswordRequest $request, User $user, SetUserPassword $action): JsonResponse
    {
        // Admins rotate their own password through the profile screen — this endpoint
        // exists for the teacher/student/manager accounts an admin administers.
        abort_if($user->isAdmin(), 422, 'لا يمكن تغيير كلمة مرور مشرف من هنا.');

        $password = $request->validated()['password'];
        $action->execute($user, $password);

        if ($request->boolean('notify')) {
            // Best-effort: the password is already saved, so a mail outage must not
            // fail the request and make the admin think nothing changed.
            try {
                Mail::to($user->email)->send(new TemporaryPasswordMail($password, $user->name));
            } catch (\Throwable $e) {
                Log::warning('Password email failed', ['user' => $user->id, 'e' => $e->getMessage()]);
            }
        }

        return response()->json(['success' => true, 'data' => null, 'message' => 'تم تغيير كلمة المرور']);
    }
}
