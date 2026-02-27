<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\V1\HealthController;
use App\Http\Controllers\Api\V1\AuthController;

Route::prefix('v1')->group(function () {
    // Public routes - Health checks
    Route::get('/health', [HealthController::class, 'index']);
    Route::get('/ready', [HealthController::class, 'ready']); // DB + migrations check

    // Auth routes with rate limiting
    Route::prefix('auth')->group(function () {
        Route::post('/register', [AuthController::class, 'register'])
            ->middleware('throttle:15,1');

        Route::post('/login', [AuthController::class, 'login'])
            ->middleware('throttle:15,1');

        Route::post('/refresh', [AuthController::class, 'refresh'])
            ->middleware('throttle:10,1');

        Route::post('/logout', [AuthController::class, 'logout'])
            ->middleware(['auth:api', 'throttle:10,1']);

        Route::get('/me', [AuthController::class, 'me'])
            ->middleware(['auth:api', 'throttle:60,1']);

        // OTP Verification route
        Route::post('/verify-otp', [\App\Http\Controllers\Api\V1\OtpVerificationController::class, 'verifyOtp'])
            ->middleware('throttle:10,1');

        // Password reset endpoints (public, rate limited)
        Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])
            ->middleware('throttle:15,1');

        Route::post('/reset-password', [AuthController::class, 'resetPassword'])
            ->middleware('throttle:15,1');
    });

    // Admin routes (require admin role)
    Route::prefix('admin')->middleware(['auth:api', 'role:admin'])->group(function () {
        // Users CRUD
        Route::get('users', [\App\Http\Controllers\Api\V1\Admin\UserController::class, 'index']);
        Route::post('users', [\App\Http\Controllers\Api\V1\Admin\UserController::class, 'store']);
        Route::get('users/{user}', [\App\Http\Controllers\Api\V1\Admin\UserController::class, 'show']);
        Route::put('users/{user}', [\App\Http\Controllers\Api\V1\Admin\UserController::class, 'update']);
        Route::delete('users/{user}', [\App\Http\Controllers\Api\V1\Admin\UserController::class, 'destroy']);
        Route::post('users/{user}/suspend', [\App\Http\Controllers\Api\V1\Admin\UserController::class, 'suspend']);
        Route::post('users/{user}/unsuspend', [\App\Http\Controllers\Api\V1\Admin\UserController::class, 'unsuspend']);
        Route::post('users/{user}/reset-password', [\App\Http\Controllers\Api\V1\Admin\UserController::class, 'resetPassword']);

        // Analytics (dashboard overview only)
        Route::get('analytics/overview', [\App\Http\Controllers\Api\V1\Admin\AnalyticsController::class, 'overview']);
    });
});
