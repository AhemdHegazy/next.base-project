<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\Admin\AreaController;
use App\Http\Controllers\Api\Admin\DepartmentController;
use App\Http\Controllers\Api\Admin\SchoolController;
use App\Http\Controllers\Api\Admin\UserController;
use App\Http\Controllers\Api\Admin\AssignmentController;
use App\Http\Controllers\Api\Admin\ActivityController;
use App\Http\Controllers\Api\Admin\ReportController as AdminReportController;
use App\Http\Controllers\Api\Manager\ManagerDepartmentController;
use App\Http\Controllers\Api\Manager\ManagerSchoolController;
use App\Http\Controllers\Api\Manager\ManagerUserController;
use App\Http\Controllers\Api\Manager\ReportController as ManagerReportController;
use App\Http\Controllers\Api\Teacher\StudentController as TeacherStudentController;
use App\Http\Controllers\Api\Teacher\GradeController;
use App\Http\Controllers\Api\Student\JourneyController;
use App\Http\Controllers\Api\Student\StudentGradeController;
use App\Http\Controllers\Api\Public\LandingController;

// ─── Public ──────────────────────────────────────────────────────────────────
Route::get('/landing', [LandingController::class, 'index']);

// ─── Auth ────────────────────────────────────────────────────────────────────
Route::prefix('auth')->group(function () {
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:10,1');
    Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:5,1');
    Route::post('/reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:5,1');

    Route::middleware('auth:sanctum')->group(function () {
        Route::get('/me', [AuthController::class, 'me']);
        Route::post('/logout', [AuthController::class, 'logout']);
    });
});

// ─── Admin ───────────────────────────────────────────────────────────────────
Route::prefix('admin')->middleware(['auth:sanctum', 'role:admin'])->group(function () {
    Route::apiResource('areas', AreaController::class);
    Route::apiResource('departments', DepartmentController::class);
    Route::apiResource('schools', SchoolController::class);
    Route::apiResource('users', UserController::class);
    Route::post('users/{user}/activate', [UserController::class, 'activate']);
    Route::post('users/{user}/deactivate', [UserController::class, 'deactivate']);
    Route::post('assignments', [AssignmentController::class, 'store']);
    Route::delete('assignments/{student}', [AssignmentController::class, 'destroy']);
    Route::apiResource('activities', ActivityController::class)->only(['index', 'show', 'update']);
    Route::get('reports', [AdminReportController::class, 'index']);
});

// ─── Manager ─────────────────────────────────────────────────────────────────
Route::prefix('manager')->middleware(['auth:sanctum', 'role:manager'])->group(function () {
    Route::apiResource('departments', ManagerDepartmentController::class);
    Route::apiResource('schools', ManagerSchoolController::class);
    Route::get('teachers', [ManagerUserController::class, 'teachers']);
    Route::get('students', [ManagerUserController::class, 'students']);
    Route::get('reports', [ManagerReportController::class, 'index']);
});

// ─── Teacher ─────────────────────────────────────────────────────────────────
Route::prefix('teacher')->middleware(['auth:sanctum', 'role:teacher'])->group(function () {
    Route::get('students', [TeacherStudentController::class, 'index']);
    Route::get('students/{student}', [TeacherStudentController::class, 'show']);
    Route::get('activities', [GradeController::class, 'activities']);
    Route::get('grades', [GradeController::class, 'index']);
    Route::post('grades', [GradeController::class, 'store']);
    Route::put('grades/{grade}', [GradeController::class, 'update']);
});

// ─── Student ─────────────────────────────────────────────────────────────────
Route::prefix('student')->middleware(['auth:sanctum', 'role:student'])->group(function () {
    Route::get('journey', [JourneyController::class, 'index']);
    Route::get('grades', [StudentGradeController::class, 'index']);
    Route::get('teacher', [JourneyController::class, 'teacher']);
});
