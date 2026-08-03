<?php

namespace App\Policies;

use App\Models\EmployeeLeaveBalance;
use App\Models\User;
use App\Services\ManagerScopeService;

/**
 * Leave balances: employees read their own; managers read their
 * scope's (shown alongside requests they review); only admins manage
 * (allocate / adjust / bulk-allocate) and read the adjustment audit.
 *
 * Manager admin-equivalence has been revoked here: `view()` keys off
 * `hasExactRole('admin')` for the admin branch, activating the
 * already-written but dormant `isManager()` + `ManagerScopeService` branch
 * (reach = engineers on projects the manager leads, plus themselves) —
 * it was simply dormant, since `isAdmin()` (true for managers under the
 * now-revoked grant) always short-circuited above it. `view()` currently
 * has zero live callers (no controller authorizes against it yet — balance
 * snapshots on the reviewer inbox are queried directly, not gated by this
 * ability), so activating it is a no-op today; done anyway per "prefer
 * activating what's there" so the ability is correct the moment something
 * calls it.
 *
 * `viewAny()`/`manage()`/`viewAdjustments()` stay `hasExactRole('admin')`
 * with **no** manager branch: every controller method that authorizes
 * against them (`Admin/LeaveBalanceController::index/employeeBalances`,
 * the `manage`-gated store/update/bulkAllocate FormRequests, `adjustments`)
 * sits behind the literal `role:admin` route group at
 * `routes/api.php:362` — `Admin/LeaveBalanceController`'s own docblock says
 * so explicitly ("Routes sit behind role:admin"). That route intent, not
 * `admin,manager`, settles it: these three abilities lose manager access.
 */
class EmployeeLeaveBalancePolicy
{
    public function __construct(
        private readonly ManagerScopeService $managerScope,
    ) {}

    public function viewAny(User $user): bool
    {
        return $user->hasExactRole('admin');
    }

    public function view(User $user, EmployeeLeaveBalance $balance): bool
    {
        if ($user->hasExactRole('admin')) {
            return true;
        }

        if ($user->employee?->id === $balance->employee_id) {
            return true;
        }

        if ($user->isManager()) {
            return in_array($balance->employee_id, $this->managerScope->scopedEmployeeIds($user), true);
        }

        return false;
    }

    public function manage(User $user): bool
    {
        return $user->hasExactRole('admin');
    }

    public function viewAdjustments(User $user, EmployeeLeaveBalance $balance): bool
    {
        return $user->hasExactRole('admin');
    }
}
