<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Leave\BulkAllocateLeaveBalancesRequest;
use App\Http\Requests\Leave\StoreLeaveBalanceRequest;
use App\Http\Requests\Leave\UpdateLeaveBalanceRequest;
use App\Http\Resources\EmployeeLeaveBalanceResource;
use App\Http\Resources\LeaveBalanceAdjustmentResource;
use App\Models\Employee;
use App\Models\EmployeeLeaveBalance;
use App\Models\User;
use App\Services\EmployeeService;
use App\Services\LeaveBalanceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Admin balance management: browse, allocate, adjust (audited), bulk
 * yearly allocation, and the per-balance adjustment history. Routes sit
 * behind role:admin; the policy backs it up.
 */
class LeaveBalanceController extends Controller
{
    public function __construct(
        private readonly LeaveBalanceService $balances,
        private readonly EmployeeService $employees,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', EmployeeLeaveBalance::class);

        $request->validate([
            'year' => ['sometimes', 'integer', 'min:2000', 'max:2100'],
            'leave_type_id' => ['sometimes', 'uuid'],
            'employee_id' => ['sometimes', 'uuid'],
            'department' => ['sometimes', 'string', 'max:64'],
            'search' => ['sometimes', 'nullable', 'string', 'max:128'],
        ]);

        $query = EmployeeLeaveBalance::query()
            ->with(['employee', 'leaveType'])
            ->forYear((int) $request->input('year', now()->year))
            ->when($request->filled('leave_type_id'), fn ($q) => $q->where('leave_type_id', $request->input('leave_type_id')))
            ->when($request->filled('employee_id'), fn ($q) => $q->where('employee_id', $request->input('employee_id')))
            ->when($request->filled('department'), fn ($q) => $q->whereHas('employee', fn ($e) => $e->where('department', $request->input('department'))))
            ->when($request->filled('search'), fn ($q) => $q->whereHas('employee', fn ($e) => $e->search($request->input('search'))))
            // Stable, human-friendly ordering: employee name, then type.
            ->orderBy(
                Employee::select('full_name_en')->whereColumn('employees.id', 'employee_leave_balances.employee_id')
            );

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);

        return $this->paginated($query->paginate($perPage), EmployeeLeaveBalanceResource::class);
    }

    /** All of one employee's balance rows for a year (admin drawer). */
    public function employeeBalances(Request $request, Employee $employee): JsonResponse
    {
        $this->authorize('viewAny', EmployeeLeaveBalance::class);

        $request->validate([
            'year' => ['sometimes', 'integer', 'min:2000', 'max:2100'],
        ]);

        $balances = EmployeeLeaveBalance::query()
            ->with('leaveType')
            ->where('employee_id', $employee->id)
            ->when($request->filled('year'), fn ($q) => $q->forYear((int) $request->input('year')))
            ->orderByDesc('year')
            ->get();

        // Bounded by (leave types × years for one employee) — small by
        // construction, so no pagination.
        return $this->success(data: EmployeeLeaveBalanceResource::collection($balances));
    }

    /**
     * Create one allocation for a login (users table). Provisions a
     * minimal employee row when the account has none yet — accountants
     * are logins first, and leave balances are stored on employees.
     */
    public function storeForUser(StoreLeaveBalanceRequest $request, User $user): JsonResponse
    {
        $employee = $this->employees->ensureEmployeeForUser($user);

        return $this->store($request, $employee);
    }

    /** Create one (employee, type, year) allocation. */
    public function store(StoreLeaveBalanceRequest $request, Employee $employee): JsonResponse
    {
        $validated = $request->validated();

        $exists = EmployeeLeaveBalance::query()
            ->where('employee_id', $employee->id)
            ->where('leave_type_id', $validated['leave_type_id'])
            ->where('year', $validated['year'])
            ->exists();

        if ($exists) {
            return $this->error(
                code: 'BALANCE_EXISTS',
                message: 'A balance for this employee, leave type and year already exists — edit it instead.',
                status: 422,
            );
        }

        $balance = $this->balances->getOrCreate($employee->id, $validated['leave_type_id'], (int) $validated['year']);

        $balance = $this->balances->adjust(
            $balance,
            [
                'allocated_days' => (float) $validated['allocated_days'],
                'carried_forward_days' => (float) ($validated['carried_forward_days'] ?? 0),
                'adjustment_days' => (float) ($validated['adjustment_days'] ?? 0),
            ],
            'Initial allocation.',
            $request->user(),
        );

        return $this->created(
            data: new EmployeeLeaveBalanceResource($balance),
            message: 'Leave balance allocated.',
        );
    }

    /** Manual edit — reason mandatory, audited, employee notified. */
    public function update(UpdateLeaveBalanceRequest $request, EmployeeLeaveBalance $balance): JsonResponse
    {
        $validated = $request->validated();

        $updated = $this->balances->adjust(
            $balance,
            array_intersect_key($validated, array_flip(['allocated_days', 'carried_forward_days', 'adjustment_days'])),
            $validated['reason'],
            $request->user(),
        );

        return $this->success(
            data: new EmployeeLeaveBalanceResource($updated),
            message: 'Leave balance updated.',
        );
    }

    /** Idempotent yearly allocation run for every active employee. */
    public function bulkAllocate(BulkAllocateLeaveBalancesRequest $request): JsonResponse
    {
        $validated = $request->validated();

        $created = $this->balances->bulkAllocate(
            (int) $validated['year'],
            $validated['leave_type_id'] ?? null,
            $request->user(),
            $validated['roles'] ?? [],
            $validated['employee_ids'] ?? [],
            array_key_exists('allocated_days', $validated) && $validated['allocated_days'] !== null
                ? (float) $validated['allocated_days']
                : null,
            (float) ($validated['carried_forward_days'] ?? 0),
            (float) ($validated['adjustment_days'] ?? 0),
            $validated['user_ids'] ?? [],
        );

        return $this->success(
            data: ['created' => $created],
            message: $created > 0
                ? sprintf('%d balance row(s) allocated.', $created)
                : 'Nothing to allocate — every active employee already has a balance.',
        );
    }

    /** Immutable audit history for one balance row. */
    public function adjustments(Request $request, EmployeeLeaveBalance $balance): JsonResponse
    {
        $this->authorize('viewAdjustments', $balance);

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);

        $paginator = $balance->adjustments()
            ->with('actor')
            ->latest('created_at')
            ->paginate($perPage);

        return $this->paginated($paginator, LeaveBalanceAdjustmentResource::class);
    }
}
