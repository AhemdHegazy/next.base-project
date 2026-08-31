<?php

namespace App\Http\Controllers\Api\V1\Accountant;

use App\Http\Controllers\Controller;
use App\Services\AccountantAnalyticsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Finance dashboard analytics for the accountant role.
 *
 * Thin by design: it hands the authenticated user to
 * {@see AccountantAnalyticsService}, which scopes every figure to the
 * projects that user manages (the `project_accountant` pivot). The route is
 * gated by `role:admin,accountant` — admins are allowed so the endpoint
 * can be exercised in tests, but they only ever see projects where THEY
 * are the assigned accountant (usually none), so it never leaks.
 */
class AnalyticsController extends Controller
{
    public function __construct(
        private readonly AccountantAnalyticsService $analytics,
    ) {
    }

    /**
     * GET /api/v1/accountant/analytics
     */
    public function overview(Request $request): JsonResponse
    {
        return $this->success(
            $this->analytics->overview($request->user()),
            'Accountant analytics retrieved successfully',
        );
    }
}
