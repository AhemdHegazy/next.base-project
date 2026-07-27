<?php

namespace App\Policies;

use App\Models\Project;
use App\Models\User;

/**
 * RegD ERP role matrix for the Project model.
 *
 *               | viewAny | view (scoped) | create | update             | delete
 *  -------------|---------|---------------|--------|--------------------|-------
 *  admin        | ✅      | ✅ (any)      | ✅     | ✅                 | ✅
 *  manager      | ✅      | ✅ if PM      | ✅     | ✅ if PM           | ❌
 *  user (eng.)  | ✅      | ✅ if member  | ❌     | ❌                 | ❌
 *
 * `viewAny` is `true` for everyone — the controller injects the
 * appropriate scope into the list query, so each role's index response
 * is automatically narrowed.
 *
 * `view` enforces the per-row scope: a manager can only view a project
 * they manage, an engineer only one they're assigned to.
 *
 * `update` lets the project's PM edit it (so managers can re-pick the
 * engineer roster). Managers may `create` projects (they become the PM
 * server-side); only an admin can `delete`.
 */
class ProjectPolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, Project $project): bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        // Accountant scope sits BEFORE the employee?->id early return
        // because accountants don't have an Employee record at all —
        // they're user-only. Falling through would deny them access to
        // every project they're actually assigned to.
        if ($user->isAccountant()) {
            return $project->accountant_id === $user->id;
        }

        $employeeId = $user->employee?->id;
        if (! $employeeId) {
            return false;
        }

        if ($user->isManager()) {
            return $project->managers()
                ->where('employees.id', $employeeId)
                ->exists();
        }

        return $project->employees()
            ->where('employees.id', $employeeId)
            ->exists();
    }

    public function create(User $user): bool
    {
        return $user->isAdmin() || $user->isManager();
    }

    public function update(User $user, Project $project): bool
    {
        if ($user->isAdmin()) {
            return true;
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

    public function delete(User $user, Project $project): bool
    {
        return $user->isAdmin();
    }

    public function restore(User $user, Project $project): bool
    {
        return $user->isAdmin();
    }

    public function updateNextPayment(User $user, Project $project): bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        if ($user->isAccountant()) {
            return $project->accountant_id === $user->id;
        }

        return false;
    }
}
