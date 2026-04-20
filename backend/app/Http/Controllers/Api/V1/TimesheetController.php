<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\TimesheetStatus;
use App\Exports\MonthlyTimesheetExport;
use App\Http\Controllers\Controller;
use App\Http\Requests\Timesheet\RejectTimesheetRequest;
use App\Http\Resources\ProjectResource;
use App\Http\Resources\TimesheetResource;
use App\Models\Employee;
use App\Models\Timesheet;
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
    ) {
    }

    /**
     * GET /api/v1/timesheets
     *
     * Engineers see only their own timesheets — even if they hit the
     * endpoint with `?employee_id=` for someone else, the policy
     * enforces it. Admins/managers can filter freely.
     */
    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Timesheet::class);

        $user = $request->user();
        $query = Timesheet::query()->with(['employee', 'approver', 'entries.project']);

        // Engineers are forced to their own timesheets, full stop.
        if ($user->isUser()) {
            $employee = $user->employee;
            if (! $employee) {
                return $this->success(data: [], meta: [
                    'page' => 1, 'per_page' => 25, 'total' => 0, 'last_page' => 1,
                ]);
            }
            $query->where('employee_id', $employee->id);
        } else {
            // Managers + admins can filter by employee.
            if ($request->filled('employee_id')) {
                $query->where('employee_id', $request->string('employee_id'));
            }

            // Managers see only their direct reports' timesheets unless
            // an admin is browsing.
            if ($user->isManager() && ! $user->isAdmin()) {
                $reportIds = $user->employee?->directReports()->pluck('id') ?? collect();
                $reportIds->push($user->employee?->id);
                $query->whereIn('employee_id', $reportIds->filter()->all());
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

        $query->orderByDesc('week_start_date');

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);
        $paginator = $query->paginate($perPage);

        return $this->paginated($paginator, TimesheetResource::class);
    }

    /**
     * POST /api/v1/timesheets
     *
     * Body: { week_start_date: 'YYYY-MM-DD', employee_id?: 'uuid' }
     *
     * Idempotent — calling twice for the same week returns the same
     * timesheet. Engineers create their own; admins/managers can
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

        $weekStart = Carbon::parse($data['week_start_date']);
        $timesheet = $this->timesheets->createOrGetForWeek($employee, $weekStart);
        $this->authorize('view', $timesheet);

        return $this->success(
            data: new TimesheetResource($timesheet->load([
                'employee',
                'entries.project.client',
                'entries.project.service',
                'entries.project.projectKind',
            ])),
        );
    }

    /**
     * GET /api/v1/timesheets/{timesheet}
     *
     * Loads the timesheet with its entries grouped by project. The
     * frontend grid uses this for both view and edit.
     */
    public function show(Timesheet $timesheet): JsonResponse
    {
        $this->authorize('view', $timesheet);

        $timesheet->load([
            'employee',
            'approver',
            'entries.project.client',
            'entries.project.service',
            'entries.project.projectKind',
        ]);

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
     */
    public function submit(Timesheet $timesheet): JsonResponse
    {
        $this->authorize('submit', $timesheet);

        try {
            $timesheet = $this->timesheets->submit($timesheet);
        } catch (DomainException $e) {
            return $this->error(code: 'CANNOT_SUBMIT', message: $e->getMessage(), status: 422);
        }

        return $this->success(
            data: new TimesheetResource($timesheet),
            message: 'Timesheet submitted for approval.',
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

        return $this->success(
            data: new TimesheetResource($timesheet),
            message: 'Timesheet rejected and sent back to the engineer.',
        );
    }

    /**
     * GET /api/v1/timesheets/summary/{year}/{month}
     *
     * Aggregated rows for the monthly summary report. Admins/managers only.
     */
    public function summary(int $year, int $month): JsonResponse
    {
        $this->authorize('viewAny', Timesheet::class);

        if (auth()->user()->isUser()) {
            return $this->error(
                code: 'FORBIDDEN',
                message: 'Engineers cannot view the cross-employee summary.',
                status: 403,
            );
        }

        $rows = $this->timesheets->monthlySummary($year, $month);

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

        $projects = $employee->projects()
            ->where('projects.status', 'active')
            ->orderBy('projects.code')
            ->get();

        return $this->success(
            data: ProjectResource::collection($projects),
        );
    }

    /**
     * GET /api/v1/timesheets/export/excel/{year}/{month}
     *
     * Streams an .xlsx download matching the customer's existing
     * `25-08 Time Sheets Summary.xlsx` layout. Admins / managers only —
     * engineers don't get access to the cross-employee export.
     *
     * Gated by both `feature:time_tracking` and `feature:reports` so
     * an admin can keep timesheets running while turning off reports.
     */
    public function exportExcel(int $year, int $month): Response
    {
        $this->authorize('viewAny', Timesheet::class);

        if (auth()->user()->isUser()) {
            abort(403, 'Engineers cannot export the cross-employee summary.');
        }

        $filename = sprintf('timesheets-%04d-%02d.xlsx', $year, $month);

        return Excel::download(
            new MonthlyTimesheetExport($year, $month, $this->timesheets),
            $filename,
        );
    }

    /**
     * GET /api/v1/timesheets/export/pdf/{year}/{month}
     *
     * Renders the same monthly summary as a printable A4 landscape PDF.
     */
    public function exportPdf(int $year, int $month): Response
    {
        $this->authorize('viewAny', Timesheet::class);

        if (auth()->user()->isUser()) {
            abort(403, 'Engineers cannot export the cross-employee summary.');
        }

        $rows = $this->timesheets->monthlySummary($year, $month);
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
