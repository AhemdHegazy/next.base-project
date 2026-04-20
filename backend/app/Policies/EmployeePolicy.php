<?php

namespace App\Policies;

use App\Models\Employee;
use App\Models\User;

/**
 * RegD ERP role matrix for the Employee model.
 *
 *               | viewAny | view              | create / update / delete | toggleStatus | createAccount
 *  -------------|---------|-------------------|--------------------------|--------------|---------------
 *  admin        | ✅      | ✅                | ✅                       | ✅           | ✅
 *  manager      | ✅      | self + reports    | ❌                       | ❌           | ❌
 *  user (eng.)  | ❌      | self only         | ❌                       | ❌           | ❌
 */
class EmployeePolicy
{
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

        // Managers can see themselves + anyone in their reporting tree.
        if ($user->isManager()) {
            // Find the manager's own employee row to walk the tree.
            $managerEmployee = $user->employee;

            if (! $managerEmployee) {
                // A manager without an employee record can only see their own (none, here).
                return false;
            }

            if ($employee->id === $managerEmployee->id) {
                return true;
            }

            return $this->isInReportingTree($employee, $managerEmployee->id);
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

    /**
     * Walks the manager_id chain looking for $managerId. Bounded by a
     * depth limit so a circular chain (which the schema does not
     * prevent) cannot loop forever.
     */
    private function isInReportingTree(Employee $employee, string $managerId): bool
    {
        $current = $employee;
        $depthLimit = 10;

        while ($depthLimit-- > 0 && $current->manager_id !== null) {
            if ($current->manager_id === $managerId) {
                return true;
            }
            $current = $current->manager;
            if (! $current) {
                return false;
            }
        }

        return false;
    }
}
