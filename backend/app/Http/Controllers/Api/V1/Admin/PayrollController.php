<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Exports\PayrollBulkExport;
use App\Exports\PayrollClientsSheet;
use App\Exports\PayrollEmployeesSheet;
use App\Exports\PayrollProjectsSheet;
use App\Exports\PayrollSlipExport;
use App\Http\Controllers\Controller;
use App\Http\Requests\Payroll\EmployeeSalaryPreviewRequest;
use App\Http\Requests\Payroll\GeneratePayrollRequest;
use App\Http\Requests\Payroll\ListBreakdownRequest;
use App\Http\Requests\Payroll\ListSlipsRequest;
use App\Http\Resources\PayrollPeriodResource;
use App\Http\Resources\SalarySlipResource;
use App\Models\Employee;
use App\Models\PayrollPeriod;
use App\Models\SalarySlip;
use App\Models\User;
use App\Services\AccountantScopeService;
use App\Services\PayrollService;
use Carbon\Carbon;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Maatwebsite\Excel\Facades\Excel;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class PayrollController extends Controller
{
    public function __construct(
        private readonly PayrollService $payroll,
        private readonly AccountantScopeService $accountantScope,
    ) {
    }

    /**
     * Project-ID restriction for the acting user: an accountant is force-scoped
     * to their own assigned projects (empty set ⇒ sees nothing); everyone else
     * (admin) is unrestricted (`null`). Used by the read-only payroll endpoints
     * that accountants share with admins (FEAT-010).
     *
     * @return list<string>|null
     */
    private function restrictionFor(?User $user): ?array
    {
        return $user?->isAccountant()
            ? $this->accountantScope->scopedProjectIds($user)
            : null;
    }

    /**
     * GET /api/v1/admin/payroll/periods
     */
    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', PayrollPeriod::class);

        $year = (int) $request->input('year', now()->year);
        $perPage = min((int) $request->input('per_page', 25), 100);

        $periods = $this->payroll->listPeriods($year, $perPage);

        return $this->paginated($periods, PayrollPeriodResource::class);
    }

    /**
     * POST /api/v1/admin/payroll/periods
     */
    public function store(GeneratePayrollRequest $request): JsonResponse
    {
        $employeeIds = $request->input('employee_ids');
        $projectIds = $request->input('project_ids');
        $clientIds = $request->input('client_ids');

        $this->authorize('generateForScope', [PayrollPeriod::class, $employeeIds]);

        $user = $request->user();
        if ($user?->isAccountant()) {
            $scopedEmployees = $this->accountantScope->scopedEmployeeIds($user);
            $scopedProjects = $this->accountantScope->scopedProjectIds($user);

            if (is_array($employeeIds) && $employeeIds !== []) {
                $employeeIds = array_values(array_intersect($employeeIds, $scopedEmployees));
            } else {
                $employeeIds = $scopedEmployees;
            }

            if (is_array($projectIds) && $projectIds !== []) {
                $projectIds = array_values(array_intersect($projectIds, $scopedProjects));
            }
        }

        try {
            $period = $this->payroll->generatePeriod(
                Carbon::parse($request->input('period_start')),
                Carbon::parse($request->input('period_end')),
                $user,
                $employeeIds,
                $projectIds,
                $clientIds,
            );
        } catch (DomainException $e) {
            $code = str_contains(strtolower($e->getMessage()), 'paid')
                ? 'PERIOD_PAID'
                : 'DUPLICATE_PERIOD';

            return $this->error($code, $e->getMessage(), status: $code === 'PERIOD_PAID' ? 422 : 409);
        }

        return $this->created(new PayrollPeriodResource($period));
    }

    /**
     * GET /api/v1/admin/payroll/periods/{period}
     */
    public function show(PayrollPeriod $period, Request $request): JsonResponse
    {
        $this->authorize('view', $period);

        $user = $request->user();

        if ($user?->isAccountant()) {
            // A period itself isn't project-scoped, but its company-wide slip
            // count + pay total would leak the whole company's payroll. Replace
            // both with the accountant's scoped figures (FEAT-010).
            $projectIds = $this->accountantScope->scopedProjectIds($user);
            $period->setAttribute('slips_count', $this->payroll->scopedSlipCount($period, $projectIds));
            $period->setAttribute('slips_sum_total_pay_piasters', $this->payroll->scopedPeriodTotal($period, $projectIds));
        } else {
            $period->loadCount('slips')->loadSum('slips', 'total_pay_piasters');
        }

        return $this->success(new PayrollPeriodResource($period));
    }

    /**
     * DELETE /api/v1/admin/payroll/periods/{period}
     */
    public function destroy(PayrollPeriod $period): JsonResponse
    {
        $this->authorize('delete', $period);

        $period->delete();

        return $this->noContent();
    }

    /**
     * POST /api/v1/admin/payroll/periods/{period}/mark-paid
     */
    public function markPaid(PayrollPeriod $period, Request $request): JsonResponse
    {
        $this->authorize('markPaid', $period);

        try {
            $period = $this->payroll->markPeriodPaid($period, $request->user());
        } catch (DomainException $e) {
            return $this->error('ALREADY_PAID', $e->getMessage(), status: 422);
        }

        return $this->success(new PayrollPeriodResource($period));
    }

    /**
     * GET /api/v1/admin/payroll/periods/{period}/slips
     *
     * Paginated, filtered, sortable salary-slip listing. The filtered
     * column totals ride along in `meta.totals` so the UI's Grand-Total
     * row reflects the whole filtered set, not just the page on screen.
     */
    public function slips(PayrollPeriod $period, ListSlipsRequest $request): JsonResponse
    {
        $this->authorize('view', $period);

        $filters = $request->validated();

        $query = $this->payroll->slipsQuery($period, $filters, $this->restrictionFor($request->user()));
        $totals = $this->payroll->slipTotals($query);

        $this->payroll->applySlipSort($query, $filters['sort'] ?? null, $filters['direction'] ?? 'asc');

        $perPage = min((int) ($filters['per_page'] ?? 25), 100);
        $slips = $query->paginate($perPage);

        return $this->paginated($slips, SalarySlipResource::class, ['totals' => $totals]);
    }

    /**
     * GET /api/v1/admin/payroll/periods/{period}/slips/{slip}
     */
    public function showSlip(PayrollPeriod $period, SalarySlip $slip, Request $request): JsonResponse
    {
        $this->authorize('view', $period);

        // Per-row guard (FEAT-010): list-level scoping alone wouldn't stop an
        // accountant from deep-linking a stranger's slip by UUID. Require the
        // slip to touch at least one of their projects (empty set ⇒ none ⇒ 403).
        $user = $request->user();
        if ($user?->isAccountant()) {
            $projectIds = $this->accountantScope->scopedProjectIds($user);
            $touchesScope = ! empty($projectIds)
                && $slip->lines()->whereIn('project_id', $projectIds)->exists();
            abort_unless($touchesScope, 403);
        }

        $slip->load(['employee.user', 'lines' => fn ($q) => $q->orderBy('total_pay_piasters', 'desc')]);

        return $this->success(new SalarySlipResource($slip));
    }

    /**
     * POST /api/v1/admin/payroll/periods/{period}/slips/{slip}/mark-paid
     */
    public function markSlipPaid(PayrollPeriod $period, SalarySlip $slip, Request $request): JsonResponse
    {
        $this->authorize('markSlipPaid', $slip);

        try {
            $slip = $this->payroll->markSlipPaid($slip, $request->user());
        } catch (DomainException $e) {
            return $this->error('ALREADY_PAID', $e->getMessage(), status: 422);
        }

        return $this->success(new SalarySlipResource($slip));
    }

    /**
     * GET /api/v1/admin/payroll/periods/{period}/breakdown
     */
    public function breakdown(PayrollPeriod $period, ListBreakdownRequest $request): JsonResponse
    {
        $this->authorize('view', $period);

        $v = $request->validated();

        $rows = $this->payroll->clientProjectBreakdown(
            $period,
            $v['project_id'] ?? null,
            $v['client_id'] ?? null,
            $v['sort'] ?? null,
            $v['direction'] ?? 'asc',
            $this->restrictionFor($request->user()),
        );

        return $this->success($rows->values());
    }

    /**
     * GET /api/v1/admin/payroll/periods/{period}/breakdown/clients
     */
    public function clientBreakdown(PayrollPeriod $period, ListBreakdownRequest $request): JsonResponse
    {
        $this->authorize('view', $period);

        $v = $request->validated();

        $rows = $this->payroll->clientBreakdown(
            $period,
            $v['client_id'] ?? null,
            $v['sort'] ?? null,
            $v['direction'] ?? 'desc',
            $this->restrictionFor($request->user()),
        );

        return $this->success($rows->values());
    }

    /**
     * GET /api/v1/admin/payroll/employees/{employee}/salary-preview
     *
     * Read-only "mini payroll" for one employee over a chosen month or a
     * custom date range — the data behind the employee profile Salary tab
     * (FEAT-003). Computes the same breakdown a real payroll run would but
     * persists nothing. Gated by payroll.view_employee.
     */
    public function employeeSalaryPreview(Employee $employee, EmployeeSalaryPreviewRequest $request): JsonResponse
    {
        $this->authorize('view', $employee);
        $this->authorize('viewEmployee', PayrollPeriod::class);

        $v = $request->validated();

        if (! empty($v['month'])) {
            $start = Carbon::createFromFormat('Y-m', $v['month'])->startOfMonth();
            $end = $start->copy()->endOfMonth();
        } else {
            $start = Carbon::parse($v['date_from']);
            $end = Carbon::parse($v['date_to']);
        }

        return $this->success(
            $this->payroll->previewEmployeeSalary($employee, $start, $end),
        );
    }

    /**
     * GET /api/v1/admin/payroll/preview
     */
    public function preview(Request $request): JsonResponse
    {
        $this->authorize('generate', PayrollPeriod::class);

        $validated = $request->validate([
            'period_start' => ['required', 'date', 'date_format:Y-m-d'],
            'period_end' => ['required', 'date', 'date_format:Y-m-d', 'after:period_start'],
            'employee_ids' => ['sometimes', 'array'],
            'employee_ids.*' => ['uuid', 'exists:employees,id'],
            'project_ids' => ['sometimes', 'array'],
            'project_ids.*' => ['uuid', 'exists:projects,id'],
            'client_ids' => ['sometimes', 'array'],
            'client_ids.*' => ['uuid', 'exists:clients,id'],
        ]);

        $rows = $this->payroll->previewPeriod(
            Carbon::parse($validated['period_start']),
            Carbon::parse($validated['period_end']),
            $validated['employee_ids'] ?? null,
            $validated['project_ids'] ?? null,
            $validated['client_ids'] ?? null,
        );

        return $this->success($rows->values());
    }

    /**
     * GET /api/v1/admin/payroll/periods/{period}/export/bulk
     *
     * Honours the Employees-tab filters on the Summary + Employees sheets
     * and the project/client filters on the Projects + Clients sheets so
     * the workbook matches whatever is on screen.
     */
    public function exportBulkExcel(PayrollPeriod $period, ListSlipsRequest $request): BinaryFileResponse
    {
        $this->authorize('view', $period);

        $filters = $request->validated();

        $query = $this->payroll->slipsQuery($period, $filters)->with('lines');
        $this->payroll->applySlipSort($query, $filters['sort'] ?? null, $filters['direction'] ?? 'asc');
        $slips = $query->get();

        $projectRows = $this->payroll->clientProjectBreakdown(
            $period,
            $filters['project_id'] ?? null,
            $filters['client_id'] ?? null,
        );
        $clientRows = $this->payroll->clientBreakdown($period, $filters['client_id'] ?? null);

        return Excel::download(
            new PayrollBulkExport($period, $slips, $projectRows, $clientRows),
            "payroll-bulk-{$period->period_start->format('Y-m-d')}.xlsx",
        );
    }

    /**
     * GET /api/v1/admin/payroll/periods/{period}/export/employees
     *
     * Single-sheet Employees export honouring the Employees-tab filters.
     */
    public function exportEmployeesExcel(PayrollPeriod $period, ListSlipsRequest $request): BinaryFileResponse
    {
        $this->authorize('view', $period);

        $filters = $request->validated();

        $query = $this->payroll->slipsQuery($period, $filters);
        $this->payroll->applySlipSort($query, $filters['sort'] ?? null, $filters['direction'] ?? 'asc');
        $slips = $query->get();

        return Excel::download(
            new PayrollEmployeesSheet($period, $slips),
            "payroll-employees-{$period->period_start->format('Y-m-d')}.xlsx",
        );
    }

    /**
     * GET /api/v1/admin/payroll/periods/{period}/export/projects
     */
    public function exportProjectsExcel(PayrollPeriod $period, ListBreakdownRequest $request): BinaryFileResponse
    {
        $this->authorize('view', $period);

        $v = $request->validated();

        $rows = $this->payroll->clientProjectBreakdown(
            $period,
            $v['project_id'] ?? null,
            $v['client_id'] ?? null,
            $v['sort'] ?? null,
            $v['direction'] ?? 'asc',
        );

        return Excel::download(
            new PayrollProjectsSheet($period, $rows),
            "payroll-projects-{$period->period_start->format('Y-m-d')}.xlsx",
        );
    }

    /**
     * GET /api/v1/admin/payroll/periods/{period}/export/clients
     */
    public function exportClientsExcel(PayrollPeriod $period, ListBreakdownRequest $request): BinaryFileResponse
    {
        $this->authorize('view', $period);

        $v = $request->validated();

        $rows = $this->payroll->clientBreakdown(
            $period,
            $v['client_id'] ?? null,
            $v['sort'] ?? null,
            $v['direction'] ?? 'desc',
        );

        return Excel::download(
            new PayrollClientsSheet($period, $rows),
            "payroll-clients-{$period->period_start->format('Y-m-d')}.xlsx",
        );
    }

    /**
     * GET /api/v1/admin/payroll/periods/{period}/export/individual/{slip}
     */
    public function exportSlipExcel(PayrollPeriod $period, SalarySlip $slip): BinaryFileResponse
    {
        $this->authorize('view', $period);

        $slip->load(['employee.user', 'lines']);

        return Excel::download(
            new PayrollSlipExport($slip),
            "payroll-slip-{$slip->employee_id}-{$period->period_start->format('Y-m-d')}.xlsx",
        );
    }
}
