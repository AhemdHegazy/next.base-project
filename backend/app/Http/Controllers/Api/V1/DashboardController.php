<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\ProjectHoursBudgetService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Role-scoped dashboard data that doesn't fit the admin-only analytics
 * overview. Lives behind `feature:projects` + `feature:time_tracking`
 * and `role:admin,manager` (engineers never see other people's budgets).
 */
class DashboardController extends Controller
{
    public function __construct(
        private readonly ProjectHoursBudgetService $hoursBudget,
    ) {
    }

    /**
     * GET /api/v1/dashboard/projects-over-estimate
     *
     * "Projects Exceed Estimated Hours" for the manager dashboard (and
     * usable by admins too). Admins see every over-budget project;
     * managers see only projects they lead (`project_manager_id` ==
     * their own employee id). A manager with no Employee record sees an
     * empty list rather than leaking other managers' projects.
     */
    public function projectsOverEstimate(Request $request): JsonResponse
    {
        $user = $request->user();

        // Admins: no scope. Managers: scoped to projects they lead. The
        // role middleware already kept engineers out.
        $managerEmployeeId = $user->isAdmin() ? null : $user->employee?->id;

        // A non-admin without an employee record manages nothing.
        if (! $user->isAdmin() && $managerEmployeeId === null) {
            return $this->success(data: []);
        }

        return $this->success(
            data: $this->hoursBudget->overEstimateList($managerEmployeeId),
        );
    }
}
