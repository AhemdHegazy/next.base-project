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
 *  manager      | ✅      | ✅                | ✅                       | ✅           | ✅
 *  user (eng.)  | ❌      | self only         | ❌                       | ❌           | ❌
 *
 * Managers are admin-equivalent — `User::hasRole('admin')` accepts them — so
 * the `isAdmin()` branch below answers first and `ManagerScopeService` no
 * longer narrows what they may open. The scope service is still used by the
 * list endpoint's manager branch and by leave reviewing.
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
