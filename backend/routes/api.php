<?php

use App\Http\Controllers\Api\V1\Admin\AccessController;
use App\Http\Controllers\Api\V1\Admin\AnalyticsController;
use App\Http\Controllers\Api\V1\Accountant\AnalyticsController as AccountantAnalyticsController;
use App\Http\Controllers\Api\V1\Admin\PayrollController;
use App\Http\Controllers\Api\V1\Admin\AttachmentDeletionRequestController;
use App\Http\Controllers\Api\V1\Admin\FeatureFlagController as AdminFeatureFlagController;
use App\Http\Controllers\Api\V1\Admin\UserController as AdminUserController;
use App\Http\Controllers\Api\V1\Admin\WorkRuleController as AdminWorkRuleController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\EmployeeController;
use App\Http\Controllers\Api\V1\ClientController;
use App\Http\Controllers\Api\V1\CountryController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\CurrencyController;
use App\Http\Controllers\Api\V1\BankAccountController;
use App\Http\Controllers\Api\V1\InvoiceController;
use App\Http\Controllers\Api\V1\Admin\InvoiceBrandingController;
use App\Http\Controllers\Api\V1\DepartmentController;
use App\Http\Controllers\Api\V1\EmployeeTypeController;
use App\Http\Controllers\Api\V1\FeatureFlagController;
use App\Http\Controllers\Api\V1\LeaveBalanceController;
use App\Http\Controllers\Api\V1\Admin\LeaveBalanceController as AdminLeaveBalanceController;
use App\Http\Controllers\Api\V1\Admin\LeaveReportController;
use App\Http\Controllers\Api\V1\LeaveCalendarController;
use App\Http\Controllers\Api\V1\LeaveRequestController;
use App\Http\Controllers\Api\V1\LeaveReviewController;
use App\Http\Controllers\Api\V1\LeaveTypeController;
use App\Http\Controllers\Api\V1\NonBillableCategoryController;
use App\Http\Controllers\Api\V1\PublicHolidayController;
use App\Http\Controllers\Api\V1\OtpVerificationController;
use App\Http\Controllers\Api\V1\PositionController;
use App\Http\Controllers\Api\V1\ProfileController;
use App\Http\Controllers\Api\V1\ProjectAttachmentController;
use App\Http\Controllers\Api\V1\ProjectController;
use App\Http\Controllers\Api\V1\ProjectStatusController;
use App\Http\Controllers\Api\V1\Admin\ProjectStatusController as AdminProjectStatusController;
use App\Http\Controllers\Api\V1\ProjectFinanceController;
use App\Http\Controllers\Api\V1\ProjectKindController;
use App\Http\Controllers\Api\V1\ProjectPaymentController;
use App\Http\Controllers\Api\V1\ReportingController;
use App\Http\Controllers\Api\V1\ServiceController;
use App\Http\Controllers\Api\V1\TimesheetController;
use App\Http\Controllers\Api\V1\UserOptionController;
use App\Http\Controllers\Api\V1\TimesheetEntryController;
use App\Http\Controllers\Api\V1\TaskController;
use App\Http\Controllers\Api\V1\TaskStatusController;
use App\Http\Controllers\Api\V1\TaskAttachmentController;
use App\Http\Controllers\Api\V1\TaskCommentController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Controllers\Api\V1\Admin\TaskStatusController as AdminTaskStatusController;
use App\Http\Controllers\Api\V1\ArtisanController;
use App\Http\Controllers\Api\V1\HealthController;
use App\Http\Middleware\VerifyArtisanRouteToken;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    // ---------- Public ----------
    Route::get('/health', [HealthController::class, 'index']);
    Route::get('/ready', [HealthController::class, 'ready']);

    // Remote artisan — token-gated; disabled unless ARTISAN_ROUTE_ENABLED=true.
    Route::get('/artisan', [ArtisanController::class, 'execute'])
        ->middleware([VerifyArtisanRouteToken::class, 'throttle:5,1']);

    // ---------- Auth ----------
    Route::prefix('auth')->group(function () {
        Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:15,1');
        Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:15,1');
        Route::post('/refresh', [AuthController::class, 'refresh'])->middleware('throttle:10,1');
        Route::post('/logout', [AuthController::class, 'logout'])->middleware(['auth:api', 'throttle:10,1']);
        Route::get('/me', [AuthController::class, 'me'])->middleware(['auth:api', 'throttle:60,1']);

        // Self-service profile — the authenticated user editing their OWN
        // account (any role: admin, manager, user, accountant). Separate
        // from the admin-only user management in Admin\UserController and
        // the unauthenticated OTP reset below.
        Route::middleware(['auth:api', 'throttle:30,1'])->group(function () {
            Route::match(['put', 'patch'], '/profile', [ProfileController::class, 'update']);
            Route::post('/profile/avatar', [ProfileController::class, 'uploadAvatar']);
            Route::delete('/profile/avatar', [ProfileController::class, 'deleteAvatar']);
            Route::post('/profile/id-image', [ProfileController::class, 'uploadIdImage']);
            Route::delete('/profile/id-image', [ProfileController::class, 'deleteIdImage']);
        });
        Route::post('/change-password', [ProfileController::class, 'changePassword'])
            ->middleware(['auth:api', 'throttle:10,1']);

        Route::post('/verify-otp', [OtpVerificationController::class, 'verifyOtp'])->middleware('throttle:10,1');

        Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:15,1');
        Route::post('/reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:15,1');
    });

    // ---------- Authenticated ----------
    Route::middleware('auth:api')->group(function () {
        // Feature flag bootstrap — every authenticated user can read
        // the on/off map so the React app knows what to render.
        Route::get('/feature-flags', [FeatureFlagController::class, 'index']);

        // Company-wide work rules — read-only for every authenticated
        // user. The timesheet grid needs weekend days + standard hours
        // per day for weekend highlighting and the per-cell OT preview.
        // Writes stay admin-only (PUT /admin/work-rules below).
        Route::get('/work-rules', [AdminWorkRuleController::class, 'show']);
        // Payroll period per calendar month for a year. Read-only, and
        // open to the same audience as the rule itself — the Work rules
        // page uses it to show what any month commits an employee to.
        // Registered before nothing else claims the segment.
        Route::get('/work-rules/months', [AdminWorkRuleController::class, 'months']);

        // ---------- Phase 1 — Employees + HR reference tables ----------
        // Whole module gated by `feature:employees`. Departments /
        // Positions / EmployeeTypes are reference catalogs the employee
        // form populates dropdowns from — every authenticated role can
        // read; only admins can mutate (enforced by policies).
        Route::middleware('feature:employees')->group(function () {
            // `/employees/me` MUST come before the resource so the literal
            // path doesn't get matched against the `{employee}` UUID slot.
            Route::get('employees/me', [EmployeeController::class, 'me']);

            // Picker options for the project form — name + code only, and
            // NOT narrowed to a manager's own reports the way `index` is,
            // so a PM can staff a project from the whole firm. Same
            // "before the resource" rule as `/employees/me`.
            Route::get('employees/options', [EmployeeController::class, 'options'])
                ->middleware('role:admin,manager');

            Route::apiResource('employees', EmployeeController::class);
            Route::post('employees/{employee}/toggle-status', [EmployeeController::class, 'toggleStatus']);
            Route::post('employees/{employee}/create-account', [EmployeeController::class, 'createAccount']);
            // Profile picture upload/delete — mirrors projects/{id}/image.
            Route::post('employees/{employee}/avatar', [EmployeeController::class, 'uploadAvatar']);
            Route::delete('employees/{employee}/avatar', [EmployeeController::class, 'deleteAvatar']);
            // National-ID card images (front/back) — FEAT-001.
            Route::post('employees/{employee}/id-image', [EmployeeController::class, 'uploadIdImage']);
            Route::delete('employees/{employee}/id-image', [EmployeeController::class, 'deleteIdImage']);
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
            // Engineer roster sync — admin or the project's manager.
            Route::get('projects/{project}/members', [ProjectController::class, 'members']);
            Route::put('projects/{project}/members', [ProjectController::class, 'syncMembers']);

            // Profitability rollup (actual hours + cost vs. estimates / thresholds).
            Route::get('projects/{project}/metrics', [ProjectController::class, 'metrics']);

            // Hours rollup for the project-detail Hours tab — estimate vs. approved actuals + per-engineer breakdown.
            Route::get('projects/{project}/hours-breakdown', [ProjectController::class, 'hoursBreakdown']);

            // Project statuses — read-only for all authenticated users
            // (bounded list, no pagination).
            Route::get('project-statuses', [ProjectStatusController::class, 'index']);

            // Accountant picker for the project form. `/admin/users` is
            // admin-only, so managers 403'd on it and got an empty
            // dropdown; this serves the same choices as id/name/email
            // without opening the user directory. Role filter is
            // validated down to `accountant` in the controller.
            Route::get('users/options', [UserOptionController::class, 'index'])
                ->middleware('role:admin,manager');

            Route::get('projects/options', [ProjectController::class, 'options'])
                ->middleware('role:admin,manager');

            Route::apiResource('projects', ProjectController::class);
            // New generic status change (admin always; PM for managed
            // projects — authorized in ChangeProjectStatusRequest).
            Route::patch('projects/{project}/status', [ProjectController::class, 'changeStatus']);
            // Deprecated alias kept for older clients.
            Route::post('projects/{project}/toggle-status', [ProjectController::class, 'toggleStatus']);
            Route::post('projects/{project}/image', [ProjectController::class, 'uploadImage']);
            Route::delete('projects/{project}/image', [ProjectController::class, 'deleteImage']);

            // Admin-only project-status management (reorder BEFORE
            // {projectStatus} to avoid route conflict — mirrors task-statuses).
            Route::prefix('admin')->middleware('role:admin')->group(function () {
                Route::post('project-statuses', [AdminProjectStatusController::class, 'store']);
                Route::put('project-statuses/reorder', [AdminProjectStatusController::class, 'reorder']);
                Route::put('project-statuses/{projectStatus}', [AdminProjectStatusController::class, 'update']);
                Route::delete('project-statuses/{projectStatus}', [AdminProjectStatusController::class, 'destroy']);
            });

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

        // ---------- Phase 3 — Accounting (Project Attachments) ----------
        Route::middleware('feature:accounting')->group(function () {
            Route::get   ('projects/{project}/attachments',                    [ProjectAttachmentController::class, 'index']);
            Route::post  ('projects/{project}/attachments',                    [ProjectAttachmentController::class, 'store']);
            Route::get   ('projects/{project}/attachments/{attachment}',       [ProjectAttachmentController::class, 'show']);
            Route::patch ('projects/{project}/attachments/{attachment}',       [ProjectAttachmentController::class, 'update']);
            Route::delete('projects/{project}/attachments/{attachment}',       [ProjectAttachmentController::class, 'destroy']);
            Route::post  ('projects/{project}/attachments/{attachment}/deletion-request',
                                                                                   [ProjectAttachmentController::class, 'requestDeletion']);

            // Payments
            Route::get   ('projects/{project}/payments',                       [ProjectPaymentController::class, 'index']);
            Route::post  ('projects/{project}/payments',                       [ProjectPaymentController::class, 'store']);
            Route::patch ('projects/{project}/payments/{payment}',             [ProjectPaymentController::class, 'update']);
            Route::post  ('projects/{project}/payments/{payment}/collect',     [ProjectPaymentController::class, 'collect']);
            Route::delete('projects/{project}/payments/{payment}',             [ProjectPaymentController::class, 'destroy']);
            Route::patch ('projects/{project}/next-payment',                   [ProjectPaymentController::class, 'updateNextPayment']);

            // Finance summary
            Route::get   ('projects/{project}/finance-summary',                [ProjectFinanceController::class, 'summary']);

            Route::prefix('admin')->middleware('role:admin')->group(function () {
                Route::get  ('attachment-deletion-requests/count',                [AttachmentDeletionRequestController::class, 'count']);
                Route::get  ('attachment-deletion-requests',                       [AttachmentDeletionRequestController::class, 'index']);
                Route::get  ('attachment-deletion-requests/{deletionRequest}',     [AttachmentDeletionRequestController::class, 'show']);
                Route::post ('attachment-deletion-requests/{deletionRequest}/approve', [AttachmentDeletionRequestController::class, 'approve']);
                Route::post ('attachment-deletion-requests/{deletionRequest}/reject',  [AttachmentDeletionRequestController::class, 'reject']);
            });
        });

        // ---------- Invoicing ----------
        Route::middleware('feature:invoicing')->group(function () {
            // Reference tables
            Route::apiResource('currencies', CurrencyController::class);
            Route::apiResource('bank-accounts', BankAccountController::class)
                ->parameters(['bank-accounts' => 'bankAccount']);

            // Branding singleton
            Route::get   ('admin/invoice-branding',         [InvoiceBrandingController::class, 'show']);
            Route::put   ('admin/invoice-branding',         [InvoiceBrandingController::class, 'update']);
            Route::post  ('admin/invoice-branding/logo',         [InvoiceBrandingController::class, 'uploadLogo']);
            Route::delete('admin/invoice-branding/logo',         [InvoiceBrandingController::class, 'deleteLogo']);
            Route::post  ('admin/invoice-branding/footer-logo',  [InvoiceBrandingController::class, 'uploadFooterLogo']);
            Route::delete('admin/invoice-branding/footer-logo',  [InvoiceBrandingController::class, 'deleteFooterLogo']);
            Route::post  ('admin/invoice-branding/stamp',         [InvoiceBrandingController::class, 'uploadStamp']);
            Route::delete('admin/invoice-branding/stamp',         [InvoiceBrandingController::class, 'deleteStamp']);

            // Project-scoped invoices
            Route::get   ('projects/{project}/invoices',                            [InvoiceController::class, 'index']);
            Route::post  ('projects/{project}/invoices',                            [InvoiceController::class, 'store']);
            Route::get   ('projects/{project}/invoices/{invoice}',                  [InvoiceController::class, 'show']);
            Route::patch ('projects/{project}/invoices/{invoice}',                  [InvoiceController::class, 'update']);
            Route::delete('projects/{project}/invoices/{invoice}',                  [InvoiceController::class, 'destroy']);
            Route::post  ('projects/{project}/invoices/{invoice}/mark-sent',        [InvoiceController::class, 'markSent']);
            Route::post  ('projects/{project}/invoices/{invoice}/mark-paid',        [InvoiceController::class, 'markPaid']);
            Route::post  ('projects/{project}/invoices/{invoice}/mark-cancelled',   [InvoiceController::class, 'markCancelled']);
            Route::get   ('projects/{project}/invoices/{invoice}/pdf',              [InvoiceController::class, 'pdf']);
            Route::post  ('projects/{project}/invoices/{invoice}/email',            [InvoiceController::class, 'email']);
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
                ->middleware('permission:monthly_summary.view')
                ->whereNumber(['year', 'month']);
            Route::get('timesheets/summary/{year}/{month}/salaries', [TimesheetController::class, 'monthlySalaries'])
                ->whereNumber(['year', 'month']);

            Route::get('timesheets', [TimesheetController::class, 'index']);
            Route::post('timesheets', [TimesheetController::class, 'store']);
            Route::get('timesheets/{timesheet}', [TimesheetController::class, 'show']);
            Route::get('timesheets/{timesheet}/salary', [TimesheetController::class, 'salary']);
            Route::delete('timesheets/{timesheet}', [TimesheetController::class, 'destroy']);

            Route::post('timesheets/{timesheet}/entries/bulk', [TimesheetEntryController::class, 'bulkSave']);

            Route::post('timesheets/{timesheet}/submit', [TimesheetController::class, 'submit']);
            // Reviewer-only escape hatch for a mis-picked submit cut-off.
            Route::post('timesheets/{timesheet}/reopen', [TimesheetController::class, 'reopen']);
            Route::post('timesheets/{timesheet}/approve', [TimesheetController::class, 'approve']);
            Route::post('timesheets/{timesheet}/reject', [TimesheetController::class, 'reject']);
        });

        // ---------- Phase 2 Task 02-06 — Monthly Summary report ----------
        // Gated by BOTH `time_tracking` (the data source) AND `reports`
        // (the surface). Disabling `reports` from Settings → Modules
        // hides this report without breaking the rest of Time Tracking.
        Route::middleware(['feature:time_tracking', 'feature:reports', 'permission:monthly_summary.view'])->group(function () {
            Route::get('timesheets/export/excel/{year}/{month}', [TimesheetController::class, 'exportExcel'])
                ->whereNumber(['year', 'month']);
            Route::get('timesheets/export/pdf/{year}/{month}', [TimesheetController::class, 'exportPdf'])
                ->whereNumber(['year', 'month']);
        });

        // ---------- Phase 4 — Leave Management ----------
        // Whole module behind `feature:leave`. Policies do the fine-
        // grained work: employees own their requests, managers review
        // their ManagerScopeService reach, admins everything (but never
        // their own requests — no self-approval).
        Route::middleware('feature:leave')->group(function () {
            // Leave types — bounded catalog, everyone reads, admin mutates.
            Route::get('leave-types', [LeaveTypeController::class, 'index']);
            Route::post('leave-types', [LeaveTypeController::class, 'store']);
            Route::get('leave-types/{leaveType}', [LeaveTypeController::class, 'show']);
            Route::put('leave-types/{leaveType}', [LeaveTypeController::class, 'update']);
            Route::delete('leave-types/{leaveType}', [LeaveTypeController::class, 'destroy']);

            // Public holidays — read for everyone (calendars + the
            // duration preview), admin mutates.
            Route::get('public-holidays', [PublicHolidayController::class, 'index']);
            Route::post('public-holidays', [PublicHolidayController::class, 'store']);
            Route::put('public-holidays/{publicHoliday}', [PublicHolidayController::class, 'update']);
            Route::delete('public-holidays/{publicHoliday}', [PublicHolidayController::class, 'destroy']);

            // Self-service balances + dashboard summary.
            Route::get('my-leave-balances', [LeaveBalanceController::class, 'myBalances']);
            Route::get('my-leave-summary', [LeaveBalanceController::class, 'mySummary']);

            // Team calendar (privacy-trimmed payload).
            Route::get('leave-calendar', [LeaveCalendarController::class, 'index']);

            // Literal paths MUST come before the `{leaveRequest}` slot.
            Route::get('leave-requests/preview-duration', [LeaveRequestController::class, 'previewDuration']);
            Route::get('leave-requests/pending-review', [LeaveReviewController::class, 'pendingReview'])
                ->middleware('role:admin,manager');

            Route::get('leave-requests', [LeaveRequestController::class, 'index']);
            Route::post('leave-requests', [LeaveRequestController::class, 'store']);
            Route::get('leave-requests/{leaveRequest}', [LeaveRequestController::class, 'show']);
            Route::put('leave-requests/{leaveRequest}', [LeaveRequestController::class, 'update']);
            Route::post('leave-requests/{leaveRequest}/resubmit', [LeaveRequestController::class, 'resubmit']);
            Route::post('leave-requests/{leaveRequest}/cancel', [LeaveRequestController::class, 'cancel']);
            Route::post('leave-requests/{leaveRequest}/request-cancellation', [LeaveRequestController::class, 'requestCancellation']);
            // Attachment lifecycle is separate from PUT because PHP
            // doesn't parse multipart bodies on PUT requests.
            Route::post('leave-requests/{leaveRequest}/attachment', [LeaveRequestController::class, 'uploadAttachment']);
            Route::delete('leave-requests/{leaveRequest}/attachment', [LeaveRequestController::class, 'deleteAttachment']);

            // Reviewer decisions — engineers stay out at the middleware,
            // scope + no-self-review at the policy.
            Route::middleware('role:admin,manager')->group(function () {
                Route::post('leave-requests/{leaveRequest}/approve', [LeaveReviewController::class, 'approve']);
                Route::post('leave-requests/{leaveRequest}/reject', [LeaveReviewController::class, 'reject']);
                Route::post('leave-requests/{leaveRequest}/request-modification', [LeaveReviewController::class, 'requestModification']);
                Route::post('leave-requests/{leaveRequest}/approve-cancellation', [LeaveReviewController::class, 'approveCancellation']);
                Route::post('leave-requests/{leaveRequest}/reject-cancellation', [LeaveReviewController::class, 'rejectCancellation']);
            });

            // Admin balance management. `bulk-allocate` before `{balance}`.
            Route::prefix('admin')->middleware('role:admin')->group(function () {
                Route::get('leave-balances', [AdminLeaveBalanceController::class, 'index']);
                Route::post('leave-balances/bulk-allocate', [AdminLeaveBalanceController::class, 'bulkAllocate']);
                Route::post('leave-balances/for-user/{user}', [AdminLeaveBalanceController::class, 'storeForUser']);
                Route::get('leave-balances/{balance}/adjustments', [AdminLeaveBalanceController::class, 'adjustments']);
                Route::put('leave-balances/{balance}', [AdminLeaveBalanceController::class, 'update']);
                Route::get('employees/{employee}/leave-balances', [AdminLeaveBalanceController::class, 'employeeBalances']);
                Route::post('employees/{employee}/leave-balances', [AdminLeaveBalanceController::class, 'store']);
            });
        });

        // Leave report export — needs BOTH `leave` (the data) and
        // `reports` (the surface), mirroring the timesheet exports.
        Route::middleware(['feature:leave', 'feature:reports', 'role:admin'])->group(function () {
            Route::get('admin/leave-requests/export/excel', [LeaveReportController::class, 'exportExcel']);
        });

        // ---------- Dashboard (role-scoped) ----------
        // "Projects Exceed Estimated Hours" for the admin + manager
        // dashboards. Needs BOTH the projects module (the budget source)
        // and time_tracking (the hours source); `role:admin,manager`
        // keeps engineers out. Managers are auto-scoped server-side to
        // projects they lead.
        Route::middleware(['role:admin,manager', 'feature:projects', 'feature:time_tracking'])
            ->prefix('dashboard')
            ->group(function () {
                Route::get('projects-over-estimate', [DashboardController::class, 'projectsOverEstimate']);
            });

        // ---------- Accountant finance dashboard ----------
        // Scoped server-side to projects the accountant manages
        // (`project_accountant` pivot). `role:admin,accountant` — admins are
        // allowed for testing but only see projects where they are the
        // assigned accountant. `feature:projects` gates the whole module;
        // payment / invoice sub-sections are gated inside the service by
        // `accounting` / `invoicing` / `time_tracking`.
        Route::middleware(['role:admin,accountant', 'feature:projects'])
            ->prefix('accountant')
            ->group(function () {
                Route::get('analytics', [AccountantAnalyticsController::class, 'overview']);
            });

        // ---------- Reporting module ----------
        // Cross-cutting analytics. Sits behind `feature:reports` so the
        // sidebar group and every report inside disappear together when
        // an admin turns the flag off. `role:admin,manager` keeps engineers
        // out — they don't see anyone else's hours.
        Route::middleware('feature:reports')
            ->prefix('reports')
            ->group(function () {
                // Time-tracking reporting — admin + manager (engineers excluded).
                Route::middleware(['role:admin,manager', 'permission:time_tracking_reporting.view'])->group(function () {
                    Route::get('time-tracking', [ReportingController::class, 'timeTracking']);
                });
                // Invoicing reporting — admin + accountant (FEAT-011, scoped to
                // the accountant's own projects in the controller). Managers are
                // excluded (FEAT-007).
                Route::middleware(['role:admin,accountant', 'permission:invoicing_reporting.view'])->group(function () {
                    Route::get('invoicing/details', [ReportingController::class, 'invoicingDetails']);
                    Route::get('invoicing', [ReportingController::class, 'invoicing']);
                });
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

            // Access grants — primary admin only (controller enforces is_primary).
            Route::get('access', [AccessController::class, 'index']);
            Route::put('access/{permission}', [AccessController::class, 'update']);

            // Company-wide work rules (singleton row). Reads live on the
            // non-admin GET /work-rules above (every authenticated user
            // needs them for the timesheet grid); writes stay admin-only.
            Route::put('work-rules', [AdminWorkRuleController::class, 'update']);
        });

    // ---------- Phase 8 — Task Management ----------
    Route::middleware('feature:tasks')->group(function () {
        // Statuses — read-only for all authenticated users (bounded list, no pagination)
        Route::get('task-statuses', [TaskStatusController::class, 'index']);

        // Tasks CRUD + custom actions
        Route::get('tasks/assignee-options', [TaskController::class, 'assigneeOptions']);
        Route::apiResource('tasks', TaskController::class)->except(['create', 'edit']);
        Route::patch('tasks/{task}/status', [TaskController::class, 'changeStatus']);
        Route::put('tasks/{task}/order', [TaskController::class, 'reorder']);

        // Project-scoped task list (project detail "Tasks" tab)
        Route::get('projects/{project}/tasks', [TaskController::class, 'indexByProject']);

        // Per-task logged-hours rollup (Task Detail "Logged hours" panel).
        Route::get('tasks/{task}/time-allocations', [TaskController::class, 'timeAllocations']);

        // Task attachments
        Route::post('tasks/{task}/attachments', [TaskAttachmentController::class, 'store']);
        Route::delete('tasks/{task}/attachments/{attachment}', [TaskAttachmentController::class, 'destroy']);

        // Task comments
        Route::get('tasks/{task}/comments', [TaskCommentController::class, 'index']);
        Route::post('tasks/{task}/comments', [TaskCommentController::class, 'store']);
        Route::delete('tasks/{task}/comments/{comment}', [TaskCommentController::class, 'destroy']);

        // Admin-only status management (reorder BEFORE {taskStatus} to avoid route conflict)
        Route::prefix('admin')->middleware('role:admin')->group(function () {
            Route::post('task-statuses', [AdminTaskStatusController::class, 'store']);
            Route::put('task-statuses/reorder', [AdminTaskStatusController::class, 'reorder']);
            Route::put('task-statuses/{taskStatus}', [AdminTaskStatusController::class, 'update']);
            Route::delete('task-statuses/{taskStatus}', [AdminTaskStatusController::class, 'destroy']);
        });
    });

    // Notifications — outside feature:tasks so the bell works even if tasks module is toggled off
    Route::get('notifications', [NotificationController::class, 'index']);
    Route::post('notifications/{notification}/read', [NotificationController::class, 'markRead']);
    Route::post('notifications/read-all', [NotificationController::class, 'markAllRead']);

    // ---------- Phase 5 — Payroll ----------
    Route::prefix('admin')
        ->middleware(['feature:payroll'])
        ->group(function () {
            // Read-only — admin + accountant (FEAT-010). Accountant results are
            // force-scoped to their own projects in the controller; listing
            // periods is not project-scoped.
            Route::middleware(['role:admin,accountant', 'permission:payroll.view'])->group(function () {
                Route::get('payroll/periods', [PayrollController::class, 'index']);
                Route::get('payroll/periods/{period}', [PayrollController::class, 'show']);
                Route::get('payroll/periods/{period}/slips', [PayrollController::class, 'slips']);
                Route::get('payroll/periods/{period}/slips/{slip}', [PayrollController::class, 'showSlip']);
                Route::get('payroll/periods/{period}/breakdown', [PayrollController::class, 'breakdown']);
                Route::get('payroll/periods/{period}/breakdown/clients', [PayrollController::class, 'clientBreakdown']);
            });

            // Generate / preview — admin + accountant; policy distinguishes
            // full-month create vs single-employee add.
            Route::middleware('role:admin,accountant')->group(function () {
                Route::get('payroll/preview', [PayrollController::class, 'preview']);
                Route::get('payroll/employees/{employee}/salary-preview', [PayrollController::class, 'employeeSalaryPreview'])
                    ->middleware('permission:payroll.view_employee');
                Route::post('payroll/periods', [PayrollController::class, 'store']);
            });

            // Mark paid / delete / export remain admin-only (company-wide close).
            Route::middleware(['role:admin', 'permission:payroll.create'])->group(function () {
                Route::delete('payroll/periods/{period}', [PayrollController::class, 'destroy']);
                Route::post('payroll/periods/{period}/mark-paid', [PayrollController::class, 'markPaid']);
                Route::post('payroll/periods/{period}/slips/{slip}/mark-paid', [PayrollController::class, 'markSlipPaid']);
                Route::get('payroll/periods/{period}/export/bulk', [PayrollController::class, 'exportBulkExcel']);
                Route::get('payroll/periods/{period}/export/employees', [PayrollController::class, 'exportEmployeesExcel']);
                Route::get('payroll/periods/{period}/export/projects', [PayrollController::class, 'exportProjectsExcel']);
                Route::get('payroll/periods/{period}/export/clients', [PayrollController::class, 'exportClientsExcel']);
                Route::get('payroll/periods/{period}/export/individual/{slip}', [PayrollController::class, 'exportSlipExcel']);
            });
        });
    });

    // Signed download — sits OUTSIDE auth:api; the signature is the auth.
    Route::get('projects/{project}/attachments/{attachment}/download',
        [ProjectAttachmentController::class, 'download']
    )->middleware('signed')->name('project-attachments.download');

    // Leave attachment download — same signed-URL pattern. The 15-min
    // signature is minted only inside LeaveRequestResource for users
    // who already passed the view policy.
    Route::get('leave-requests/{leaveRequest}/attachment/download',
        [LeaveRequestController::class, 'downloadAttachment']
    )->middleware('signed')->name('leave-requests.attachment.download');
});
