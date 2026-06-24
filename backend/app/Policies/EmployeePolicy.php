<?php

namespace App\Policies;

use App\Models\Employee;
use App\Models\User;
use App\Services\ManagerScopeService;

/**
 * RegD ERP role matrix for the Employee model.
 *
 *               | viewAny | view              | create / update / delete | toggleStatus | createAccount
 *  -------------|---------|-------------------|--------------------------|--------------|---------------
 *  admin        | ✅      | ✅                | ✅                       | ✅           | ✅
 *  manager      | ✅      | own scope         | ❌                       | ❌           | ❌
 *  user (eng.)  | ❌      | self only         | ❌                       | ❌           | ❌
 *
 * A manager's "own scope" is resolved by `ManagerScopeService` — own row +
 * direct reports + members of projects they manage — the SAME definition the
 * employees list, timesheets, tasks, and reporting all use, so the list and
 * the detail view can never disagree on who a manager's team is.
 */
class EmployeePolicy
{
    public function __construct(
        private readonly ManagerScopeService $managerScope,
    ) {
    }

    public function viewAny(User $user): bool
    {
        return $user->isAdmin() || $user->isManager();
    }

    public function view(User $user, Employee $employee): bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        // Engineers can only see their own profile.
        if ($user->isUser()) {
            return $employee->user_id === $user->id;
        }

        // Managers see exactly the employees in their scope — identical to
        // the list endpoint's scoping, so deep-linking can't bypass it.
        if ($user->isManager()) {
            return in_array(
                $employee->id,
                $this->managerScope->scopedEmployeeIds($user),
                true,
            );
        }

        return false;
    }

    public function create(User $user): bool
    {
        return $user->isAdmin();
    }

    public function update(User $user, Employee $employee): bool
    {
        return $user->isAdmin();
    }

    public function delete(User $user, Employee $employee): bool
    {
        return $user->isAdmin();
    }

    public function restore(User $user, Employee $employee): bool
    {
        return $user->isAdmin();
    }

    public function toggleStatus(User $user, Employee $employee): bool
    {
        return $user->isAdmin();
    }

    public function createAccount(User $user, Employee $employee): bool
    {
        return $user->isAdmin();
    }
}
