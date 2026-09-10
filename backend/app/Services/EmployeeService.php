<?php

namespace App\Services;

use App\Enums\EmployeeStatus;
use App\Models\Employee;
use App\Models\EmployeeType;
use App\Models\User;
use App\Services\AccountantScopeService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * Business logic for the Employee module.
 *
 * Controllers stay thin — they hand a validated array to one of these
 * methods and let the service own the transaction, the user-account
 * provisioning, and the employee_code generation.
 */
class EmployeeService
{
    public function __construct(
        private readonly ManagerScopeService $managerScope,
        private readonly AccountantScopeService $accountantScope,
        private readonly EmployeeTypeSyncService $employeeTypes,
    ) {
    }

    /**
     * Paginated, filtered employee list. Used by `EmployeeController@index`.
     *
     * When `$actor` is a manager the result is force-narrowed to the
     * employees within their reach (own row + direct reports + members of
     * projects they manage) via `ManagerScopeService` — the same definition
     * timesheets, tasks, and reporting already use. Admins are unrestricted.
     * A manager whose scope is empty sees no rows rather than the whole
     * company (defensive empty-set, never "no filter = everything").
     *
     * @param  array{search?: string, department?: string, status?: string, employment_type?: string, role?: string, sort?: string, direction?: string, per_page?: int}  $filters
     */
    public function list(array $filters = [], ?User $actor = null): LengthAwarePaginator
    {
        $query = Employee::query()
            ->with(['user', 'manager', 'position', 'employeeType']);

        // Managers are scoped to ManagerScopeService reach (own row + members
        // of projects they lead) — matching EmployeePolicy::view(), so the
        // list and detail endpoints agree.
        if ($actor && ! $actor->isAdmin() && $actor->isManager()) {
            $query->whereIn('id', $this->managerScope->scopedEmployeeIds($actor));
        } elseif ($actor && $actor->isAccountant()) {
            $query->whereIn('id', $this->accountantScope->scopedEmployeeIds($actor));
        }

        $query->when($filters['search'] ?? null, fn (Builder $q, $term) => $q->search($term));
        $query->when($filters['department'] ?? null, fn (Builder $q, $dept) => $q->inDepartment($dept));
        $query->when($filters['status'] ?? null, fn (Builder $q, $status) => $q->where('status', $status));
        $query->when($filters['employment_type'] ?? null, fn (Builder $q, $type) => $q->where('employment_type', $type));

        // Filter by linked user role (e.g. ?role=manager populates the
        // project-form's "Project manager" dropdown). Requires the
        // employee to have a linked user account — engineers without a
        // login can't be assigned.
        $query->when(
            $filters['role'] ?? null,
            fn (Builder $q, string $role) => $q->whereHas(
                'user',
                fn (Builder $u) => $u->where('users.role', $role),
            ),
        );

        $allowedSorts = ['employee_code', 'full_name_en', 'department', 'hire_date', 'created_at', 'status'];
        $sort = in_array($filters['sort'] ?? null, $allowedSorts, true) ? $filters['sort'] : 'created_at';
        $direction = strtolower($filters['direction'] ?? 'desc') === 'asc' ? 'asc' : 'desc';
        $query->orderBy($sort, $direction);

        $perPage = min(max((int) ($filters['per_page'] ?? 25), 1), 100);

        return $query->paginate($perPage);
    }

    /**
     * Unscoped employee list for picker dropdowns — see
     * `EmployeeController@options`.
     *
     * Deliberately takes no `$actor`: the project form's engineer and
     * project-manager pickers must offer the whole company to admins and
     * managers alike, because a PM staffs a project from anyone in the
     * firm, not just their own direct reports. The manager scope that
     * `list()` applies would leave them with an empty dropdown.
     *
     * Safe to leave unscoped only because the caller pairs it with
     * `EmployeeOptionResource` (name + code, no personal data) and the
     * route is limited to `role:admin,manager`. Keep both in place.
     *
     * `role`/`roles` are matched against the linked user account, so
     * employees with no login never appear — they can't be assigned work
     * anyway.
     *
     * @param  array{role?: string, roles?: array<int, string>, status?: string, search?: string, per_page?: int}  $filters
     */
    public function options(array $filters = []): LengthAwarePaginator
    {
        $query = Employee::query()->with('user');

        $query->when($filters['search'] ?? null, fn (Builder $q, $term) => $q->search($term));
        $query->when($filters['status'] ?? null, fn (Builder $q, $status) => $q->where('status', $status));

        // One code path for both spellings: `roles[]` is what the project
        // roster picker sends (engineers + managers in one call), `role`
        // is the older single-value form still used by the project-manager
        // and leave-balance pickers. `roles` wins when both are present.
        // An empty `roles[]` applies no role filter, same as omitting it.
        $roles = $filters['roles'] ?? (isset($filters['role']) ? [$filters['role']] : null);

        $query->when(
            $roles,
            fn (Builder $q, array $roles) => $q->whereHas(
                'user',
                fn (Builder $u) => $u->whereIn('users.role', $roles),
            ),
        );

        $query->orderBy('full_name_en');

        $perPage = min(max((int) ($filters['per_page'] ?? 100), 1), 200);

        return $query->paginate($perPage);
    }

    /**
     * Create an employee row, optionally provisioning a login at the
     * same time. Wrapped in a single DB transaction so a half-failed
     * create never leaves orphan rows.
     */
    public function createEmployee(array $data, ?array $accountData = null): Employee
    {
        return DB::transaction(function () use ($data, $accountData): Employee {
            $data = $this->employeeTypes->normalizePayload($data);
            $userId = null;

            if ($accountData !== null) {
                $user = $this->provisionUser($accountData);
                $userId = $user->id;
            }

            $employee = Employee::create([
                'user_id' => $userId,
                'employee_code' => $data['employee_code'] ?? $this->generateEmployeeCode(),
                'full_name_en' => $data['full_name_en'],
                'full_name_ar' => $data['full_name_ar'],
                'department' => $data['department'],
                'position_id' => $data['position_id'] ?? null,
                'employee_type_id' => $data['employee_type_id'],
                'employment_type' => $data['employment_type'],
                'hire_date' => $data['hire_date'],
                'graduation_date' => $data['graduation_date'] ?? null,
                'basic_salary' => $data['basic_salary'] ?? 0,
                'hourly_rate_piasters' => $data['hourly_rate_piasters'] ?? 0,
                'phone' => $data['phone'] ?? null,
                'address' => $data['address'] ?? null,
                'national_id' => $data['national_id'] ?? null,
                'status' => $data['status'] ?? EmployeeStatus::Active->value,
                'manager_id' => $data['manager_id'] ?? null,
                'notes' => $data['notes'] ?? null,
            ]);

            return $employee->fresh(['user', 'manager', 'position', 'employeeType']);
        });
    }

    /**
     * Create an employee row for an EXISTING user account — the reverse of
     * `createEmployee`'s account provisioning. Used when an admin creates a
     * user and opts to also create the linked employee in one step.
     *
     * The caller is responsible for the surrounding transaction (so the
     * user + employee create together or not at all) and for enforcing the
     * 1:1 link — `employees.user_id` is unique, so a duplicate throws.
     */
    public function createForUser(User $user, array $data): Employee
    {
        $data = $this->employeeTypes->normalizePayload($data);

        $employee = Employee::create([
            'user_id' => $user->id,
            'employee_code' => $data['employee_code'] ?? $this->generateEmployeeCode(),
            'full_name_en' => $data['full_name_en'],
            'full_name_ar' => $data['full_name_ar'],
            'department' => $data['department'],
            'position_id' => $data['position_id'] ?? null,
            'employee_type_id' => $data['employee_type_id'],
            'employment_type' => $data['employment_type'],
            'hire_date' => $data['hire_date'],
            'graduation_date' => $data['graduation_date'] ?? null,
            'basic_salary' => $data['basic_salary'] ?? 0,
            'hourly_rate_piasters' => $data['hourly_rate_piasters'] ?? 0,
            'phone' => $data['phone'] ?? $user->phone,
            'address' => $data['address'] ?? null,
            'national_id' => $data['national_id'] ?? null,
            'status' => $data['status'] ?? EmployeeStatus::Active->value,
            'manager_id' => $data['manager_id'] ?? null,
            'notes' => $data['notes'] ?? null,
        ]);

        return $employee->fresh(['user', 'manager', 'position', 'employeeType']);
    }

    /**
     * Idempotent: return the existing employee row, or create a minimal
     * one so a login (e.g. an accountant) can receive leave balances.
     * Leave rows are keyed to `employees.id`, not `users.id`.
     *
     * @param  array<string, mixed>  $overrides
     */
    public function ensureEmployeeForUser(User $user, array $overrides = []): Employee
    {
        $existing = $user->employee;
        if ($existing !== null) {
            return $existing;
        }

        $fullTimeType = EmployeeType::query()->firstOrCreate(
            ['code' => 'full_time'],
            ['name' => 'Full Time', 'pay_scheme' => 'full_time', 'is_active' => true, 'sort_order' => 1],
        );

        $department = $user->role === 'accountant' ? 'Accounting' : 'Administration';

        return $this->createForUser($user, array_merge([
            'full_name_en' => $user->name,
            'full_name_ar' => $user->name,
            'department' => $department,
            'employee_type_id' => $fullTimeType->id,
            'hire_date' => now()->toDateString(),
            'basic_salary' => 0,
            'hourly_rate_piasters' => 0,
            'status' => EmployeeStatus::Active->value,
        ], $overrides));
    }

    public function updateEmployee(Employee $employee, array $data): Employee
    {
        if (isset($data['employee_type_id'])) {
            $data = $this->employeeTypes->normalizePayload($data);
        }

        $employee->update($data);

        return $employee->fresh(['user', 'manager', 'position', 'employeeType']);
    }

    public function toggleStatus(Employee $employee): Employee
    {
        $employee->update([
            'status' => $employee->status === EmployeeStatus::Active
                ? EmployeeStatus::Inactive->value
                : EmployeeStatus::Active->value,
        ]);

        return $employee->fresh();
    }

    /**
     * Provision a User account for an existing employee row.
     *
     * Throws if the employee already has a linked user — link is 1:1.
     */
    public function createAccountForEmployee(Employee $employee, array $accountData): Employee
    {
        if ($employee->user_id !== null) {
            throw new \DomainException('Employee already has a linked user account.');
        }

        return DB::transaction(function () use ($employee, $accountData): Employee {
            $user = $this->provisionUser(array_merge($accountData, [
                'name' => $employee->full_name_en,
            ]));

            $employee->update(['user_id' => $user->id]);

            return $employee->fresh(['user']);
        });
    }

    /**
     * Generates the next sequential code in the form `RGD-0042`.
     *
     * Uses a count + zero-pad scheme. Race-safe enough for HR
     * (creates are infrequent and serialised by the transaction); a
     * future migration to a sequence table is fine if it ever matters.
     */
    private function generateEmployeeCode(): string
    {
        $next = Employee::withTrashed()->count() + 1;

        return sprintf('RGD-%04d', $next);
    }

    private function provisionUser(array $accountData): User
    {
        return User::create([
            'name' => $accountData['name'] ?? $accountData['email'],
            'email' => $accountData['email'],
            'password' => Hash::make($accountData['password'] ?? Str::random(16)),
            'role' => $accountData['role'],
            'email_verified_at' => now(),
        ]);
    }
}
