<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\DocViewerController;
use App\Http\Controllers\Api\TourController;
use App\Http\Controllers\Api\Admin\DocController as AdminDocController;
use App\Http\Controllers\Api\Admin\DocSectionController as AdminDocSectionController;
use App\Http\Controllers\Api\Admin\DocTagController as AdminDocTagController;
use App\Http\Controllers\Api\Admin\AreaController;
use App\Http\Controllers\Api\Admin\DepartmentController;
use App\Http\Controllers\Api\Admin\DistrictController;
use App\Http\Controllers\Api\Admin\SchoolController;
use App\Http\Controllers\Api\Admin\UserController;
use App\Http\Controllers\Api\Admin\AssignmentController;
use App\Http\Controllers\Api\Admin\ActivityController;
use App\Http\Controllers\Api\Admin\AnalyticsController;
use App\Http\Controllers\Api\Admin\LogController;
use App\Http\Controllers\Api\Admin\PermissionController;
use App\Http\Controllers\Api\Admin\ProfileController as AdminProfileController;
use App\Http\Controllers\Api\Admin\ReportController as AdminReportController;
use App\Http\Controllers\Api\Admin\ReportLinkController;
use App\Http\Controllers\Api\Admin\RoleController;
use App\Http\Controllers\Api\Admin\AssessmentCategoryController;
use App\Http\Controllers\Api\Admin\AssessmentController;
use App\Http\Controllers\Api\Admin\CareerPathController;
use App\Http\Controllers\Api\Admin\FaqController;
use App\Http\Controllers\Api\Admin\GuestPageController as AdminGuestPageController;
use App\Http\Controllers\Api\Admin\LandingStatController;
use App\Http\Controllers\Api\Admin\PartnerController;
use App\Http\Controllers\Api\Admin\SiteSettingController;
use App\Http\Controllers\Api\Admin\RelatedValueSkillController;
use App\Http\Controllers\Api\Admin\CategoryController;
use App\Http\Controllers\Api\Admin\QuestionController;
use App\Http\Controllers\Api\Admin\OptionController;
use App\Http\Controllers\Api\Admin\AssessmentOptionController;
use App\Http\Controllers\Api\Admin\CategoryOptionController;
use App\Http\Controllers\Api\Admin\SkillController;
use App\Http\Controllers\Api\Admin\SupportingResourceController;
use App\Http\Controllers\Api\Admin\LevelController;
use App\Http\Controllers\Api\Admin\RecommendationController;
use App\Http\Controllers\Api\Admin\AssignController;
use App\Http\Controllers\Api\Admin\JourneyController as AdminJourneyController;
use App\Http\Controllers\Api\Admin\PassportDesignController;
use App\Http\Controllers\Api\Admin\JourneyPhaseController;
use App\Http\Controllers\Api\Admin\JourneyPhaseActivityController;
use App\Http\Controllers\Api\Admin\JourneyStationController;
use App\Http\Controllers\Api\Admin\JourneyStepController;
use App\Http\Controllers\Api\Admin\ActivityVisualLayoutController;
use App\Http\Controllers\Api\Admin\UserImportController;
use App\Http\Controllers\Api\Manager\ManagerDepartmentController;
use App\Http\Controllers\Api\Manager\ManagerSchoolController;
use App\Http\Controllers\Api\Manager\ManagerUserController;
use App\Http\Controllers\Api\Manager\JourneyController as ManagerJourneyController;
use App\Http\Controllers\Api\Manager\ProfileController as ManagerProfileController;
use App\Http\Controllers\Api\Manager\ReportController as ManagerReportController;
use App\Http\Controllers\Api\Teacher\ReportController as TeacherReportController;
use App\Http\Controllers\Api\Manager\ReportLinkController as ManagerReportLinkController;
use App\Http\Controllers\Api\Manager\NotificationController as ManagerNotificationController;
use App\Http\Controllers\Api\Student\NotificationController as StudentNotificationController;
use App\Http\Controllers\Api\Teacher\NotificationController as TeacherNotificationController;
use App\Http\Controllers\Api\Admin\NotificationController as AdminNotificationController;
use App\Http\Controllers\Api\Admin\JourneyOverviewController;
use App\Http\Controllers\Api\Admin\SkillPlanController as AdminSkillPlanController;
use App\Http\Controllers\Api\Teacher\DashboardController as TeacherDashboardController;
use App\Http\Controllers\Api\Teacher\JourneyController as TeacherJourneyController;
use App\Http\Controllers\Api\Teacher\SubmissionController as TeacherSubmissionController;
use App\Http\Controllers\Api\Teacher\AttendanceController as TeacherAttendanceController;
use App\Http\Controllers\Api\Teacher\CommunityController as TeacherCommunityController;
use App\Http\Controllers\Api\Teacher\GradeController;
use App\Http\Controllers\Api\Teacher\ProfileController as TeacherProfileController;
use App\Http\Controllers\Api\Teacher\StudentController as TeacherStudentController;
use App\Http\Controllers\Api\Student\JourneyController;
use App\Http\Controllers\Api\Student\SkillPlanController;
use App\Http\Controllers\Api\PreferencesController;
use App\Http\Controllers\Api\Student\ChatController as StudentChatController;
use App\Http\Controllers\Api\Student\SupportingResourceController as StudentSupportingResourceController;
use App\Http\Controllers\Api\Teacher\ChatController as TeacherChatController;
use App\Http\Controllers\Api\Teacher\StudentImportController as TeacherStudentImportController;
use App\Http\Controllers\Api\Teacher\SupportingResourceController as TeacherSupportingResourceController;
use App\Http\Controllers\Api\Student\StepController;
use App\Http\Controllers\Api\Student\GroupBoardController;
use App\Http\Controllers\Api\Student\GroupReactionController;
use App\Http\Controllers\Api\Student\GroupCommentController;
use App\Http\Controllers\Api\Student\StudentGradeController;
use App\Http\Controllers\Api\Student\ProfileController;
use App\Http\Controllers\Api\Student\AssessmentController as StudentAssessmentController;
use App\Http\Controllers\Api\Student\AttemptController as StudentAttemptController;
use App\Http\Controllers\Api\Public\FaqController as PublicFaqController;
use App\Http\Controllers\Api\Public\InviteController;
use App\Http\Controllers\Api\Public\GuestPageController as PublicGuestPageController;
use App\Http\Controllers\Api\Public\LandingController;
use App\Http\Controllers\Api\Public\LocationController;
use App\Http\Controllers\Api\Public\PassportController as PublicPassportController;
use App\Http\Controllers\Api\Student\PassportController as StudentPassportController;

// ─── Public ──────────────────────────────────────────────────────────────────
Route::get('/public/passport/{uuid}', [PublicPassportController::class, 'show']);
Route::get('/public/passport/{uuid}/asset/{which}', [PublicPassportController::class, 'asset']);
Route::get('/public/stats', [LandingController::class, 'index']);
Route::get('/public/site-config', [LandingController::class, 'siteConfig']);
Route::get('/public/guest-page', [PublicGuestPageController::class, 'show']);
Route::get('/public/areas', [LocationController::class, 'areas']);
Route::get('/public/districts', [LocationController::class, 'districts']);
Route::get('/public/departments', [LocationController::class, 'departments']);
Route::get('/public/schools', [LocationController::class, 'schools']);
Route::post('/public/schools', [LocationController::class, 'storeSchool']);
Route::get('/public/faqs', [PublicFaqController::class, 'index']);
Route::get('/public/invite/{code}', [InviteController::class, 'show'])->middleware('throttle:30,1');
Route::post('/public/invite/{code}/register', [InviteController::class, 'register'])->middleware('throttle:5,1');

// Docs centre, guest view. DocViewerController resolves the audience from the
// caller, and an unauthenticated caller resolves to 'public' — so the same
// controller backs the signed-in routes below. `search` is declared before the
// `{slug}` wildcard so it is not swallowed by it.
Route::get('/public/docs', [DocViewerController::class, 'index']);
Route::get('/public/docs/search', [DocViewerController::class, 'search']);
Route::get('/public/docs/{slug}', [DocViewerController::class, 'show']);

// Signed PDF/study stream — no Authorization header (avoids CORS preflight races).
// The controllers still check isVisibleTo(), so a signature alone grants nothing.
Route::get('student/supporting-resources/{supportingResource}/file', [StudentSupportingResourceController::class, 'file'])
    ->middleware('signed')
    ->name('student.supporting-resource.file');
Route::get('teacher/supporting-resources/{supportingResource}/file', [TeacherSupportingResourceController::class, 'file'])
    ->middleware('signed')
    ->name('teacher.supporting-resource.file');

// ─── Auth ────────────────────────────────────────────────────────────────────
Route::prefix('auth')->group(function () {
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:10,1');
    Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:5,1');
    Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:5,1');
    Route::post('/reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:5,1');

    Route::middleware(['auth:sanctum', 'active'])->group(function () {
        Route::get('/me', [AuthController::class, 'me']);
        Route::post('/logout', [AuthController::class, 'logout']);
    });
});

// ─── Onboarding tour (role-agnostic) ─────────────────────────────────────────
Route::middleware(['auth:sanctum', 'active'])->group(function () {
    Route::get('tour/status', [TourController::class, 'status']);
    Route::post('tour/seen', [TourController::class, 'markSeen']);

    // "Mute all sounds" — every role has one, so no role prefix.
    Route::get('me/sound', [PreferencesController::class, 'showSound']);
    Route::put('me/sound', [PreferencesController::class, 'updateSound']);
});

// ─── Docs centre (role-agnostic; audience resolved per caller) ────────────────
Route::prefix('docs')->middleware(['auth:sanctum', 'active'])->group(function () {
    // Literal segments before the `{slug}` wildcard, or it swallows them.
    Route::get('search', [DocViewerController::class, 'search']);
    Route::get('search-history', [DocViewerController::class, 'searchHistory']);
    Route::delete('search-history', [DocViewerController::class, 'clearSearchHistory']);
    Route::get('/', [DocViewerController::class, 'index']);
    Route::get('{slug}', [DocViewerController::class, 'show']);
});

// ─── Admin ───────────────────────────────────────────────────────────────────
Route::prefix('admin')->middleware(['auth:sanctum', 'active', 'role:admin'])->group(function () {
    Route::get('analytics/overview', [AnalyticsController::class, 'overview']);
    Route::apiResource('areas', AreaController::class);
    Route::apiResource('districts', DistrictController::class);
    Route::apiResource('departments', DepartmentController::class);
    Route::post('departments/{department}/activate',   [DepartmentController::class, 'activate']);
    Route::post('departments/{department}/deactivate', [DepartmentController::class, 'deactivate']);
    Route::apiResource('schools', SchoolController::class);
    Route::get('users/import/template', [UserImportController::class, 'template']);
    Route::post('users/import',          [UserImportController::class, 'import']);
    Route::apiResource('users', UserController::class);
    Route::post('users/{user}/activate', [UserController::class, 'activate']);
    Route::post('users/{user}/deactivate', [UserController::class, 'deactivate']);
    Route::post('users/{user}/auto-assign-students', [UserController::class, 'autoAssignStudents']);
    Route::post('users/{user}/ensure-invite-link', [UserController::class, 'ensureInviteLink']);
    Route::post('users/send-emails-bulk', [UserController::class, 'sendEmailsBulk']);
    Route::post('users/{user}/send-email', [UserController::class, 'sendEmail']);
    Route::post('users/{user}/password', [UserController::class, 'setPassword']);
    Route::get('assignments', [AssignmentController::class, 'index']);
    Route::post('assignments', [AssignmentController::class, 'assign']);
    Route::delete('assignments/{student}', [AssignmentController::class, 'unassign']);
    Route::apiResource('activities', ActivityController::class)->only(['index', 'show', 'update']);
    Route::get('activities/{activity}/visual-layout', [ActivityVisualLayoutController::class, 'show']);
    Route::put('activities/{activity}/visual-layout', [ActivityVisualLayoutController::class, 'upsert']);
    Route::post('activities/{activity}/visual-layout/background', [ActivityVisualLayoutController::class, 'uploadBackground']);
    Route::delete('activities/{activity}/visual-layout/background', [ActivityVisualLayoutController::class, 'destroyBackground']);
    Route::delete('activities/{activity}/visual-layout', [ActivityVisualLayoutController::class, 'destroy']);
    Route::get('reports/analytics', [AdminReportController::class, 'analytics']);
    Route::get('reports/overview', [AdminReportController::class, 'overview']);
    Route::get('reports/by-area', [AdminReportController::class, 'byArea']);
    Route::get('reports/by-teacher', [AdminReportController::class, 'byTeacher']);
    Route::get('reports/export', [AdminReportController::class, 'export']);
    Route::apiResource('report-links', ReportLinkController::class);
    Route::post('report-links/{report_link}/notify', [ReportLinkController::class, 'notify']);
    Route::post('report-links/{report_link}/notify-email', [ReportLinkController::class, 'notifyEmail']);
    Route::get('logs', [LogController::class, 'index']);
    Route::post('logs/bulk-delete', [LogController::class, 'bulkDestroy']);
    Route::apiResource('roles', RoleController::class);
    Route::post('roles/{role}/permissions', [RoleController::class, 'syncPermissions']);
    Route::get('permissions', [PermissionController::class, 'index']);
    Route::get('profile', [AdminProfileController::class, 'show']);
    Route::put('profile', [AdminProfileController::class, 'update']);

    // ── Assessment System ────────────────────────────────────────────────────
    Route::apiResource('assessments', AssessmentController::class);
    Route::post('assessments/{assessment}/activate',   [AssessmentController::class, 'activate']);
    Route::post('assessments/{assessment}/deactivate', [AssessmentController::class, 'deactivate']);
    Route::post('assessments/{assessment}/duplicate',  [AssessmentController::class, 'duplicate']);

    // ── Skill domains (global) ───────────────────────────────────────────────
    // Static route first — the {category} wildcard below would swallow 'reorder'.
    Route::post('categories/reorder',                                        [CategoryController::class, 'reorder']);
    Route::get('categories',                                                 [CategoryController::class, 'index']);
    Route::post('categories',                                                [CategoryController::class, 'store']);
    Route::get('categories/{category}',                                      [CategoryController::class, 'show']);
    Route::put('categories/{category}',                                      [CategoryController::class, 'update']);
    Route::delete('categories/{category}',                                   [CategoryController::class, 'destroy']);

    // Which domains an assessment tests (the pivot).
    Route::get('assessments/{assessment}/categories',                        [AssessmentCategoryController::class, 'index']);
    Route::post('assessments/{assessment}/categories',                       [AssessmentCategoryController::class, 'attach']);
    Route::delete('assessments/{assessment}/categories/{category}',          [AssessmentCategoryController::class, 'detach']);

    // Questions belong to an assessment WITHIN a domain — both are load-bearing,
    // since a domain is shared by every assessment that links it.
    Route::get('assessments/{assessment}/categories/{category}/questions',                       [QuestionController::class, 'index']);
    Route::post('assessments/{assessment}/categories/{category}/questions',                      [QuestionController::class, 'store']);
    Route::get('assessments/{assessment}/categories/{category}/questions/{question}',            [QuestionController::class, 'show']);
    Route::put('assessments/{assessment}/categories/{category}/questions/{question}',            [QuestionController::class, 'update']);
    Route::delete('assessments/{assessment}/categories/{category}/questions/{question}',         [QuestionController::class, 'destroy']);
    Route::post('assessments/{assessment}/categories/{category}/questions/{question}/duplicate', [QuestionController::class, 'duplicate']);

    Route::get('questions/{question}/options',                               [OptionController::class, 'index']);
    Route::post('questions/{question}/options',                              [OptionController::class, 'store']);
    Route::put('questions/{question}/options/{option}',                      [OptionController::class, 'update']);
    Route::delete('questions/{question}/options/{option}',                   [OptionController::class, 'destroy']);

    Route::get('assessments/{assessment}/options',                           [AssessmentOptionController::class, 'index']);
    Route::post('assessments/{assessment}/options',                          [AssessmentOptionController::class, 'store']);
    Route::put('assessments/{assessment}/options/{option}',                  [AssessmentOptionController::class, 'update']);
    Route::delete('assessments/{assessment}/options/{option}',               [AssessmentOptionController::class, 'destroy']);

    // Domain-level options are per assessment too (see CategoryOptionController).
    Route::get('assessments/{assessment}/categories/{category}/options',                     [CategoryOptionController::class, 'index']);
    Route::post('assessments/{assessment}/categories/{category}/options',                    [CategoryOptionController::class, 'store']);
    Route::put('assessments/{assessment}/categories/{category}/options/{option}',            [CategoryOptionController::class, 'update']);
    Route::delete('assessments/{assessment}/categories/{category}/options/{option}',         [CategoryOptionController::class, 'destroy']);

    Route::apiResource('skills', SkillController::class);

    // Static route must precede the resource — the {career_path} wildcard would swallow 'categories'.
    Route::get('career-paths/categories', [CareerPathController::class, 'categories']);
    Route::apiResource('career-paths', CareerPathController::class);

    // Related values (القيم المرتبطة) — surfaced inside the career-paths screens.
    Route::apiResource('related-value-skills', RelatedValueSkillController::class);

    // Landing-page FAQ (الأسئلة الشائعة)
    Route::apiResource('faqs', FaqController::class);

    // Landing-page configuration (إعدادات الموقع)
    Route::get('landing-stats', [LandingStatController::class, 'index']);
    Route::put('landing-stats', [LandingStatController::class, 'update']);
    Route::get('site-settings', [SiteSettingController::class, 'show']);
    Route::put('site-settings', [SiteSettingController::class, 'update']);
    Route::get('guest-page', [AdminGuestPageController::class, 'show']);
    Route::put('guest-page', [AdminGuestPageController::class, 'update']);
    Route::apiResource('partners', PartnerController::class);

    // ── Doc builder (مركز التوثيق) ────────────────────────────────────────────
    // Literal segments are declared before each apiResource so `{doc}` and
    // `{docSection}` do not shadow them.
    Route::get('docs-search-stats', [AdminDocController::class, 'searchStats']);
    Route::post('doc-sections/reorder', [AdminDocSectionController::class, 'reorder']);
    Route::post('docs/reorder', [AdminDocController::class, 'reorder']);
    Route::post('docs/{doc}/images', [AdminDocController::class, 'uploadImage']);
    Route::apiResource('doc-sections', AdminDocSectionController::class)->except(['show']);
    Route::apiResource('docs', AdminDocController::class);
    Route::apiResource('doc-tags', AdminDocTagController::class)->except(['show']);

    Route::apiResource('levels', LevelController::class)->except(['show']);
    Route::post('levels/reorder', [LevelController::class, 'reorder']);
    Route::post('levels/generate', [LevelController::class, 'generate']);

    Route::apiResource('recommendations', RecommendationController::class);
    Route::post('recommendations/{recommendation}/activate',   [RecommendationController::class, 'activate']);
    Route::post('recommendations/{recommendation}/deactivate', [RecommendationController::class, 'deactivate']);

    // ── Journey Builder ──────────────────────────────────────────────────────
    Route::get('journeys',                                       [AdminJourneyController::class, 'index']);
    Route::post('journeys',                                      [AdminJourneyController::class, 'store']);
    Route::get('journeys/{journey}',                             [AdminJourneyController::class, 'show']);
    Route::get('journeys/{journey}/map',                         [AdminJourneyController::class, 'map']);
    Route::put('journeys/{journey}',                             [AdminJourneyController::class, 'update']);
    Route::delete('journeys/{journey}',                          [AdminJourneyController::class, 'destroy']);
    Route::post('journeys/{journey}/activate',                   [AdminJourneyController::class, 'activate']);
    Route::post('journeys/{journey}/deactivate',                 [AdminJourneyController::class, 'deactivate']);

    Route::get('journeys/{journey}/phases',                      [JourneyPhaseController::class, 'index']);
    Route::post('journeys/{journey}/phases',                     [JourneyPhaseController::class, 'store']);
    Route::put('journeys/{journey}/phases/{phase}',              [JourneyPhaseController::class, 'update']);
    Route::delete('journeys/{journey}/phases/{phase}',           [JourneyPhaseController::class, 'destroy']);
    Route::post('journeys/{journey}/phases/reorder',             [JourneyPhaseController::class, 'reorder']);

    Route::get('phases/{phase}/stations',                        [JourneyStationController::class, 'index']);
    Route::post('phases/{phase}/stations',                       [JourneyStationController::class, 'store']);
    Route::put('phases/{phase}/stations/{station}',              [JourneyStationController::class, 'update']);
    Route::delete('phases/{phase}/stations/{station}',           [JourneyStationController::class, 'destroy']);
    Route::post('phases/{phase}/stations/reorder',               [JourneyStationController::class, 'reorder']);

    Route::get('stations/{station}/steps',                       [JourneyStepController::class, 'index']);
    Route::post('stations/{station}/steps',                      [JourneyStepController::class, 'store']);
    Route::get('stations/{station}/steps/{step}',                [JourneyStepController::class, 'show']);
    Route::put('stations/{station}/steps/{step}',                [JourneyStepController::class, 'update']);
    Route::delete('stations/{station}/steps/{step}',             [JourneyStepController::class, 'destroy']);
    Route::post('stations/{station}/steps/reorder',              [JourneyStepController::class, 'reorder']);

    // Activities attached directly to a phase (no station) — admin-only documentation
    Route::get('journeys/{journey}/phases/{phase}/activities',                [JourneyPhaseActivityController::class, 'index']);
    Route::post('journeys/{journey}/phases/{phase}/activities',               [JourneyPhaseActivityController::class, 'store']);
    Route::post('journeys/{journey}/phases/{phase}/activities/reorder',       [JourneyPhaseActivityController::class, 'reorder']);
    Route::put('journeys/{journey}/phases/{phase}/activities/{activity}',     [JourneyPhaseActivityController::class, 'update']);
    Route::delete('journeys/{journey}/phases/{phase}/activities/{activity}',  [JourneyPhaseActivityController::class, 'destroy']);

    Route::get('journey/overview',           [JourneyOverviewController::class, 'overview']);
    Route::get('journey/students',           [JourneyOverviewController::class, 'students']);
    Route::get('journey/students/{student}', [JourneyOverviewController::class, 'studentDetail']);

    Route::get('skill-plans',                       [AdminSkillPlanController::class, 'index']);
    Route::get('skill-plans/{plan}',                [AdminSkillPlanController::class, 'show']);
    Route::put('skill-plans/{plan}/note',           [AdminSkillPlanController::class, 'updateNote']);
    Route::delete('skill-plans/{plan}',             [AdminSkillPlanController::class, 'destroy']);

    // ── Passport Designs ────────────────────────────────────────────────────
    Route::get('journeys/{journey}/passport-designs',                  [PassportDesignController::class, 'index']);
    Route::post('journeys/{journey}/passport-designs/{category}',      [PassportDesignController::class, 'upsert']);
    Route::post('journeys/{journey}/passport-designs/{category}/preview', [PassportDesignController::class, 'preview']);
    Route::delete('journeys/{journey}/passport-designs/{category}/image/{which}', [PassportDesignController::class, 'destroyImage']);

    // ── Supporting Resources (Workshops) ────────────────────────────────────
    // Declared before the apiResource so `upload-audio` is not shadowed by `{supportingResource}`.
    Route::post('supporting-resources/upload-audio',                     [SupportingResourceController::class, 'uploadAudio']);
    Route::apiResource('supporting-resources', SupportingResourceController::class);
    Route::post('supporting-resources/reorder',                          [SupportingResourceController::class, 'reorder']);
    Route::delete('supporting-resources/{supportingResource}/files/{file}', [SupportingResourceController::class, 'removeFile']);

    Route::get('assigns',          [AssignController::class, 'index']);
    Route::post('assigns',         [AssignController::class, 'store']);
    Route::put('assigns/{assign}', [AssignController::class, 'update']);
    Route::post('assigns/{assign}/revoke', [AssignController::class, 'revoke']);
    Route::delete('assigns/{assign}',      [AssignController::class, 'destroy']);

    Route::get('notifications', [AdminNotificationController::class, 'index']);
    Route::get('notifications/unread-count', [AdminNotificationController::class, 'unreadCount']);
    Route::post('notifications/read-all', [AdminNotificationController::class, 'markAllRead']);
    Route::post('notifications/{id}/read', [AdminNotificationController::class, 'markRead']);
});

// ─── Manager ─────────────────────────────────────────────────────────────────
Route::prefix('manager')->middleware(['auth:sanctum', 'active', 'role:manager'])->group(function () {
    Route::apiResource('departments', ManagerDepartmentController::class);
    Route::apiResource('schools', ManagerSchoolController::class);
    Route::post('teachers', [ManagerUserController::class, 'storeTeacher']);
    Route::get('teachers', [ManagerUserController::class, 'teachers']);
    Route::post('teachers/{teacher}/ensure-invite-link', [ManagerUserController::class, 'ensureInviteLink']);
    Route::get('teachers/{teacher}/students', [ManagerUserController::class, 'teacherStudents']);
    Route::get('journey/overview', [ManagerJourneyController::class, 'overview']);
    Route::get('journey/map', [ManagerJourneyController::class, 'map']);
    Route::get('journey/teachers/{teacher}', [ManagerJourneyController::class, 'teacherStudents']);
    Route::get('students', [ManagerUserController::class, 'students']);
    Route::get('reports/analytics', [ManagerReportController::class, 'analytics']);
    Route::get('reports/overview', [ManagerReportController::class, 'overview']);
    Route::get('reports/export', [ManagerReportController::class, 'export']);
    Route::get('report-links', [ManagerReportLinkController::class, 'index']);
    Route::get('notifications', [ManagerNotificationController::class, 'index']);
    Route::get('notifications/unread-count', [ManagerNotificationController::class, 'unreadCount']);
    Route::post('notifications/read-all', [ManagerNotificationController::class, 'markAllRead']);
    Route::post('notifications/{id}/read', [ManagerNotificationController::class, 'markRead']);
    Route::get('profile', [ManagerProfileController::class, 'show']);
    Route::put('profile', [ManagerProfileController::class, 'update']);
});

// ─── Teacher ─────────────────────────────────────────────────────────────────
Route::prefix('teacher')->middleware(['auth:sanctum', 'active', 'role:teacher'])->group(function () {
    Route::get('students', [TeacherStudentController::class, 'index']);
    Route::post('students', [TeacherStudentController::class, 'store']);
    // Literal segments before `{student}`, or the wildcard swallows them.
    Route::get('students/import/template', [TeacherStudentImportController::class, 'template']);
    Route::post('students/import', [TeacherStudentImportController::class, 'import']);
    Route::get('students/{student}', [TeacherStudentController::class, 'show']);
    Route::get('students/{student}/grades', [GradeController::class, 'studentGrades']);
    Route::get('activities', [GradeController::class, 'activities']);
    Route::post('grades', [GradeController::class, 'store']);
    Route::put('grades/{grade}', [GradeController::class, 'update']);
    Route::get('reports', [GradeController::class, 'teacherReport']);
    Route::get('reports/analytics', [TeacherReportController::class, 'analytics']);
    Route::get('stats',   [TeacherDashboardController::class, 'stats']);

    // ── Journey ──────────────────────────────────────────────────────────────
    Route::get('journey',                                           [TeacherJourneyController::class, 'dashboard']);
    Route::get('journey/map',                                       [TeacherJourneyController::class, 'map']);
    Route::get('journey/queue',                                     [TeacherJourneyController::class, 'queue']);
    Route::get('journey/students/{student}',                        [TeacherJourneyController::class, 'studentDetail']);

    Route::get('journey/submissions/{submission}',                  [TeacherSubmissionController::class, 'show']);
    Route::post('journey/submissions/{submission}/approve',         [TeacherSubmissionController::class, 'approve']);
    Route::post('journey/submissions/{submission}/revise',          [TeacherSubmissionController::class, 'revise']);

    Route::get('journey/steps/{step}/attendance',                   [TeacherAttendanceController::class, 'index']);
    Route::post('journey/steps/{step}/attendance',                  [TeacherAttendanceController::class, 'store']);

    Route::get('journey/steps/{step}/engagement',                   [TeacherCommunityController::class, 'engagement']);
    Route::post('journey/posts/{post}/pin',                         [TeacherCommunityController::class, 'pin']);
    Route::post('journey/posts/{post}/nominate',                    [TeacherCommunityController::class, 'nominate']);
    Route::post('journey/steps/{step}/bulk-approve',                [TeacherCommunityController::class, 'bulkApprove']);
    // ── Chat (1:1 with each assigned student) ───────────────────────────────
    Route::get('chat/unread-count',                      [TeacherChatController::class, 'unreadCount']);
    Route::get('chat/conversations',                     [TeacherChatController::class, 'conversations']);
    Route::get('chat/conversations/{student}/messages',  [TeacherChatController::class, 'messages']);
    Route::post('chat/conversations/{student}/messages', [TeacherChatController::class, 'send']);
    Route::post('chat/conversations/{student}/read',     [TeacherChatController::class, 'read']);

    // المادة الإثرائية — every resource type, gated only on visible_to_teachers.
    Route::get('supporting-resources', [TeacherSupportingResourceController::class, 'index']);
    Route::get('supporting-resources/{supportingResource}/file-url', [TeacherSupportingResourceController::class, 'fileUrl']);

    Route::get('profile', [TeacherProfileController::class, 'show']);
    Route::put('profile', [TeacherProfileController::class, 'update']);
    Route::get('invite-link', [TeacherProfileController::class, 'inviteLink']);

    Route::get('notifications', [TeacherNotificationController::class, 'index']);
    Route::get('notifications/unread-count', [TeacherNotificationController::class, 'unreadCount']);
    Route::post('notifications/read-all', [TeacherNotificationController::class, 'markAllRead']);
    Route::post('notifications/{id}/read', [TeacherNotificationController::class, 'markRead']);
});

// ─── Student ─────────────────────────────────────────────────────────────────
Route::prefix('student')->middleware(['auth:sanctum', 'active', 'role:student'])->group(function () {
    Route::get('dashboard', [\App\Http\Controllers\Api\Student\DashboardController::class, 'index']);
    Route::get('journey', [JourneyController::class, 'index']);
    Route::get('journey/compass', [JourneyController::class, 'compass']);
    Route::get('journey/progress-report', [JourneyController::class, 'progressReport']);
    Route::get('journey/nominations', [JourneyController::class, 'nominations']);
    Route::get('journey/final-report', [JourneyController::class, 'finalReport']);
    Route::get('journey/steps/{step}', [StepController::class, 'show']);
    Route::get('journey/steps/{step}/submission', [StepController::class, 'submission']);
    Route::post('journey/steps/{step}/submit', [StepController::class, 'submit']);
    Route::post('journey/steps/{step}/save', [StepController::class, 'save']);

    // ── Skill Plan ──────────────────────────────────────────────────────────
    Route::post('journey/steps/{step}/plan/sections',           [SkillPlanController::class, 'storeSection']);
    Route::put('journey/steps/{step}/plan/sections/{section}',  [SkillPlanController::class, 'updateSection']);
    Route::delete('journey/steps/{step}/plan/sections/{section}', [SkillPlanController::class, 'destroySection']);
    Route::post('journey/steps/{step}/plan/works',              [SkillPlanController::class, 'storeWork']);
    Route::put('journey/steps/{step}/plan/works/{work}',        [SkillPlanController::class, 'updateWork']);
    Route::delete('journey/steps/{step}/plan/works/{work}',     [SkillPlanController::class, 'destroyWork']);
    Route::get('journey/steps/{step}/board', [GroupBoardController::class, 'index']);
    Route::post('journey/steps/{step}/posts', [GroupBoardController::class, 'store']);
    Route::post('journey/posts/{post}/react', [GroupReactionController::class, 'toggle']);
    Route::get('journey/posts/{post}/comments', [GroupCommentController::class, 'index']);
    Route::post('journey/posts/{post}/comments', [GroupCommentController::class, 'store']);
    Route::post('journey/comments/{comment}/replies', [GroupCommentController::class, 'storeReply']);
    Route::get('journey/passport', [StudentPassportController::class, 'show']);
    Route::get('journey/passport/download', [StudentPassportController::class, 'download']);
    Route::post('journey/passport/celebrate', [StudentPassportController::class, 'celebrate']);

    // ── Chat (single thread with the assigned teacher) ───────────────────────
    Route::get('chat/unread-count', [StudentChatController::class, 'unreadCount']);
    Route::get('chat/conversation', [StudentChatController::class, 'conversation']);
    Route::get('chat/messages',     [StudentChatController::class, 'messages']);
    Route::post('chat/messages',    [StudentChatController::class, 'send']);
    Route::post('chat/read',        [StudentChatController::class, 'read']);

    Route::get('supporting-resources', [StudentSupportingResourceController::class, 'index']);
    // The stream itself is the signed top-level route; this hands out its URL.
    Route::get('supporting-resources/{supportingResource}/file-url', [StudentSupportingResourceController::class, 'fileUrl']);
    Route::get('grades', [StudentGradeController::class, 'index']);
    Route::get('teacher', [JourneyController::class, 'teacher']);
    Route::get('progress', [JourneyController::class, 'progress']);
    Route::get('profile', [ProfileController::class, 'show']);
    Route::put('profile', [ProfileController::class, 'update']);

    // ── Assessments ─────────────────────────────────────────────────────────
    Route::get('assessments',                            [StudentAssessmentController::class, 'index']);
    Route::get('assessments/{assessment}',               [StudentAssessmentController::class, 'show']);
    Route::get('my-assessments',                         [StudentAssessmentController::class, 'myHistory']);
    Route::post('assessments/{assessment}/start',        [StudentAttemptController::class, 'start']);
    Route::get('attempts/{attempt}/take',                 [StudentAttemptController::class, 'take']);
    Route::get('attempts/{attempt}',                     [StudentAttemptController::class, 'show']);
    Route::post('attempts/{attempt}/answer',             [StudentAttemptController::class, 'answer']);
    Route::post('attempts/{attempt}/submit',             [StudentAttemptController::class, 'submit']);
    Route::get('attempts/{attempt}/results',             [StudentAttemptController::class, 'results']);

    // ── Notifications ───────────────────────────────────────────────────────
    Route::get('notifications', [StudentNotificationController::class, 'index']);
    Route::get('notifications/unread-count', [StudentNotificationController::class, 'unreadCount']);
    Route::post('notifications/read-all', [StudentNotificationController::class, 'markAllRead']);
    Route::post('notifications/{id}/read', [StudentNotificationController::class, 'markRead']);
});
