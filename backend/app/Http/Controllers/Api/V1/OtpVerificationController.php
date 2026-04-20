<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\VerifyOtpRequest;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;

class OtpVerificationController extends Controller
{
    /**
     * Verify OTP code sent via email.
     *
     * @param Request $request
     * @return JsonResponse
     */
    public function verifyOtp(VerifyOtpRequest $request): JsonResponse
    {
        // Rate limiting: 5 attempts per minute per email
        $key = 'otp_verification:' . $request->email;
        
        if (RateLimiter::tooManyAttempts($key, 5)) {
            $seconds = RateLimiter::availableIn($key);
            return $this->error(
                code: 'TOO_MANY_ATTEMPTS',
                message: "Too many verification attempts. Please try again in {$seconds} seconds.",
                details: ['retry_after' => $seconds],
                status: 429,
            );
        }

        try {
            // Security: Don't reveal if email exists - check internally
            $user = User::where('email', $request->email)->first();

            // If user doesn't exist, return same error as invalid OTP (prevent enumeration)
            if (!$user) {
                RateLimiter::hit($key, 60);
                return $this->error(
                    code: 'INVALID_OTP',
                    message: 'Invalid verification code. Please try again.',
                    status: 400,
                );
            }

            // Check if test OTP mode is active (only in local environment)
            $isTestOtpActive = app()->environment('local') && config('app.test_otp_active', false);
            $isTestOtp = $isTestOtpActive && $request->otp === '123456';

            // Skip OTP validation checks if using test OTP
            if (!$isTestOtp) {
                // Check if OTP exists
                if (!$user->otp_code) {
                    RateLimiter::hit($key, 60);
                    return $this->error(
                        code: 'OTP_NOT_FOUND',
                        message: 'No verification code found. Please request a new one.',
                        status: 404,
                    );
                }

                // Check if OTP is already verified
                if ($user->otp_verified_at) {
                    RateLimiter::hit($key, 60);
                    return $this->error(
                        code: 'OTP_ALREADY_VERIFIED',
                        message: 'This verification code has already been used.',
                        status: 400,
                    );
                }

                // Check if OTP is expired
                if ($user->otp_expires_at && $user->otp_expires_at->isPast()) {
                    RateLimiter::hit($key, 60);
                    return $this->error(
                        code: 'OTP_EXPIRED',
                        message: 'Verification code has expired. Please request a new one.',
                        status: 400,
                    );
                }
            }

            // Verify OTP
            // Allow test OTP "123456" if TEST_OTP_ACTIVE is enabled
            if (!$isTestOtp && !Hash::check($request->otp, $user->otp_code)) {
                RateLimiter::hit($key, 60);
                return $this->error(
                    code: 'INVALID_OTP',
                    message: 'Invalid verification code. Please try again.',
                    status: 400,
                );
            }

            // OTP is valid - mark as verified and activate account
            $user->update([
                'otp_verified_at' => now(),
                'email_verified_at' => now(), // Also mark email as verified
                'otp_code' => null, // Clear OTP after successful verification
                'otp_expires_at' => null,
            ]);

            // Clear rate limiter on success
            RateLimiter::clear($key);

            return $this->success([
                'user' => $user,
                'verified' => true,
            ], 'Email verified successfully. Your account is now active.');
        } catch (\Exception $e) {
            RateLimiter::hit($key, 60);
            return $this->error(
                code: 'VERIFICATION_FAILED',
                message: 'Verification failed. Please try again.',
                details: app()->environment('local') ? ['exception' => $e->getMessage()] : [],
                status: 500,
            );
        }
    }
}
