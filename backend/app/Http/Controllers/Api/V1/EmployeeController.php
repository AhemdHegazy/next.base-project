<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Employee\StoreEmployeeRequest;
use App\Http\Requests\Employee\UpdateEmployeeRequest;
use App\Http\Requests\Employee\UploadIdImageRequest;
use App\Http\Resources\EmployeeOptionResource;
use App\Http\Resources\EmployeeResource;
use App\Http\Resources\ProjectResource;
use App\Http\Resources\TimesheetResource;
use App\Models\Employee;
use App\Models\Timesheet;
use App\Services\EmployeeService;
use App\Services\TimesheetService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

/**
 * Employee Management — Phase 1.
 *
 * Thin controller: receives a FormRequest, calls the service, returns
 * a Resource. All authorization goes through `EmployeePolicy`. The
 * route group is gated by `feature:employees` so the whole module can
 * be turned off from the admin settings page.
 */
class EmployeeController extends Controller
{
    public function __construct(
        private readonly EmployeeService $employees,
        private readonly TimesheetService $timesheets,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Employee::class);

        $paginator = $this->employees->list($request->only([
            'search', 'department', 'status', 'employment_type', 'role',
            'sort', 'direction', 'per_page',
        ]), $request->user());

        return $this->paginated($paginator, EmployeeResource::class);
    }

    /**
     * GET /api/v1/employees/options — picker list for the project form.
     *
     * Unscoped on purpose: a manager staffs a project from the whole
     * firm, so narrowing this to their direct reports (what `index`
     * does) would hand them an empty engineer dropdown. The trade is
     * paid for by the response shape — `EmployeeOptionResource` is name
     * + code only — and by the `role:admin,manager` route middleware.
     * Engineers never reach it.
     *
     * Accepts either a single `role` or a `roles[]` array — the project
     * roster picker asks for engineers and managers in one call. `roles`
     * wins when both are supplied.
     *
     * Must be registered BEFORE the `apiResource` route in api.php so
     * `/employees/options` isn't matched against `{employee}`.
     */
    public function options(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'role' => ['nullable', 'string', 'in:user,manager,admin,accountant'],
            'roles' => ['nullable', 'array'],
            'roles.*' => ['string', 'in:user,manager,admin,accountant'],
            'status' => ['nullable', 'string', 'in:active,inactive,terminated'],
            'search' => ['nullable', 'string', 'max:255'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:200'],
        ]);

        return $this->paginated(
            $this->employees->options($filters),
            EmployeeOptionResource::class,
        );
    }

    /**
     * GET /api/v1/employees/me — the authenticated user's own employee record.
     *
     * Used by the engineer self-service profile page. Available to every
     * role: admins, managers, and engineers can all view their own row.
     * Returns 404 if the user account hasn't been linked to an employee
     * record yet (HR can fix this from the admin Employees page).
     *
     * Must be registered BEFORE the `apiResource` route in api.php so
     * `/employees/me` doesn't get matched against `{employee}`.
     */
    public function me(Request $request): JsonResponse
    {
        $employee = $request->user()?->employee;

        if (! $employee) {
            return $this->error(
                code: 'EMPLOYEE_NOT_PROVISIONED',
                message: 'Your user account is not linked to an employee record. Ask HR to provision one.',
                status: 404,
            );
        }

        $employee->load(['user', 'manager', 'position']);

        return $this->success(
            data: new EmployeeResource($employee),
        );
    }

    public function store(StoreEmployeeRequest $request): JsonResponse
    {
        $data = $request->validated();
        $accountData = $data['account'] ?? null;
        unset($data['account']);

        $employee = $this->employees->createEmployee($data, $accountData);

        return $this->created(
            data: new EmployeeResource($employee),
            message: 'Employee created successfully.',
        );
    }

    public function show(Employee $employee): JsonResponse
    {
        $this->authorize('view', $employee);

        $employee->load(['user', 'manager', 'directReports', 'position']);

        return $this->success(
            data: new EmployeeResource($employee),
        );
    }

    public function update(UpdateEmployeeRequest $request, Employee $employee): JsonResponse
    {
        $employee = $this->employees->updateEmployee($employee, $request->validated());

        return $this->success(
            data: new EmployeeResource($employee),
            message: 'Employee updated successfully.',
        );
    }

    public function destroy(Employee $employee): JsonResponse
    {
        $this->authorize('delete', $employee);

        $employee->delete();

        return $this->success(
            data: null,
            message: 'Employee deleted successfully.',
        );
    }

    public function toggleStatus(Employee $employee): JsonResponse
    {
        $this->authorize('toggleStatus', $employee);

        $employee = $this->employees->toggleStatus($employee);

        return $this->success(
            data: new EmployeeResource($employee),
            message: "Employee marked as {$employee->status?->value}.",
        );
    }

    public function createAccount(Request $request, Employee $employee): JsonResponse
    {
        $this->authorize('createAccount', $employee);

        $data = $request->validate([
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'role' => ['required', 'in:user,manager,admin'],
            'password' => ['nullable', 'string', 'min:8', 'max:128'],
        ]);

        $employee = $this->employees->createAccountForEmployee($employee, $data);

        return $this->created(
            data: new EmployeeResource($employee),
            message: 'User account provisioned for employee.',
        );
    }

    /**
     * POST /api/v1/employees/{employee}/avatar
     *
     * Upload or replace an employee's profile picture. Multipart body
     * with a single `image` field. Stored on the `public` disk under
     * `avatars/` and served via `Storage::url()` — `storage:link` must
     * have been run once. Replacing an existing avatar deletes the
     * previous file so we don't accumulate orphaned uploads.
     *
     * Mirrors `ProjectController::uploadImage` — same shape, same
     * validation, different directory and column.
     */
    public function uploadAvatar(Request $request, Employee $employee): JsonResponse
    {
        $this->authorize('update', $employee);

        $request->validate([
            'image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:4096'],
        ]);

        $oldPath = $employee->avatar_path;
        $newPath = $request->file('image')->store('avatars', 'public');

        $employee->update(['avatar_path' => $newPath]);

        if ($oldPath && $oldPath !== $newPath) {
            Storage::disk('public')->delete($oldPath);
        }

        $employee->load(['user', 'manager', 'position']);

        return $this->success(
            data: new EmployeeResource($employee),
            message: 'Avatar uploaded successfully.',
        );
    }

    /**
     * DELETE /api/v1/employees/{employee}/avatar
     *
     * Clears the avatar and deletes the underlying file.
     */
    public function deleteAvatar(Employee $employee): JsonResponse
    {
        $this->authorize('update', $employee);

        if ($employee->avatar_path) {
            Storage::disk('public')->delete($employee->avatar_path);
            $employee->update(['avatar_path' => null]);
        }

        $employee->load(['user', 'manager', 'position']);

        return $this->success(
            data: new EmployeeResource($employee),
            message: 'Avatar removed.',
        );
    }

    /**
     * POST /api/v1/employees/{employee}/id-image
     *
     * Upload or replace a national-ID card image (FEAT-001). Multipart body
     * with `side` (front|back) + `image`. Mirrors `uploadAvatar`: stored on
     * the `public` disk under `employee-ids/`, replacing (and deleting) the
     * previous file for that side so no orphans accumulate.
     */
    public function uploadIdImage(UploadIdImageRequest $request, Employee $employee): JsonResponse
    {
        $column = $request->validated()['side'] === 'front' ? 'id_front_path' : 'id_back_path';

        $oldPath = $employee->{$column};
        $newPath = $request->file('image')->store('employee-ids', 'public');

        $employee->update([$column => $newPath]);

        if ($oldPath && $oldPath !== $newPath) {
            Storage::disk('public')->delete($oldPath);
        }

        $employee->load(['user', 'manager', 'position']);

        return $this->success(
            data: new EmployeeResource($employee),
            message: 'ID image uploaded successfully.',
        );
    }

    /**
     * DELETE /api/v1/employees/{employee}/id-image
     *
     * Clears one ID card image (`side` = front|back) and deletes the file.
     */
    public function deleteIdImage(Request $request, Employee $employee): JsonResponse
    {
        $this->authorize('update', $employee);

        $side = $request->validate(['side' => ['required', 'in:front,back']])['side'];
        $column = $side === 'front' ? 'id_front_path' : 'id_back_path';

        if ($employee->{$column}) {
            Storage::disk('public')->delete($employee->{$column});
            $employee->update([$column => null]);
        }

        $employee->load(['user', 'manager', 'position']);

        return $this->success(
            data: new EmployeeResource($employee),
            message: 'ID image removed.',
        );
    }

    /**
     * GET /api/v1/employees/{employee}/projects
     *
     * Projects this employee is currently assigned to via the
     * `project_employee` pivot. Used by the Projects tab on the
     * employee detail page.
     *
     * Eager-loads client / service / projectKind so the frontend gets
     * the same nested summaries it would from `/projects`.
     */
    public function projects(Request $request, Employee $employee): JsonResponse
    {
        $this->authorize('view', $employee);

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);

        $paginator = $employee->projects()
            ->with(['client', 'service', 'projectKind', 'projectStatus'])
            ->orderBy('projects.code')
            ->paginate($perPage);

        return $this->paginated($paginator, ProjectResource::class);
    }

    /**
     * GET /api/v1/employees/{employee}/timesheets
     *
     * Weekly timesheets owned by this employee, newest first. Used by
     * the Timesheets tab on the employee detail page. Optional `year`
     * and `status` filters match the Phase 2 timesheet list endpoint.
     */
    public function timesheets(Request $request, Employee $employee): JsonResponse
    {
        $this->authorize('view', $employee);

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);

        $query = Timesheet::query()
            ->where('employee_id', $employee->id)
            ->with(['employee', 'approver']);

        if ($year = $request->input('year')) {
            $query->where('year', (int) $year);
        }

        if ($status = $request->input('status')) {
            $query->where('status', $status);
        }

        $paginator = $query
            ->orderByDesc('week_start_date')
            ->paginate($perPage);

        // Hours / OT per week come from the monthly commitment split, so
        // this tab agrees with the timesheet list and with payroll.
        $this->timesheets->attachClassifiedHours($paginator->getCollection());

        return $this->paginated($paginator, TimesheetResource::class);
    }
}
