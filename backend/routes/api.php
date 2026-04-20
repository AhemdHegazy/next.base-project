<?php

use App\Http\Controllers\Api\V1\Admin\AnalyticsController;
use App\Http\Controllers\Api\V1\Admin\FeatureFlagController as AdminFeatureFlagController;
use App\Http\Controllers\Api\V1\Admin\UserController as AdminUserController;
use App\Http\Controllers\Api\V1\Admin\WorkRuleController as AdminWorkRuleController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\EmployeeController;
use App\Http\Controllers\Api\V1\ClientController;
use App\Http\Controllers\Api\V1\CountryController;
use App\Http\Controllers\Api\V1\DepartmentController;
use App\Http\Controllers\Api\V1\EmployeeTypeController;
use App\Http\Controllers\Api\V1\FeatureFlagController;
use App\Http\Controllers\Api\V1\HealthController;
use App\Http\Controllers\Api\V1\NonBillableCategoryController;
use App\Http\Controllers\Api\V1\OtpVerificationController;
use App\Http\Controllers\Api\V1\PositionController;
use App\Http\Controllers\Api\V1\ProjectController;
use App\Http\Controllers\Api\V1\ProjectKindController;
use App\Http\Controllers\Api\V1\ServiceController;
use App\Http\Controllers\Api\V1\TimesheetController;
use App\Http\Controllers\Api\V1\TimesheetEntryController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    // ---------- Public ----------
    Route::get('/health', [HealthController::class, 'index']);
    Route::get('/ready', [HealthController::class, 'ready']);

    // ---------- Auth ----------
    Route::prefix('auth')->group(function () {
        Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:15,1');
        Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:15,1');
        Route::post('/refresh', [AuthController::class, 'refresh'])->middleware('throttle:10,1');
        Route::post('/logout', [AuthController::class, 'logout'])->middleware(['auth:api', 'throttle:10,1']);
        Route::get('/me', [AuthController::class, 'me'])->middleware(['auth:api', 'throttle:60,1']);

        Route::post('/verify-otp', [OtpVerificationController::class, 'verifyOtp'])->middleware('throttle:10,1');

        Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:15,1');
        Route::post('/reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:15,1');
    });

    // ---------- Authenticated ----------
    Route::middleware('auth:api')->group(function () {
        // Feature flag bootstrap — every authenticated user can read
        // the on/off map so the React app knows what to render.
        Route::get('/feature-flags', [FeatureFlagController::class, 'index']);

        // ---------- Phase 1 — Employees + HR reference tables ----------
        // Whole module gated by `feature:employees`. Departments /
        // Positions / EmployeeTypes are reference catalogs the employee
        // form populates dropdowns from — every authenticated role can
        // read; only admins can mutate (enforced by policies).
        Route::middleware('feature:employees')->group(function () {
            // `/employees/me` MUST come before the resource so the literal
            // path doesn't get matched against the `{employee}` UUID slot.
            Route::get('employees/me', [EmployeeController::class, 'me']);

            Route::apiResource('employees', EmployeeController::class);
            Route::post('employees/{employee}/toggle-status', [EmployeeController::class, 'toggleStatus']);
            Route::post('employees/{employee}/create-account', [EmployeeController::class, 'createAccount']);
            // Profile picture upload/delete — mirrors projects/{id}/image.
            Route::post('employees/{employee}/avatar', [EmployeeController::class, 'uploadAvatar']);
            Route::delete('employees/{employee}/avatar', [EmployeeController::class, 'deleteAvatar']);
            // Employee detail page sub-tabs — Projects + Timesheets.
            Route::get('employees/{employee}/projects', [EmployeeController::class, 'projects']);
            Route::get('employees/{employee}/timesheets', [EmployeeController::class, 'timesheets']);

            // Reorder routes MUST come BEFORE the apiResource otherwise
            // `/reorder` gets matched against the `{resource}` UUID
            // slot and Laravel returns a 404.
            Route::post('departments/reorder', [DepartmentController::class, 'reorder']);
            Route::apiResource('departments', DepartmentController::class);

            Route::post('positions/reorder', [PositionController::class, 'reorder']);
            Route::apiResource('positions', PositionController::class);

            Route::post('employee-types/reorder', [EmployeeTypeController::class, 'reorder']);
            Route::apiResource('employee-types', EmployeeTypeController::class)
                ->parameters(['employee-types' => 'employee_type']);
        });

        // ---------- Phase 1 — Projects + reference tables ----------
        // Projects CRUD plus the three reference tables promoted from
        // free-text columns: `clients`, `services`, `project_kinds`.
        // All gated by `feature:projects` so admins can hide the whole
        // module from Settings → Modules. Read endpoints are open to
        // every authenticated role (the timesheet grid needs them);
        // write endpoints are admin-only via the respective policies.
        Route::middleware('feature:projects')->group(function () {
            Route::apiResource('projects', ProjectController::class);
            Route::post('projects/{project}/toggle-status', [ProjectController::class, 'toggleStatus']);
            Route::post('projects/{project}/image', [ProjectController::class, 'uploadImage']);
            Route::delete('projects/{project}/image', [ProjectController::class, 'deleteImage']);

            Route::apiResource('clients', ClientController::class);
            Route::post('clients/{client}/toggle-status', [ClientController::class, 'toggleStatus']);

            Route::post('services/reorder', [ServiceController::class, 'reorder']);
            Route::apiResource('services', ServiceController::class);

            Route::post('project-kinds/reorder', [ProjectKindController::class, 'reorder']);
            Route::apiResource('project-kinds', ProjectKindController::class)
                ->parameters(['project-kinds' => 'project_kind']);

            Route::post('countries/reorder', [CountryController::class, 'reorder']);
            Route::apiResource('countries', CountryController::class);
        });

        // ---------- Phase 2 — Time Tracking ----------
        Route::middleware('feature:time_tracking')->group(function () {
            // Non-billable categories — admin CRUD, everyone reads.
            Route::post('non-billable-categories/reorder', [NonBillableCategoryController::class, 'reorder']);
            Route::apiResource('non-billable-categories', NonBillableCategoryController::class);

            // Static / convenience endpoints — must come BEFORE the
            // resource so they don't collide with `{timesheet}`.
            Route::get('timesheets/my-projects', [TimesheetController::class, 'myProjects']);
            Route::get('timesheets/summary/{year}/{month}', [TimesheetController::class, 'summary'])
                ->whereNumber(['year', 'month']);

            Route::get('timesheets', [TimesheetController::class, 'index']);
            Route::post('timesheets', [TimesheetController::class, 'store']);
            Route::get('timesheets/{timesheet}', [TimesheetController::class, 'show']);
            Route::delete('timesheets/{timesheet}', [TimesheetController::class, 'destroy']);

            Route::post('timesheets/{timesheet}/entries/bulk', [TimesheetEntryController::class, 'bulkSave']);

            Route::post('timesheets/{timesheet}/submit', [TimesheetController::class, 'submit']);
            Route::post('timesheets/{timesheet}/approve', [TimesheetController::class, 'approve']);
            Route::post('timesheets/{timesheet}/reject', [TimesheetController::class, 'reject']);
        });

        // ---------- Phase 2 Task 02-06 — Monthly Summary report ----------
        // Gated by BOTH `time_tracking` (the data source) AND `reports`
        // (the surface). Disabling `reports` from Settings → Modules
        // hides this report without breaking the rest of Time Tracking.
        Route::middleware(['feature:time_tracking', 'feature:reports'])->group(function () {
            Route::get('timesheets/export/excel/{year}/{month}', [TimesheetController::class, 'exportExcel'])
                ->whereNumber(['year', 'month']);
            Route::get('timesheets/export/pdf/{year}/{month}', [TimesheetController::class, 'exportPdf'])
                ->whereNumber(['year', 'month']);
        });

        // ---------- Admin ----------
        Route::prefix('admin')->middleware('role:admin')->group(function () {
            // Users CRUD
            Route::get('users', [AdminUserController::class, 'index']);
            Route::post('users', [AdminUserController::class, 'store']);
            Route::get('users/{user}', [AdminUserController::class, 'show']);
            Route::put('users/{user}', [AdminUserController::class, 'update']);
            Route::delete('users/{user}', [AdminUserController::class, 'destroy']);
            Route::post('users/{user}/suspend', [AdminUserController::class, 'suspend']);
            Route::post('users/{user}/unsuspend', [AdminUserController::class, 'unsuspend']);
            Route::post('users/{user}/reset-password', [AdminUserController::class, 'resetPassword']);
            Route::post('users/{user}/impersonate', [AdminUserController::class, 'impersonate']);

            // Analytics (dashboard overview)
            Route::get('analytics/overview', [AnalyticsController::class, 'overview']);

            // Module feature flags — admin-only management.
            Route::get('feature-flags', [AdminFeatureFlagController::class, 'index']);
            Route::put('feature-flags/{key}', [AdminFeatureFlagController::class, 'update']);

            // Company-wide work rules (singleton row). Drives the
            // employee form's hourly-rate helper and Phase 5 payroll.
            Route::get('work-rules', [AdminWorkRuleController::class, 'show']);
            Route::put('work-rules', [AdminWorkRuleController::class, 'update']);
        });
    });
});
