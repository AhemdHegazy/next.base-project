<?php

namespace App\Policies;

use App\Models\Project;
use App\Models\ProjectPayment;
use App\Models\User;

/**
 * Authorization for project payments.
 *
 *               | viewAny | create              | delete
 *  -------------|---------|---------------------|--------
 *  admin        | ✅      | ✅                  | ✅
 *  manager      | ✅      | ❌                  | ❌
 *  accountant   | ✅      | ✅ if assigned      | ❌
 *  user (eng.)  | ❌      | ❌                  | ❌
 *
 * `viewAny` delegates to project view rights — you can only see
 * payments for projects you're allowed to view.
 */
class ProjectPaymentPolicy
{
    public function viewAny(User $user, Project $project): bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        if ($user->isAccountant()) {
            return $project->hasAccountantUser($user->id);
        }

        if ($user->isManager()) {
            $employeeId = $user->employee?->id;

            return $employeeId !== null
                && $project->managers()
                    ->where('employees.id', $employeeId)
                    ->exists();
        }

        return false;
    }

    public function create(User $user, Project $project): bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        if ($user->isAccountant()) {
            return $project->hasAccountantUser($user->id);
        }

        return false;
    }

    public function delete(User $user, ProjectPayment $payment): bool
    {
        return $user->isAdmin();
    }

    /**
     * Edit an existing payment (amount/date/note/collected). Same gate
     * as create: admins always; the project's accountant on their own
     * projects.
     */
    public function update(User $user, ProjectPayment $payment): bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        if ($user->isAccountant()) {
            return $payment->project?->hasAccountantUser($user->id) ?? false;
        }

        return false;
    }
}
