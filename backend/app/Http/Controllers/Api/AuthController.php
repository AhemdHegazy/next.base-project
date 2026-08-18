<?php

namespace App\Http\Controllers\Api;

use App\Domain\Users\Actions\CreateUser;
use App\Models\SiteSetting;
use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\RegisterStaffRequest;
use App\Http\Traits\ApiResponse;
use App\Mail\PasswordResetOtpMail;
use App\Models\PasswordResetOtp;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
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

        $role = $data['role'];
        $settings = SiteSetting::current();

        $autoApprove = $role === 'teacher'
            ? $settings->teacher_registration_auto_approve
            : $settings->manager_registration_auto_approve;

        // Never trust the client for this — only the platform setting decides whether
        // the account can sign in immediately or waits for admin approval.
        $data['is_active'] = $autoApprove;

        $user = $action->execute($data);

        $message = $autoApprove
            ? 'تم إنشاء الحساب بنجاح. يمكنك تسجيل الدخول الآن.'
            : 'تم إنشاء الحساب بنجاح. سيتم تفعيله بعد مراجعة الإدارة.';

        return $this->successResponse([
            'user' => [
                'id'    => $user->id,
                'name'  => $user->name,
                'email' => $user->email,
                'role'  => $user->role,
            ],
            'pending_approval' => ! $autoApprove,
        ], $message, 201);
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
        ], 'تم تسجيل الدخول بنجاح');
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user()->load(['area', 'department', 'school']);

        return $this->successResponse(['user' => $user]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()->delete();

        return $this->successResponse(null, 'تم تسجيل الخروج بنجاح');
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

        return $this->successResponse(null, 'إذا كان هذا البريد الإلكتروني مسجلاً لدينا، فقد تم إرسال رمز التحقق إليه.');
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
            return $this->errorResponse('المستخدم غير موجود', 'USER_NOT_FOUND', null, 404);
        }

        $user->forceFill(['password' => Hash::make($request->password)])->save();

        $record->update(['used_at' => now()]);

        return $this->successResponse(null, 'تم تعيين كلمة المرور الجديدة بنجاح.');
    }
}
