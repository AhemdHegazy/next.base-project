<?php

namespace App\Policies;

use App\Models\EmployeeLeaveBalance;
use App\Models\User;
use App\Services\ManagerScopeService;

/**
 * Leave balances: employees read their own; managers read their
 * scope's (shown alongside requests they review); only admins manage
 * (allocate / adjust / bulk-allocate) and read the adjustment audit.
 */
class EmployeeLeaveBalancePolicy
{
    public function __construct(
        private readonly ManagerScopeService $managerScope,
    ) {}

    public function viewAny(User $user): bool
    {
        return $user->isAdmin();
    }

    public function view(User $user, EmployeeLeaveBalance $balance): bool
    {
        if ($user->isAdmin()) {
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
        return $user->isAdmin();
    }

    public function viewAdjustments(User $user, EmployeeLeaveBalance $balance): bool
    {
        return $user->isAdmin();
    }
}
