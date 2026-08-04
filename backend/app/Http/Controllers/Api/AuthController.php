<?php

namespace App\Http\Controllers\Api;

use App\Domain\Users\Actions\AssignStudentToTeacher;
use App\Domain\Users\Actions\CreateUser;
use App\Exceptions\InviteUnavailable;
use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\RegisterStaffRequest;
use App\Http\Requests\Auth\RegisterStudentRequest;
use App\Http\Traits\ApiResponse;
use App\Mail\PasswordResetOtpMail;
use App\Models\PasswordResetOtp;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\Rules\Password as PasswordRule;

class AuthController extends Controller
{
    use ApiResponse;

    /**
     * Public self-registration for ميسر (teacher) and منسق (manager).
     *
     * The account is created inactive and stays unusable until an admin approves it
     * from /admin/teachers or /admin/managers (filter "غير نشط"). No token is issued
     * and no welcome mail is sent: login() already rejects is_active=false with
     * ACCOUNT_INACTIVE, and the applicant chose their own password, so there is
     * nothing to mail them.
     */
    public function register(RegisterStaffRequest $request, CreateUser $action): JsonResponse
    {
        $data = $request->validated();

        unset($data['password_confirmation']);

        // Never trust the client for this: the request rules already restrict role to
        // teacher|manager, and the account must land in the pending-approval state.
        $data['is_active'] = false;

        $user = $action->execute($data);

        return $this->successResponse([
            'user' => [
                'id'    => $user->id,
                'name'  => $user->name,
                'email' => $user->email,
                'role'  => $user->role,
            ],
            'pending_approval' => true,
        ], 'تم إنشاء الحساب بنجاح. سيتم تفعيله بعد مراجعة الإدارة.', 201);
    }

    /**
     * Student self-registration through a teacher's invite link.
     *
     * The link's three failure states are re-checked here and not only on resolve — a
     * student can sit on the form while the teacher fills up or is deactivated. The
     * teacher row is locked for the duration so two simultaneous submissions cannot
     * both take the last seat.
     *
     * No token is issued: the SPA calls its existing signIn() with the credentials the
     * student just typed, which reuses the one session path login already owns.
     */
    public function registerStudent(
        RegisterStudentRequest $request,
        CreateUser $createUser,
        AssignStudentToTeacher $assign
    ): JsonResponse {
        $data = $request->validated();

        // No try/catch: InviteUnavailable renders itself, and letting it propagate out of
        // the transaction is what rolls back a half-created student.
        $user = DB::transaction(function () use ($data, $createUser, $assign) {
            $teacher = User::where('role', 'teacher')
                ->where('invite_code', $data['invite_code'])
                ->lockForUpdate()
                ->first();

            if (! $teacher) {
                throw InviteUnavailable::notFound();
            }

            if (! $teacher->is_active) {
                throw InviteUnavailable::inactive();
            }

            if ($teacher->isAtCapacity()) {
                throw InviteUnavailable::full();
            }

            $student = $createUser->execute([
                'name'          => $data['name'],
                'email'         => $data['email'],
                'password'      => $data['password'],
                'role'          => 'student',
                'is_active'     => true,
                'area_id'       => $teacher->area_id,
                'district_id'   => $teacher->district_id,
                'department_id' => $teacher->department_id,
                'school_id'     => $teacher->school_id,
            ]);

            // assignedBy stays null — that is what "self-enrolled via link" looks like.
            $assign->execute($teacher, $student);

            return $student;
        });

        return $this->successResponse([
            'user' => [
                'id'    => $user->id,
                'name'  => $user->name,
                'email' => $user->email,
                'role'  => $user->role,
            ],
        ], 'تم إنشاء حسابك بنجاح.', 201);
    }

    public function login(Request $request): JsonResponse
    {
        $request->validate([
            'email'    => 'required|email',
            'password' => 'required|string',
        ]);

        $user = User::where('email', $request->email)->first();

        if (! $user || ! Hash::check($request->password, $user->password)) {
            return $this->errorResponse(__('auth.invalidCredentials'), 'INVALID_CREDENTIALS', null, 401);
        }

        if (! $user->is_active) {
            return $this->errorResponse(__('auth.accountInactive'), 'ACCOUNT_INACTIVE', null, 403);
        }

        $token = $user->createToken('api')->plainTextToken;

        return $this->successResponse([
            'user' => [
                'id'            => $user->id,
                'name'          => $user->name,
                'email'         => $user->email,
                'role'          => $user->role,
                'area_id'       => $user->area_id,
                'department_id' => $user->department_id,
                'school_id'     => $user->school_id,
            ],
            'access_token' => $token,
            'token_type'   => 'Bearer',
            'expires_in'   => 31536000, // Sanctum tokens don't expire — send 1yr for client compatibility
        ], 'Login successful');
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user()->load(['area', 'department', 'school']);

        return $this->successResponse(['user' => $user]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()->delete();

        return $this->successResponse(null, 'Logged out successfully');
    }

    public function forgotPassword(Request $request): JsonResponse
    {
        $request->validate(['email' => 'required|email']);

        $email = $request->email;
        $user  = User::where('email', $email)->first();

        if ($user) {
            $otp = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);

            PasswordResetOtp::where('email', $email)->delete();

            PasswordResetOtp::create([
                'email'      => $email,
                'otp_code'   => Hash::make($otp),
                'expires_at' => now()->addMinutes(10),
            ]);

            Mail::to($email)->send(new PasswordResetOtpMail($otp, $user->name));
        }

        return $this->successResponse(null, 'If this email is registered, an OTP has been sent.');
    }

    public function resetPassword(Request $request): JsonResponse
    {
        $request->validate([
            'email'                 => 'required|email',
            'otp'                   => 'required|digits:6',
            'password'              => ['required', 'confirmed', PasswordRule::min(8)],
        ]);

        $record = PasswordResetOtp::where('email', $request->email)
            ->valid()
            ->latest()
            ->first();

        if (! $record || ! Hash::check($request->otp, $record->otp_code)) {
            return $this->errorResponse('رمز التحقق غير صحيح أو منتهي الصلاحية', 'OTP_INVALID', null, 422);
        }

        $user = User::where('email', $request->email)->first();

        if (! $user) {
            return $this->errorResponse('User not found', 'USER_NOT_FOUND', null, 404);
        }

        $user->forceFill(['password' => Hash::make($request->password)])->save();

        $record->update(['used_at' => now()]);

        return $this->successResponse(null, 'Password reset successfully.');
    }
}
