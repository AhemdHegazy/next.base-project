<?php

namespace App\Policies;

use App\Models\Project;
use App\Models\User;

/**
 * RegD ERP role matrix for the Project model.
 *
 *               | viewAny | view (scoped) | create | update | delete
 *  -------------|---------|---------------|--------|--------|-------
 *  admin        | ✅      | ✅ (any)      | ✅     | ✅     | ✅
 *  manager      | ✅      | ✅ (any)      | ✅     | ✅     | ✅
 *  user (eng.)  | ✅      | ✅ if member  | ❌     | ❌     | ❌
 *
 * Managers are admin-equivalent (see CLAUDE.md): `update()` and
 * `delete()` both return `true` at their `isAdmin()` branch, and
 * `User::isAdmin()` → `hasRole('admin')` is `true` for the `manager`
 * role too — so in practice a manager can update or delete *any*
 * project, not only one they manage. The `isManager()` branch inside
 * `update()` below is deliberately-retained dormant code: it only takes
 * effect if manager admin-equivalence is ever revoked, at which point
 * update should fall back to "PM of this project" rather than nothing.
 * `delete()` has no PM fallback: it was written simply as
 * `return $user->isAdmin();` and picked up managers implicitly the moment
 * `hasRole('admin')` started treating them as admin-equivalent — there was
 * never a narrower "PM of this project" branch for it to fall back to.
 *
 * `viewAny` is `true` for everyone — the controller injects the
 * appropriate scope into the list query, so each role's index response
 * is automatically narrowed.
 *
 * `view` enforces the per-row scope for non-admin-equivalent roles: an
 * engineer may only view a project they're assigned to. A manager's
 * `view` branch below still checks "is this project's PM", but that
 * check is moot in practice — the `isAdmin()` branch above it already
 * returns `true` for managers first.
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
