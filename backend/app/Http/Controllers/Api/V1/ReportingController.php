<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Reporting\InvoicingReportDetailsRequest;
use App\Http\Requests\Reporting\InvoicingReportRequest;
use App\Http\Requests\Reporting\TimeTrackingReportRequest;
use App\Models\Project;
use App\Services\AccessService;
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
        private readonly AccessService $access,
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

        // A manager may only ever aggregate over engineers on projects
        // they lead, and only hours on those projects. Requested
        // employee_ids / project_ids are intersected with that set so a
        // manager can never read another team's hours. Admins are free.
        $employeeIds = $validated['employee_ids'] ?? [];
        $projectIds  = $validated['project_ids'] ?? [];
        if ($user->isManager() && ! $user->isAdmin()) {
            $allowedEmployees = $this->managerScope->scopedEmployeeIds($user);
            $allowedProjects  = $this->managerScope->managedProjectIds($user);

            $employeeIds = empty($employeeIds)
                ? $allowedEmployees
                : array_values(array_intersect($employeeIds, $allowedEmployees));
            if (empty($employeeIds)) {
                $employeeIds = [self::NONE];
            }

            $projectIds = empty($projectIds)
                ? $allowedProjects
                : array_values(array_intersect($projectIds, $allowedProjects));
            if (empty($projectIds)) {
                $projectIds = [self::NONE];
            }
        }

        $report = $this->reporting->timeTrackingReport(
            Carbon::parse($validated['from']),
            Carbon::parse($validated['to']),
            [
                'employee_ids' => $employeeIds,
                'client_ids' => $validated['client_ids'] ?? [],
                'project_ids' => $projectIds,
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
        [$projectIds, $clientIds] = $this->scopeInvoicingFilters($request, $validated);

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

        $user = $request->user();
        if ($user && ! $this->access->canSeeProjectActualCost($user)) {
            $report['exceeds_margin'] = [];
            $report['exceeds_contract'] = [];
        }

        return $this->success(data: $report);
    }

    /**
     * GET /api/v1/reports/invoicing/details
     *
     * Paginated drill-down rows for one invoicing KPI. Uses the same scoped
     * project id set and metric rules as the summary endpoint.
     */
    public function invoicingDetails(InvoicingReportDetailsRequest $request): JsonResponse
    {
        $validated = $request->validated();
        [$projectIds, $clientIds] = $this->scopeInvoicingFilters($request, $validated);

        $details = $this->reporting->invoicingReportDetails(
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
            $validated['metric'],
            min(max((int) ($validated['per_page'] ?? 25), 1), 100),
            max((int) ($validated['page'] ?? 1), 1),
            $validated['search'] ?? null,
            $validated['sort_by'] ?? null,
            $validated['sort_direction'] ?? 'desc',
        );

        return $this->success(data: $details);
    }

    /**
     * Applies the accountant project/client visibility rule shared by the
     * summary and details endpoints.
     *
     * @return array{0: array<string>, 1: array<string>}
     */
    private function scopeInvoicingFilters($request, array $validated): array
    {
        $user = $request->user();
        $projectIds = $validated['project_ids'] ?? [];
        $clientIds = $validated['client_ids'] ?? [];

        if ($user->isAccountant()) {
            $allowedProjects = $this->accountantScope->scopedProjectIds($user);

            $projectIds = empty($projectIds)
                ? $allowedProjects
                : array_values(array_intersect($projectIds, $allowedProjects));
            if (empty($projectIds)) {
                $projectIds = [self::NONE];
            }

            if (! empty($clientIds)) {
                $allowedClients = Project::whereIn('id', $allowedProjects)
                    ->pluck('client_id')->filter()->unique()->values()->all();
                $clientIds = array_values(array_intersect($clientIds, $allowedClients));
                if (empty($clientIds)) {
                    $clientIds = [self::NONE];
                }
            }
        }

        return [$projectIds, $clientIds];
    }
}
