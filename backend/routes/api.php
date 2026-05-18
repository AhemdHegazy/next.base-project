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
Route::get('/public/stats', [LandingController::class, 'index']);

// ─── Auth ────────────────────────────────────────────────────────────────────
Route::prefix('auth')->group(function () {
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:10,1');
    Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:5,1');
    Route::post('/reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:5,1');

    Route::middleware(['auth:sanctum', 'active'])->group(function () {
        Route::get('/me', [AuthController::class, 'me']);
        Route::post('/logout', [AuthController::class, 'logout']);
    });
});

// ─── Admin ───────────────────────────────────────────────────────────────────
Route::prefix('admin')->middleware(['auth:sanctum', 'active', 'role:admin'])->group(function () {
    Route::apiResource('areas', AreaController::class);
    Route::apiResource('departments', DepartmentController::class);
    Route::apiResource('schools', SchoolController::class);
    Route::apiResource('users', UserController::class);
    Route::post('users/{user}/activate', [UserController::class, 'activate']);
    Route::post('users/{user}/deactivate', [UserController::class, 'deactivate']);
    Route::get('assignments', [AssignmentController::class, 'index']);
    Route::post('assignments', [AssignmentController::class, 'assign']);
    Route::delete('assignments/{student}', [AssignmentController::class, 'unassign']);
    Route::apiResource('activities', ActivityController::class)->only(['index', 'show', 'update']);
    Route::get('reports/overview', [AdminReportController::class, 'overview']);
    Route::get('reports/by-area', [AdminReportController::class, 'byArea']);
    Route::get('reports/by-teacher', [AdminReportController::class, 'byTeacher']);
    Route::get('reports/export', [AdminReportController::class, 'export']);
});

// ─── Manager ─────────────────────────────────────────────────────────────────
Route::prefix('manager')->middleware(['auth:sanctum', 'active', 'role:manager'])->group(function () {
    Route::apiResource('departments', ManagerDepartmentController::class);
    Route::apiResource('schools', ManagerSchoolController::class);
    Route::get('teachers', [ManagerUserController::class, 'teachers']);
    Route::get('students', [ManagerUserController::class, 'students']);
    Route::get('reports/overview', [ManagerReportController::class, 'overview']);
    Route::get('reports/export', [ManagerReportController::class, 'export']);
});

// ─── Teacher ─────────────────────────────────────────────────────────────────
Route::prefix('teacher')->middleware(['auth:sanctum', 'active', 'role:teacher'])->group(function () {
    Route::get('students', [TeacherStudentController::class, 'index']);
    Route::get('students/{student}', [TeacherStudentController::class, 'show']);
    Route::get('students/{student}/grades', [GradeController::class, 'studentGrades']);
    Route::get('activities', [GradeController::class, 'activities']);
    Route::post('grades', [GradeController::class, 'store']);
    Route::put('grades/{grade}', [GradeController::class, 'update']);
    Route::get('reports', [GradeController::class, 'teacherReport']);
});

// ─── Student ─────────────────────────────────────────────────────────────────
Route::prefix('student')->middleware(['auth:sanctum', 'active', 'role:student'])->group(function () {
    Route::get('journey', [JourneyController::class, 'index']);
    Route::get('grades', [StudentGradeController::class, 'index']);
    Route::get('teacher', [JourneyController::class, 'teacher']);
    Route::get('progress', [JourneyController::class, 'progress']);
});
