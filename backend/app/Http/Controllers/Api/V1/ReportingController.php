<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Reporting\InvoicingReportRequest;
use App\Http\Requests\Reporting\TimeTrackingReportRequest;
use App\Models\Project;
use App\Services\AccountantScopeService;
use App\Services\ManagerScopeService;
use App\Services\ReportingService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;

/**
 * Reporting module endpoints.
 *
 * Thin controller — input validation goes through the FormRequest,
 * aggregation lives in ReportingService. Route group is gated by
 * `auth:api`, `role:admin,manager`, and `feature:reports`, so by the
 * time we land here the request is already authorised.
 */
class ReportingController extends Controller
{
    /** Sentinel id that matches no project/client — forces an empty result. */
    private const NONE = '00000000-0000-0000-0000-000000000000';

    public function __construct(
        private readonly ReportingService $reporting,
        private readonly ManagerScopeService $managerScope,
        private readonly AccountantScopeService $accountantScope,
    ) {
    }

    /**
     * GET /api/v1/reports/time-tracking
     *
     * Aggregates approved hours over the requested date range, broken
     * down by client, project, sector (project kind), service, and
     * regular-vs-overtime monthly trend. All filter params narrow the
     * underlying entry set before aggregation.
     */
    public function timeTracking(TimeTrackingReportRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $user      = $request->user();

        // A manager may only ever aggregate over their own team. We
        // intersect any requested employee_ids with their allowed set
        // (and fall back to the full set when none were requested), so a
        // manager can never read another team's hours. Admins are free.
        $employeeIds = $validated['employee_ids'] ?? [];
        if ($user->isManager() && ! $user->isAdmin()) {
            $allowed     = $this->managerScope->scopedEmployeeIds($user);
            $employeeIds  = empty($employeeIds)
                ? $allowed
                : array_values(array_intersect($employeeIds, $allowed));

            // A manager must always resolve to a concrete employee set.
            // An empty set here (no team, or only out-of-scope ids were
            // requested) must match nothing — never fall through to the
            // "no filter = all employees" branch in the service.
            if (empty($employeeIds)) {
                $employeeIds = ['00000000-0000-0000-0000-000000000000'];
            }
        }

        $report = $this->reporting->timeTrackingReport(
            Carbon::parse($validated['from']),
            Carbon::parse($validated['to']),
            [
                'employee_ids' => $employeeIds,
                'client_ids' => $validated['client_ids'] ?? [],
                'project_ids' => $validated['project_ids'] ?? [],
                'project_kind_ids' => $validated['project_kind_ids'] ?? [],
                'service_ids' => $validated['service_ids'] ?? [],
            ],
        );

        return $this->success(data: $report);
    }

    /**
     * GET /api/v1/reports/invoicing
     *
     * Aggregates project contract value, work-in-progress activity,
     * and invoicing collection over the requested date range. Surfaces
     * two risk lists: projects exceeding margin cost and projects
     * exceeding contract cost.
     */
    public function invoicing(InvoicingReportRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $user      = $request->user();

        $projectIds = $validated['project_ids'] ?? [];
        $clientIds  = $validated['client_ids'] ?? [];

        // An accountant may only ever see invoicing for their own assigned
        // projects (FEAT-011). Force-intersect any requested project_ids with
        // their allowed set; an empty result (no projects, or only out-of-scope
        // ids requested) resolves to a sentinel that matches nothing — never
        // "no filter = the whole company".
        if ($user->isAccountant()) {
            $allowedProjects = $this->accountantScope->scopedProjectIds($user);

            $projectIds = empty($projectIds)
                ? $allowedProjects
                : array_values(array_intersect($projectIds, $allowedProjects));
            if (empty($projectIds)) {
                $projectIds = [self::NONE];
            }

            // Keep the Clients filter within the accountant's own clients so it
            // can't be used to aggregate unrelated clients.
            if (! empty($clientIds)) {
                $allowedClients = Project::whereIn('id', $allowedProjects)
                    ->pluck('client_id')->filter()->unique()->values()->all();
                $clientIds = array_values(array_intersect($clientIds, $allowedClients));
                if (empty($clientIds)) {
                    $clientIds = [self::NONE];
                }
            }
        }

        $report = $this->reporting->invoicingReport(
            Carbon::parse($validated['from']),
            Carbon::parse($validated['to']),
            [
                'client_ids' => $clientIds,
                'project_ids' => $projectIds,
                'country_ids' => $validated['country_ids'] ?? [],
                'service_ids' => $validated['service_ids'] ?? [],
                'project_kind_ids' => $validated['project_kind_ids'] ?? [],
                'currency_id' => $validated['currency_id'] ?? null,
            ],
        );

        return $this->success(data: $report);
    }
}
