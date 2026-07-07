<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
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
