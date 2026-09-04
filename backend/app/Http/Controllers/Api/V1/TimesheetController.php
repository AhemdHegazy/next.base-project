<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\AccessPermission;
use App\Enums\TimesheetStatus;
use App\Exports\MonthlyTimesheetExport;
use App\Http\Controllers\Controller;
use App\Http\Requests\Timesheet\RejectTimesheetRequest;
use App\Http\Resources\ProjectResource;
use App\Http\Requests\Timesheet\ReopenTimesheetRequest;
use App\Http\Requests\Timesheet\SubmitTimesheetRequest;
use App\Http\Resources\TimesheetResource;
use App\Models\Employee;
use App\Models\Timesheet;
use App\Models\User;
use App\Services\AccessService;
use App\Services\ManagerScopeService;
use App\Services\ProjectHoursBudgetService;
use App\Services\TimesheetService;
use Carbon\Carbon;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\View;
use Maatwebsite\Excel\Facades\Excel;
use Mpdf\Mpdf;
use Mpdf\Output\Destination;
use Symfony\Component\HttpFoundation\Response;

/**
 * Phase 2 — Time Tracking module endpoints.
 *
 * Thin controller: validates input, calls TimesheetService, returns
 * TimesheetResource. All authorization goes through TimesheetPolicy.
 * The route group is gated by `feature:time_tracking`.
 */
class TimesheetController extends Controller
{
    public function __construct(
        private readonly TimesheetService $timesheets,
        private readonly ProjectHoursBudgetService $hoursBudget,
        private readonly ManagerScopeService $managerScope,
        private readonly AccessService $access,
    ) {
    }

    /**
     * GET /api/v1/timesheets
     *
     * Engineers see only their own timesheets — even if they hit the
     * endpoint with `?employee_id=` for someone else, the policy
     * enforces it. Admins see every sheet. Managers see only weeks that
     * have hours on a project they lead, with list hours scoped to those
     * projects (not the engineer's full week).
     */
    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Timesheet::class);

        $user = $request->user();
        $query = Timesheet::query();
        $entryProjectIds = null;
        // Project scope for the Hours / OT split. Mirrors $entryProjectIds
        // for managers; an admin project filter sets it without narrowing
        // which entries are eager-loaded onto the row.
        $hoursProjectIds = null;

        // Personal "My timesheets" lists send mine=1 so managers/admins only
        // see their own weeks — team review keeps the default team scope.
        if ($request->boolean('mine')) {
            $employee = $user->employee;
            if (! $employee) {
                return $this->success(data: [], meta: [
                    'page' => 1, 'per_page' => 25, 'total' => 0, 'last_page' => 1,
                ]);
            }
            $query->where('employee_id', $employee->id);
        } elseif ($user->isUser()) {
            // Engineers are forced to their own timesheets, full stop.
            $employee = $user->employee;
            if (! $employee) {
                return $this->success(data: [], meta: [
                    'page' => 1, 'per_page' => 25, 'total' => 0, 'last_page' => 1,
                ]);
            }
            $query->where('employee_id', $employee->id);
        } else {
            if (! $this->access->can($user, AccessPermission::TimesheetsView)) {
                return $this->error(
                    code: 'FORBIDDEN',
                    message: 'You do not have permission to review timesheets.',
                    status: 403,
                );
            }

            // Managers + admins can filter by employee.
            if ($request->filled('employee_id')) {
                $query->where('employee_id', $request->string('employee_id'));
            }

            // Managers are scoped to engineers on projects they lead, plus
            // themselves (ManagerScopeService). `isManager()` is only ever
            // true for the literal `manager` role — an admin never reaches
            // this branch, so there is no separate admin guard needed here.
            if ($user->isManager()) {
                $allowed = $this->managerScopedEmployeeIds($user);
                $query->whereIn('employee_id', $allowed);

                $managedProjectIds = $this->managerScope->managedProjectIds($user);
                $requestedProjectId = $request->filled('project_id')
                    ? (string) $request->string('project_id')
                    : null;

                if ($requestedProjectId !== null) {
                    if (! in_array($requestedProjectId, $managedProjectIds, true)) {
                        $query->whereRaw('0 = 1');
                        $entryProjectIds = [];
                    } else {
                        $query->matchingProject($requestedProjectId);
                        $entryProjectIds = [$requestedProjectId];
                    }
                } else {
                    $query->matchingProjects($managedProjectIds);
                    $entryProjectIds = $managedProjectIds;
                }

                $hoursProjectIds = $entryProjectIds;
            }
        }

        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }
        if ($request->filled('year')) {
            $query->where('year', (int) $request->input('year'));
        }
        if ($request->filled('month')) {
            $query->where('month', (int) $request->input('month'));
        }

        // Only timesheets containing an entry on the given project.
        // Also expose project-scoped hour sums (see TimesheetResource).
        // Managers already applied this above — and reject project ids
        // they do not lead — so skip the unscoped matching here.
        if ($entryProjectIds === null && $request->filled('project_id')) {
            $query->matchingProject((string) $request->string('project_id'));
            // Scope the hours split too, without narrowing the eager-loaded
            // entries an admin sees on the row.
            $hoursProjectIds = [(string) $request->string('project_id')];
        }

        // Inclusive week_start_date range, on top of year/month.
        if ($request->filled('date_from')) {
            $query->whereDate('week_start_date', '>=', $request->date('date_from'));
        }
        if ($request->filled('date_to')) {
            $query->whereDate('week_start_date', '<=', $request->date('date_to'));
        }

        // Server-side search across the employee's name (EN/AR) and code,
        // replacing the previous page-only client-side filter.
        if ($request->filled('search')) {
            $term = '%' . $request->string('search') . '%';
            $query->whereHas('employee', function ($q) use ($term): void {
                $q->where('full_name_en', 'like', $term)
                    ->orWhere('full_name_ar', 'like', $term)
                    ->orWhere('employee_code', 'like', $term);
            });
        }

        $query->with([
            'employee',
            'approver',
            'entries' => function ($q) use ($entryProjectIds): void {
                if (is_array($entryProjectIds)) {
                    if ($entryProjectIds === []) {
                        $q->whereRaw('0 = 1');
                    } else {
                        $q->whereIn('project_id', $entryProjectIds);
                    }
                }
                $q->with('project');
            },
        ]);

        $query->orderByDesc('week_start_date');

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);
        $paginator = $query->paginate($perPage);

        // Hours / OT on this page are classified against each employee's
        // calendar-month commitment, the same rule payroll pays on — a
        // week only shows overtime once that month's required hours are
        // filled. Scoped to the page, so it stays a bounded number of
        // employee-month classifications.
        $this->timesheets->attachClassifiedHours($paginator->getCollection(), $hoursProjectIds);

        return $this->paginated($paginator, TimesheetResource::class);
    }

    /**
     * POST /api/v1/timesheets
     *
     * Body: { week_start_date: 'YYYY-MM-DD', employee_id?: 'uuid' }
     *
     * `week_start_date` is any day the caller wants to log, not necessarily a
     * Sunday: the service resolves it to the segment that owns it (a week
     * clipped to a calendar month), so 2026-09-03 returns the 1–5 Sep sheet
     * rather than the 30 Aug one. The field keeps its name for compatibility
     * with clients that still post a week start — those keep working, since a
     * Sunday resolves to the segment beginning on it.
     *
     * Idempotent — calling twice for any day of the same segment returns the
     * same timesheet. Engineers create their own; admins/managers can
     * create on behalf of any employee they're allowed to view.
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'week_start_date' => ['required', 'date'],
            'employee_id' => ['nullable', 'uuid', 'exists:employees,id'],
        ]);

        $user = $request->user();
        // `employee_id` is nullable in the validation rules, so Laravel
        // omits the key entirely when the caller doesn't send it. Use
        // null-coalesce before indexing — direct `$data['employee_id']`
        // triggers a PHP 8.x "Undefined array key" warning that surfaces
        // as a 500 via the exception handler.
        $targetEmployeeId = $data['employee_id'] ?? null;
        $employee = $user->isUser()
            ? $user->employee
            : ($targetEmployeeId ? Employee::findOrFail($targetEmployeeId) : $user->employee);

        if (! $employee) {
            return $this->error(
                code: 'EMPLOYEE_NOT_PROVISIONED',
                message: 'Cannot create a timesheet — no employee record is linked to your account.',
                status: 422,
            );
        }

        $requestedDay = Carbon::parse($data['week_start_date']);
        $timesheet = $this->timesheets->createOrGetForWeek($employee, $requestedDay);
        $this->authorize('view', $timesheet);

        $timesheet->load([
            'employee',
            'entries.project.client',
            'entries.project.service',
            'entries.project.projectKind',
            'entries.taskAllocations.task.status',
            'entries.taskAllocations.task.project',
        ]);
        $this->timesheets->attachClassifiedHours($timesheet);

        return $this->success(
            data: new TimesheetResource($timesheet),
        );
    }

    /**
     * GET /api/v1/timesheets/{timesheet}
     *
     * Loads the timesheet with its entries grouped by project. The
     * frontend grid uses this for both view and edit.
     */
    public function show(Request $request, Timesheet $timesheet): JsonResponse
    {
        $this->authorize('view', $timesheet);

        $timesheet->load([
            'employee',
            'approver',
            'entries.project.client',
            'entries.project.service',
            'entries.project.projectKind',
            'entries.taskAllocations.task.status',
            'entries.taskAllocations.task.project',
        ]);

        $this->hideUnledEntriesForManager($request->user(), $timesheet);
        $this->timesheets->attachClassifiedHours($timesheet);

        return $this->success(
            data: new TimesheetResource($timesheet),
        );
    }

    /**
     * DELETE /api/v1/timesheets/{timesheet}
     *
     * Only `draft` timesheets can be deleted, by the owner or by an admin.
     */
    public function destroy(Timesheet $timesheet): JsonResponse
    {
        $this->authorize('delete', $timesheet);

        $timesheet->delete();

        return $this->success(data: null, message: 'Timesheet deleted.');
    }

    /**
     * POST /api/v1/timesheets/{timesheet}/submit
     *
     * Body: { through_date?: 'YYYY-MM-DD' }
     *
     * `through_date` is the cut-off — days up to and including it lock,
     * days after it stay editable. Omitted means the whole week, which is
     * what this endpoint did before partial submit.
     */
    public function submit(SubmitTimesheetRequest $request, Timesheet $timesheet): JsonResponse
    {
        $through = $request->validated('through_date');

        try {
            // The actor is passed so a manager submitting their own week is
            // left out of the "please review this" fan-out.
            $timesheet = $this->timesheets->submit(
                $timesheet,
                $through ? Carbon::parse($through) : null,
                $request->user(),
            );
        } catch (DomainException $e) {
            return $this->error(code: 'CANNOT_SUBMIT', message: $e->getMessage(), status: 422);
        }

        $this->timesheets->attachClassifiedHours($timesheet);

        return $this->success(
            data: new TimesheetResource($timesheet),
            message: 'Timesheet submitted for approval.',
        );
    }

    /**
     * POST /api/v1/timesheets/{timesheet}/reopen
     *
     * Body: { from_date: 'YYYY-MM-DD', reason: string }
     *
     * Walks the lock back so the engineer can correct a day that was
     * submitted or approved by mistake. Reviewer-only, and never on your
     * own sheet — see TimesheetPolicy::reopen.
     */
    public function reopen(ReopenTimesheetRequest $request, Timesheet $timesheet): JsonResponse
    {
        try {
            $timesheet = $this->timesheets->reopen(
                $timesheet,
                $request->user(),
                Carbon::parse($request->validated('from_date')),
                $request->validated('reason'),
            );
        } catch (DomainException $e) {
            return $this->error(code: 'CANNOT_REOPEN', message: $e->getMessage(), status: 422);
        }

        $this->timesheets->attachClassifiedHours($timesheet);

        return $this->success(
            data: new TimesheetResource($timesheet),
            message: 'Timesheet reopened.',
        );
    }

    /**
     * POST /api/v1/timesheets/{timesheet}/approve
     */
    public function approve(Request $request, Timesheet $timesheet): JsonResponse
    {
        $this->authorize('approve', $timesheet);

        try {
            $timesheet = $this->timesheets->approve($timesheet, $request->user());
        } catch (DomainException $e) {
            return $this->error(code: 'CANNOT_APPROVE', message: $e->getMessage(), status: 422);
        }

        $this->timesheets->attachClassifiedHours($timesheet);

        return $this->success(
            data: new TimesheetResource($timesheet),
            message: 'Timesheet approved.',
        );
    }

    /**
     * POST /api/v1/timesheets/{timesheet}/reject
     */
    public function reject(RejectTimesheetRequest $request, Timesheet $timesheet): JsonResponse
    {
        try {
            $timesheet = $this->timesheets->reject(
                $timesheet,
                $request->user(),
                $request->validated('reason'),
            );
        } catch (DomainException $e) {
            return $this->error(code: 'CANNOT_REJECT', message: $e->getMessage(), status: 422);
        }

        $this->timesheets->attachClassifiedHours($timesheet);

        return $this->success(
            data: new TimesheetResource($timesheet),
            message: 'Timesheet rejected and sent back to the engineer.',
        );
    }

    /**
     * GET /api/v1/timesheets/summary/{year}/{month}
     *
     * Aggregated rows for the monthly summary report. Admins see every
     * approved (project, employee) row; managers see only hours on
     * projects they lead, for engineers staffed on those projects.
     * Engineers are forbidden.
     */
    public function summary(int $year, int $month): JsonResponse
    {
        $this->authorize('viewAny', Timesheet::class);

        $user = auth()->user();
        if ($user->isUser()) {
            return $this->error(
                code: 'FORBIDDEN',
                message: 'Engineers cannot view the cross-employee summary.',
                status: 403,
            );
        }

        [$employeeIds, $projectIds] = $this->managerMonthlySummaryScope($user);

        $rows = $this->timesheets->monthlySummary($year, $month, $employeeIds, $projectIds);

        return $this->success(data: $rows);
    }

    /**
     * Employee-id set a manager is allowed to see across timesheet
     * surfaces (list + summary + exports). Union of:
     *   - the manager's own employee row
     *   - engineers on projects they lead (the `project_manager` pivot)
     *
     * @return array<int, string>
     */
    private function managerScopedEmployeeIds(User $user): array
    {
        return $this->managerScope->scopedEmployeeIds($user);
    }

    /**
     * Employee + project filters for the monthly summary and its Excel/PDF
     * exports. Admins get `[null, null]` (unscoped). Managers get roster
     * reach plus the projects they lead so hours on other PMs' work never
     * leak into the report. The three call sites must stay identical.
     *
     * @return array{0: array<int, string>|null, 1: array<int, string>|null}
     */
    private function managerMonthlySummaryScope(User $user): array
    {
        if (! $user->isManager()) {
            return [null, null];
        }

        return [
            $this->managerScopedEmployeeIds($user),
            $this->managerScope->managedProjectIds($user),
        ];
    }

    /**
     * On the review grid a manager only sees rows for projects they lead.
     * Their own timesheet (My timesheets / opening their week) keeps every
     * entry — they log time on projects they belong to as well as lead.
     */
    private function hideUnledEntriesForManager(?User $user, Timesheet $timesheet): void
    {
        if (! $user?->isManager()) {
            return;
        }
        if ($user->employee?->id === $timesheet->employee_id) {
            return;
        }

        $managedProjectIds = $this->managerScope->managedProjectIds($user);
        $timesheet->setRelation(
            'entries',
            $timesheet->entries
                ->filter(fn ($entry) => is_string($entry->project_id)
                    && in_array($entry->project_id, $managedProjectIds, true))
                ->values(),
        );
    }

    /**
     * GET /api/v1/timesheets/{timesheet}/salary
     *
     * Weekly salary preview — regular + OT pay derived from the
     * timesheet's stored hours and the employee's hourly rate.
     * Literal admins only: Time Tracking shows hours, not money.
     */
    public function salary(Timesheet $timesheet): JsonResponse
    {
        $this->authorize('viewSalary', $timesheet);

        $timesheet->loadMissing('employee');

        return $this->success(
            data: $this->timesheets->weeklySalary($timesheet),
        );
    }

    /**
     * GET /api/v1/timesheets/summary/{year}/{month}/salaries
     *
     * Per-employee monthly payroll preview. Sums approved hours and
     * applies overtime_multiplier × hourly_rate. Literal admins only —
     * managers lost this along with the rest of the money in this module.
     */
    public function monthlySalaries(int $year, int $month): JsonResponse
    {
        $this->authorize('viewAnySalary', Timesheet::class);

        $rows = $this->timesheets->monthlySalaries($year, $month);

        return $this->success(data: $rows);
    }

    /**
     * GET /api/v1/timesheets/my-projects
     *
     * Convenience endpoint for the grid: returns the projects the
     * authenticated engineer is assigned to. Used to populate the
     * "add project row" dropdown.
     */
    public function myProjects(Request $request): JsonResponse
    {
        $employee = $request->user()?->employee;

        if (! $employee) {
            return $this->success(data: []);
        }

        // "Active" projects only — i.e. those on a non-terminal status
        // (the new FK equivalent of the old `status = 'active'`).
        $projects = $employee->projects()
            ->whereHas('projectStatus', fn ($q) => $q->where('is_terminal', false))
            ->with('projectStatus')
            ->orderBy('projects.code')
            ->get();

        // Hydrate the over-budget flags so the grid can tint a project
        // row red the moment its team total crosses the estimate.
        $this->hoursBudget->hydrate($projects);

        return $this->success(
            data: ProjectResource::collection($projects),
        );
    }

    /**
     * GET /api/v1/timesheets/export/excel/{year}/{month}
     *
     * Streams an .xlsx download matching the customer's existing
     * `25-08 Time Sheets Summary.xlsx` layout. Admins / managers only —
     * engineers don't get access to the cross-employee export. Managers
     * see only engineers on projects they lead plus themselves.
     *
     * Gated by both `feature:time_tracking` and `feature:reports` so
     * an admin can keep timesheets running while turning off reports.
     */
    public function exportExcel(int $year, int $month): Response
    {
        $this->authorize('viewAny', Timesheet::class);

        $user = auth()->user();
        if ($user->isUser()) {
            abort(403, 'Engineers cannot export the cross-employee summary.');
        }

        [$employeeIds, $projectIds] = $this->managerMonthlySummaryScope($user);

        $filename = sprintf('timesheets-%04d-%02d.xlsx', $year, $month);

        return Excel::download(
            new MonthlyTimesheetExport($year, $month, $this->timesheets, $employeeIds, $projectIds),
            $filename,
        );
    }

    /**
     * GET /api/v1/timesheets/export/pdf/{year}/{month}
     *
     * Renders the same monthly summary as a printable A4 landscape PDF.
     * Managers see only engineers on projects they lead plus themselves.
     */
    public function exportPdf(int $year, int $month): Response
    {
        $this->authorize('viewAny', Timesheet::class);

        $user = auth()->user();
        if ($user->isUser()) {
            abort(403, 'Engineers cannot export the cross-employee summary.');
        }

        [$employeeIds, $projectIds] = $this->managerMonthlySummaryScope($user);

        $rows = $this->timesheets->monthlySummary($year, $month, $employeeIds, $projectIds);
        $rowsByProject = $rows->groupBy('project_id');
        $employees = $rows->pluck('employee_name')->unique()->sort()->values()->all();

        $html = View::make('exports.monthly-timesheet', [
            'year' => $year,
            'month' => $month,
            'rowsByProject' => $rowsByProject,
            'employees' => $employees,
            'totalHours' => (float) $rows->sum('total_hours'),
            'totalOvertime' => (float) $rows->sum('total_overtime'),
        ])->render();

        // mPDF is used (instead of DomPDF) because monthly summaries may
        // contain Arabic client / project / employee names — mPDF has
        // native RTL + Arabic shaping support out of the box.
        $tempDir = storage_path('app/mpdf');
        if (! is_dir($tempDir)) {
            mkdir($tempDir, 0775, true);
        }

        $mpdf = new Mpdf([
            'mode' => 'utf-8',
            'format' => 'A4-L',
            'orientation' => 'L',
            'margin_left' => 10,
            'margin_right' => 10,
            'margin_top' => 15,
            'margin_bottom' => 15,
            'autoScriptToLang' => true,
            'autoLangToFont' => true,
            'default_font' => 'dejavusans',
            'tempDir' => $tempDir,
        ]);

        $mpdf->SetTitle(sprintf('Timesheet Summary %04d-%02d', $year, $month));
        $mpdf->WriteHTML($html);

        $filename = sprintf('timesheets-%04d-%02d.pdf', $year, $month);

        return new Response(
            $mpdf->Output($filename, Destination::STRING_RETURN),
            200,
            [
                'Content-Type' => 'application/pdf',
                'Content-Disposition' => 'attachment; filename="'.$filename.'"',
            ],
        );
    }
}
