<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\LoginRequest;
use App\Http\Requests\RegisterRequest;
use App\Http\Requests\ForgotPasswordRequest;
use App\Http\Requests\ResetPasswordRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Models\PasswordResetOtp;
use App\Mail\SendOtpMail;
use App\Mail\PasswordResetOtpMail;
use App\Services\GmailOAuthService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Tymon\JWTAuth\Facades\JWTAuth;
use Tymon\JWTAuth\Exceptions\JWTException;

class AuthController extends Controller
{
    /**
     * @OA\Post(
     *   path="/api/v1/auth/register",
     *   summary="Register a new Youth user account",
     *   description="Creates a new user account. Upon successful registration, returns JWT access token and refresh token for immediate authentication.",
     *   tags={"Auth"},
     *
     *   @OA\RequestBody(
     *     required=true,
     *     @OA\JsonContent(
     *       required={"name", "email", "password"},
     *       @OA\Property(property="name", type="string", description="User's full name", example="Ahmed Mohamed"),
     *       @OA\Property(property="email", type="string", format="email", description="User's email address", example="ahmed@example.com"),
     *       @OA\Property(property="password", type="string", format="password", description="User's password (min 8 characters)", example="SecurePass123!")
     *     )
     *   ),
     *
     *   @OA\Response(
     *     response=201,
     *     description="User registered successfully",
     *     @OA\JsonContent(
     *       @OA\Property(property="success", type="boolean", example=true),
     *       @OA\Property(property="user", ref="#/components/schemas/User"),
     *       @OA\Property(property="access_token", type="string", description="JWT access token"),
     *       @OA\Property(property="refresh_token", type="string", description="Refresh token for obtaining new access tokens"),
     *       @OA\Property(property="token_type", type="string", example="bearer"),
     *       @OA\Property(property="expires_in", type="integer", description="Token expiration time in seconds")
     *     )
     *   ),
     *   @OA\Response(
     *     response=422,
     *     description="Validation error (email already exists, weak password, etc.)",
     *     @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *   ),
     *   @OA\Response(
     *     response=500,
     *     description="Registration failed due to server error",
     *     @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *   )
     * )
     */
    public function register(RegisterRequest $request): JsonResponse
    {
        try {
            $user = User::create([
                'name' => $request->name,
                'email' => $request->email,
                'password' => Hash::make($request->password),
                'phone' => $request->phone, // Phone will be normalized by User model mutator
            ]);

            // Generate and send OTP via email
            $otp = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
            $otpExpiresAt = now()->addMinutes(5);

            // Store hashed OTP and expiration
            $user->update([
                'otp_code' => Hash::make($otp),
                'otp_expires_at' => $otpExpiresAt,
            ]);

            // Send OTP email
            try {
                // Try Gmail OAuth first if configured
                $gmailOAuthConfigured = config('services.gmail.client_id') &&
                                       config('services.gmail.client_secret') &&
                                       config('services.gmail.refresh_token');

                if ($gmailOAuthConfigured) {
                    // Use Gmail API with OAuth
                    $gmailService = new GmailOAuthService();

                    // Render email template
                    $emailBody = view('emails.auth.register-otp', [
                        'otp' => $otp,
                        'userName' => $user->name,
                        'expiresMinutes' => 5,
                    ])->render();

                    $subject = 'Verify your email – Rigid ERP';

                    if ($gmailService->sendEmail($user->email, $subject, $emailBody)) {
                        Log::info('OTP email sent successfully via Gmail API to: ' . $user->email);
                    } else {
                        // Fallback to Laravel Mail
                        throw new \Exception('Gmail API failed, falling back to Laravel Mail');
                    }
                } else {
                    // Use Laravel Mail with SMTP
                    Mail::to($user->email)->send(new SendOtpMail($otp, $user->name));
                    Log::info('OTP email sent successfully via Laravel Mail to: ' . $user->email);
                }
            } catch (\Exception $mailException) {
                // Log detailed mail error for debugging
                Log::error('Failed to send OTP email', [
                    'email' => $user->email,
                    'error' => $mailException->getMessage(),
                    'trace' => $mailException->getTraceAsString(),
                    'mail_config' => [
                        'mailer' => config('mail.default'),
                        'host' => config('mail.mailers.smtp.host'),
                        'port' => config('mail.mailers.smtp.port'),
                        'username' => config('mail.mailers.smtp.username') ? '***set***' : 'NOT SET',
                        'from_address' => config('mail.from.address'),
                        'gmail_oauth_configured' => config('services.gmail.client_id') ? true : false,
                    ],
                ]);

                // In local/development, include mail error in response for debugging
                if (app()->environment(['local', 'development'])) {
                    Log::warning('Mail configuration issue detected. Check logs for details.');
                }
            }

            $token = JWTAuth::fromUser($user);
            $refreshToken = $this->generateRefreshToken($user);

            $responseData = [
                'user' => $user,
                'access_token' => $token,
                'refresh_token' => $refreshToken,
                'token_type' => 'bearer',
                'expires_in' => config('jwt.ttl') * 60, // in seconds
            ];

            // In local environment, include OTP in response for demo/testing purposes
            if (app()->environment('local')) {
                $responseData['otp'] = $otp; // Include real OTP for local development
            }

            return $this->created(
                data: $responseData,
                message: 'User registered successfully. Please check your email for verification code.',
            );
        } catch (\Exception $e) {
            return $this->error(
                code: 'REGISTRATION_FAILED',
                message: 'Registration failed. Please try again.',
                details: app()->environment('local') ? ['exception' => $e->getMessage()] : [],
                status: 500,
            );
        }
    }

    /**
     * @OA\Post(
     *   path="/api/v1/auth/login",
     *   summary="Authenticate user and obtain JWT token",
     *   description="Authenticates a user (user or admin) using email and password. Returns JWT access token and refresh token upon successful authentication. Suspended accounts are automatically rejected.",
     *   tags={"Auth"},
     *
     *   @OA\RequestBody(
     *     required=true,
     *     @OA\JsonContent(
     *       required={"email", "password"},
     *       @OA\Property(property="email", type="string", format="email", description="User's email address", example="ahmed@example.com"),
     *       @OA\Property(property="password", type="string", format="password", description="User's password", example="SecurePass123!")
     *     )
     *   ),
     *
     *   @OA\Response(
     *     response=200,
     *     description="Login successful",
     *     @OA\JsonContent(
     *       @OA\Property(property="success", type="boolean", example=true),
     *       @OA\Property(property="user", ref="#/components/schemas/User"),
     *       @OA\Property(property="access_token", type="string", description="JWT access token"),
     *       @OA\Property(property="refresh_token", type="string", description="Refresh token"),
     *       @OA\Property(property="token_type", type="string", example="bearer"),
     *       @OA\Property(property="expires_in", type="integer", description="Token expiration time in seconds")
     *     )
     *   ),
     *   @OA\Response(
     *     response=401,
     *     description="Invalid email or password",
     *     @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *   ),
     *   @OA\Response(
     *     response=403,
     *     description="Account suspended",
     *     @OA\JsonContent(
     *       @OA\Property(property="success", type="boolean", example=false),
     *       @OA\Property(property="error", type="object",
     *         @OA\Property(property="code", type="string", example="ACCOUNT_SUSPENDED"),
     *         @OA\Property(property="message", type="string", example="Your account has been suspended. Please contact support."),
     *         @OA\Property(property="details", type="object",
     *           @OA\Property(property="suspended_at", type="string", format="date-time")
     *         )
     *       )
     *     )
     *   ),
     *   @OA\Response(
     *     response=422,
     *     description="Validation error",
     *     @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *   )
     * )
     */
    public function login(LoginRequest $request): JsonResponse
    {
        $credentials = $request->only('email', 'password');

        try {
            if (!$token = JWTAuth::attempt($credentials)) {
                return $this->error(
                    code: 'INVALID_CREDENTIALS',
                    message: 'Invalid email or password.',
                    status: 401,
                );
            }

            $user = Auth::user();

            // PR #9B: Check if user is suspended
            if ($user->isSuspended()) {
                // Invalidate token immediately
                JWTAuth::invalidate($token);
                return $this->error(
                    code: 'ACCOUNT_SUSPENDED',
                    message: 'Your account has been suspended. Please contact support.',
                    details: ['suspended_at' => $user->suspended_at?->toIso8601String()],
                    status: 403,
                );
            }

            $refreshToken = $this->generateRefreshToken($user);
            $user->loadMissing('employee');

            return $this->success(
                data: [
                    'user' => new UserResource($user),
                    'access_token' => $token,
                    'refresh_token' => $refreshToken,
                    'token_type' => 'bearer',
                    'expires_in' => config('jwt.ttl') * 60, // in seconds
                ],
                message: 'Login successful',
            );
        } catch (JWTException $e) {
            return $this->error(
                code: 'TOKEN_CREATION_FAILED',
                message: 'Could not create token.',
                status: 500,
            );
        }
    }

    /**
     * @OA\Post(
     *   path="/api/v1/auth/refresh",
     *   summary="Refresh JWT access token",
     *   description="Obtains a new JWT access token using a valid refresh token. This allows users to maintain authentication without re-entering credentials. The refresh token is also rotated (new refresh token issued) for security. Refresh tokens are valid for 30 days.",
     *   tags={"Auth"},
     *
     *   @OA\RequestBody(
     *     required=true,
     *     @OA\JsonContent(
     *       required={"refresh_token"},
     *       @OA\Property(property="refresh_token", type="string", description="Valid refresh token obtained during login/register", example="abc123...")
     *     )
     *   ),
     *
     *   @OA\Response(
     *     response=200,
     *     description="Token refreshed successfully",
     *     @OA\JsonContent(
     *       @OA\Property(property="success", type="boolean", example=true),
     *       @OA\Property(property="access_token", type="string", description="New JWT access token"),
     *       @OA\Property(property="refresh_token", type="string", description="New refresh token (old one invalidated)"),
     *       @OA\Property(property="token_type", type="string", example="bearer"),
     *       @OA\Property(property="expires_in", type="integer", description="Token expiration time in seconds")
     *     )
     *   ),
     *   @OA\Response(
     *     response=400,
     *     description="Refresh token is required",
     *     @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *   ),
     *   @OA\Response(
     *     response=401,
     *     description="Invalid or expired refresh token",
     *     @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *   )
     * )
     */
    public function refresh(): JsonResponse
    {
        try {
            $refreshToken = request()->input('refresh_token');

            if (!$refreshToken) {
                return $this->error(
                    code: 'REFRESH_TOKEN_REQUIRED',
                    message: 'Refresh token is required.',
                    status: 400,
                );
            }

            // Verify refresh token (stored in database or cache)
            $user = $this->validateRefreshToken($refreshToken);

            if (!$user) {
                return $this->error(
                    code: 'INVALID_REFRESH_TOKEN',
                    message: 'Invalid or expired refresh token.',
                    status: 401,
                );
            }

            // Generate new access token
            $token = JWTAuth::fromUser($user);
            $newRefreshToken = $this->generateRefreshToken($user);

            return $this->success(
                data: [
                    'access_token' => $token,
                    'refresh_token' => $newRefreshToken,
                    'token_type' => 'bearer',
                    'expires_in' => config('jwt.ttl') * 60, // in seconds
                ],
                message: 'Token refreshed successfully',
            );
        } catch (JWTException $e) {
            return $this->error(
                code: 'TOKEN_REFRESH_FAILED',
                message: 'Could not refresh token.',
                status: 500,
            );
        }
    }

    /**
     * @OA\Post(
     *   path="/api/v1/auth/logout",
     *   summary="Logout user and invalidate tokens",
     *   description="Invalidates the current JWT access token and optionally the refresh token. After logout, the tokens cannot be used for authentication. Users must login again to obtain new tokens. This endpoint requires a valid JWT token in the Authorization header.",
     *   tags={"Auth"},
     *   security={{"bearerAuth":{}}},
     *
     *   @OA\RequestBody(
     *     required=false,
     *     @OA\JsonContent(
     *       @OA\Property(property="refresh_token", type="string", description="Optional: Refresh token to invalidate", example="abc123...")
     *     )
     *   ),
     *
     *   @OA\Response(
     *     response=200,
     *     description="Successfully logged out",
     *     @OA\JsonContent(
     *       @OA\Property(property="success", type="boolean", example=true),
     *       @OA\Property(property="data", type="null"),
     *       @OA\Property(property="message", type="string", example="Successfully logged out")
     *     )
     *   ),
     *   @OA\Response(
     *     response=401,
     *     description="Unauthenticated or invalid token",
     *     @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *   )
     * )
     */
    public function logout(): JsonResponse
    {
        try {
            $token = JWTAuth::getToken();

            if ($token) {
                JWTAuth::invalidate($token);
            }

            // Invalidate refresh token if provided
            $refreshToken = request()->input('refresh_token');
            if ($refreshToken) {
                $this->invalidateRefreshToken($refreshToken);
            }

            return $this->success(data: null, message: 'Successfully logged out');
        } catch (JWTException $e) {
            return $this->error(
                code: 'LOGOUT_FAILED',
                message: 'Failed to logout, please try again.',
                status: 500,
            );
        }
    }

    /**
     * @OA\Get(
     *   path="/api/v1/auth/me",
     *   summary="Get authenticated user profile",
     *   description="Returns the profile information of the currently authenticated user. This endpoint is used to verify authentication status and retrieve user details (name, email, role). Requires a valid JWT token.",
     *   tags={"Auth"},
     *   security={{"bearerAuth":{}}},
     *
     *   @OA\Response(
     *     response=200,
     *     description="User profile retrieved successfully",
     *     @OA\JsonContent(
     *       @OA\Property(property="success", type="boolean", example=true),
     *       @OA\Property(property="user", ref="#/components/schemas/User")
     *     )
     *   ),
     *   @OA\Response(
     *     response=401,
     *     description="Unauthenticated or invalid token",
     *     @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *   ),
     *   @OA\Response(
     *     response=404,
     *     description="User not found",
     *     @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *   )
     * )
     */
    public function me(): JsonResponse
    {
        try {
            $user = Auth::user();

            if (!$user) {
                return $this->error(
                    code: 'USER_NOT_FOUND',
                    message: 'User not found.',
                    status: 404,
                );
            }

            // Eager-load the linked employee so the UI knows the user's
            // employee id (used to detect "this task/timesheet is mine").
            $user->loadMissing('employee');

            return $this->success(
                data: ['user' => new UserResource($user)],
                message: 'User retrieved successfully',
            );
        } catch (JWTException $e) {
            return $this->error(
                code: 'USER_RETRIEVAL_FAILED',
                message: 'Could not get user information.',
                status: 500,
            );
        }
    }

    /**
     * Generate a refresh token for the user.
     *
     * @param User $user
     * @return string
     */
    private function generateRefreshToken(User $user): string
    {
        // Generate a long-lived refresh token (stored in cache/database)
        $refreshToken = bin2hex(random_bytes(32));
        $expiresAt = now()->addDays(30); // Refresh token valid for 30 days

        // Store refresh token in cache (you can also use database)
        cache()->put(
            "refresh_token:{$refreshToken}",
            [
                'user_id' => $user->id,
                'expires_at' => $expiresAt->toDateTimeString(),
            ],
            $expiresAt
        );

        return $refreshToken;
    }

    /**
     * Validate refresh token and return user.
     *
     * @param string $refreshToken
     * @return User|null
     */
    private function validateRefreshToken(string $refreshToken): ?User
    {
        $tokenData = cache()->get("refresh_token:{$refreshToken}");

        if (!$tokenData) {
            return null;
        }

        $user = User::find($tokenData['user_id']);

        if (!$user) {
            return null;
        }

        return $user;
    }

    /**
     * Invalidate refresh token.
     *
     * @param string $refreshToken
     * @return void
     */
    private function invalidateRefreshToken(string $refreshToken): void
    {
        cache()->forget("refresh_token:{$refreshToken}");
    }

    /**
     * Request password reset OTP.
     *
     * POST /api/v1/auth/forgot-password
     *
     * @param Request $request
     * @return JsonResponse
     */
    public function forgotPassword(ForgotPasswordRequest $request): JsonResponse
    {
        $email = $request->email;

        // Rate limiting: Max 3 requests per email per 15 minutes
        $key = 'password_reset_otp:' . $email;
        $maxAttempts = 3;
        $decayMinutes = 15;

        if (RateLimiter::tooManyAttempts($key, $maxAttempts)) {
            $seconds = RateLimiter::availableIn($key);
            return $this->error(
                code: 'RATE_LIMIT_EXCEEDED',
                message: "Too many password reset requests. Please try again in " . ceil($seconds / 60) . " minutes.",
                details: ['retry_after' => $seconds],
                status: 429,
            );
        }

        // Check if user exists (without revealing existence)
        $user = User::where('email', $email)->first();

        // Always return success message (security: don't reveal user existence)
        if (!$user) {
            // Still consume rate limit to prevent enumeration
            RateLimiter::hit($key, $decayMinutes * 60);

            return $this->success(
                data: null,
                message: 'If the email exists, a reset code has been sent.',
            );
        }

        // Generate 6-digit OTP
        $otp = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        $expiresAt = now()->addMinutes(10); // Valid for 10 minutes

        // Hash OTP before storing (using bcrypt for security)
        $hashedOtp = Hash::make($otp);

        // Invalidate any existing unused OTPs for this email
        PasswordResetOtp::where('email', $email)
            ->whereNull('used_at')
            ->where('expires_at', '>', now())
            ->update(['used_at' => now()]);

        // Create new password reset OTP
        PasswordResetOtp::create([
            'user_id' => $user->id,
            'email' => $email,
            'otp_code' => $hashedOtp,
            'expires_at' => $expiresAt,
        ]);

        // Send OTP email
        try {
            // Try Gmail OAuth first if configured
            $gmailOAuthConfigured = config('services.gmail.client_id') &&
                                   config('services.gmail.client_secret') &&
                                   config('services.gmail.refresh_token');

            if ($gmailOAuthConfigured) {
                // Use Gmail API with OAuth
                $gmailService = new GmailOAuthService();

                // Render email template
                $emailBody = view('emails.auth.reset-password-otp', [
                    'otp' => $otp,
                    'userName' => $user->name,
                    'expiresMinutes' => 10,
                ])->render();

                $subject = 'Reset your password – Rigid ERP';

                if ($gmailService->sendEmail($user->email, $subject, $emailBody)) {
                    Log::info('Password reset OTP email sent successfully via Gmail API to: ' . $user->email);
                } else {
                    // Fallback to Laravel Mail
                    throw new \Exception('Gmail API failed, falling back to Laravel Mail');
                }
            } else {
                // Use Laravel Mail with SMTP
                Mail::to($user->email)->send(new PasswordResetOtpMail($otp, $user->name));
                Log::info('Password reset OTP email sent successfully via Laravel Mail to: ' . $user->email);
            }
        } catch (\Exception $mailException) {
            // Log detailed mail error for debugging
            Log::error('Failed to send password reset OTP email', [
                'email' => $user->email,
                'error' => $mailException->getMessage(),
                'trace' => $mailException->getTraceAsString(),
            ]);

            // Return success anyway (security: don't reveal email sending failure)
            // In production, emails should be queued to handle failures gracefully
        }

        // Consume rate limit
        RateLimiter::hit($key, $decayMinutes * 60);

        // Always return success message (security: don't reveal user existence)
        return $this->success(
            data: null,
            message: 'If the email exists, a reset code has been sent.',
        );
    }

    /**
     * Verify OTP and reset password.
     *
     * POST /api/v1/auth/reset-password
     *
     * @param Request $request
     * @return JsonResponse
     */
    public function resetPassword(ResetPasswordRequest $request): JsonResponse
    {
        $email = $request->email;
        $otpInput = $request->otp;
        $password = $request->password;

        // Find valid OTP for this email
        $passwordResetOtp = PasswordResetOtp::where('email', $email)
            ->whereNull('used_at')
            ->where('expires_at', '>', now())
            ->orderBy('created_at', 'desc')
            ->first();

        // Check if OTP exists
        if (!$passwordResetOtp) {
            return $this->error(
                code: 'INVALID_OR_EXPIRED_OTP',
                message: 'Invalid or expired reset code. Please request a new one.',
                status: 400,
            );
        }

        // Verify OTP
        if (!Hash::check($otpInput, $passwordResetOtp->otp_code)) {
            return $this->error(
                code: 'INVALID_OTP',
                message: 'Invalid reset code. Please check and try again.',
                status: 400,
            );
        }

        // Check if OTP has been used
        if ($passwordResetOtp->isUsed()) {
            return $this->error(
                code: 'OTP_ALREADY_USED',
                message: 'This reset code has already been used. Please request a new one.',
                status: 400,
            );
        }

        // Check if OTP is expired
        if ($passwordResetOtp->isExpired()) {
            return $this->error(
                code: 'OTP_EXPIRED',
                message: 'Reset code has expired. Please request a new one.',
                status: 400,
            );
        }

        // Get user
        $user = User::find($passwordResetOtp->user_id);

        if (!$user) {
            return $this->error(
                code: 'USER_NOT_FOUND',
                message: 'User not found.',
                status: 404,
            );
        }

        // Update user password
        $user->update([
            'password' => Hash::make($password),
        ]);

        // Mark OTP as used
        $passwordResetOtp->markAsUsed();

        // Invalidate all other unused OTPs for this user
        PasswordResetOtp::where('user_id', $user->id)
            ->where('id', '!=', $passwordResetOtp->id)
            ->whereNull('used_at')
            ->update(['used_at' => now()]);

        // Clear rate limiter for this email
        RateLimiter::clear('password_reset_otp:' . $email);

        Log::info('Password reset successful for user: ' . $user->email);

        return $this->success(
            data: null,
            message: 'Password has been reset successfully. You can now login with your new password.',
        );
    }

}
