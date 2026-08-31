<?php

namespace App\Policies;

use App\Models\Project;
use App\Models\User;

/**
 * Rigid ERP role matrix for the Project model.
 *
 *               | viewAny | view (scoped)      | create | update (scoped)    | delete (scoped)
 *  -------------|---------|--------------------|--------|--------------------|-----------------
 *  admin        | ✅      | ✅ (any)           | ✅     | ✅ (any)           | ✅ (any)
 *  manager      | ✅      | ✅ if lead OR member | ✅   | ✅ if they lead it | ✅ if they lead it
 *  user (eng.)  | ✅      | ✅ if member         | ❌   | ❌                 | ❌
 *
 * Manager admin-equivalence has been revoked here: `view()`, `update()`,
 * and `delete()` all key off `hasExactRole('admin')` for the admin branch,
 * with an explicit `isManager()` branch. Write abilities (`update` /
 * `delete`) stay scoped to "leads this project" (the `project_manager`
 * pivot via `Project::managers()` — NOT the legacy `project_manager_id`
 * mirror). `view()` also admits team membership so a manager can open
 * projects (and their task picker) they log time on without leading them.
 *
 * `create()` stays `isAdmin() || isManager()` unconverted on purpose: a
 * manager creating a project is unconditional (they auto-become PM — see
 * `ProjectController::store()` / `StoreProjectRequest`), so the expression
 * is identical whether `isAdmin()` is grant-inclusive or literal.
 *
 * `viewAny` is `true` for everyone — the controller injects the
 * appropriate scope into the list query, so each role's index response
 * is automatically narrowed. That list-scoping branch in
 * `ProjectController::index()` checks `$user->isAdmin()` inline and picked
 * up the narrower manager behaviour automatically once the (now-revoked)
 * admin-equivalence grant was removed from `User::hasRole()`.
 *
 * `updateNextPayment()` is left on `isAdmin()` deliberately: it is a
 * finance/ProjectPayment-adjacent ability (tested exclusively under
 * `tests/Feature/ProjectPayment`, category-3 "finance" in the manager
 * admin-equivalence revocation plan) and is deferred to that later sweep.
 */
class ProjectPolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, Project $project): bool
    {
        if ($user->hasExactRole('admin')) {
            return true;
        }

        // Accountant scope sits BEFORE the employee?->id early return
        // because accountants don't have an Employee record at all —
        // they're user-only. Falling through would deny them access to
        // every project they're actually assigned to.
        if ($user->isAccountant()) {
            return $project->hasAccountantUser($user->id);
        }

        $employeeId = $user->employee?->id;
        if (! $employeeId) {
            return false;
        }

        if ($user->isManager()) {
            // Lead (PM) OR roster member — managers fill their own
            // timesheets on projects they're assigned to even when they
            // aren't the PM, and the timesheet task picker hits
            // `GET /projects/{id}/tasks` which authorizes via view().
            return $this->leadsProject($user, $project)
                || $this->isProjectMember($employeeId, $project);
        }

        return $this->isProjectMember($employeeId, $project);
    }

    /**
     * Roster for the task form RACI picker. Managers can create a task on
     * any client project, so they need the team list even when they neither
     * lead nor sit on that project. Write access to the roster still goes
     * through `update()`.
     */
    public function viewMembers(User $user, Project $project): bool
    {
        if ($user->hasExactRole('admin') || $user->isManager()) {
            return true;
        }

        return $this->view($user, $project);
    }

    public function create(User $user): bool
    {
        return $user->isAdmin() || $user->isManager();
    }

    public function update(User $user, Project $project): bool
    {
        if ($user->hasExactRole('admin')) {
            return true;
        }

        if ($user->isManager()) {
            return $this->leadsProject($user, $project);
        }

        return false;
    }

    public function delete(User $user, Project $project): bool
    {
        if ($user->hasExactRole('admin')) {
            return true;
        }

        if ($user->isManager()) {
            return $this->leadsProject($user, $project);
        }

        return false;
    }

    /**
     * No route currently exercises this (there is no restore endpoint), so
     * it stays literal-admin-only rather than inventing an untested manager
     * branch. Revisit if/when a restore endpoint ships.
     */
    public function restore(User $user, Project $project): bool
    {
        return $user->hasExactRole('admin');
    }

    public function updateNextPayment(User $user, Project $project): bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        if ($user->isAccountant()) {
            return $project->hasAccountantUser($user->id);
        }

        return false;
    }

    /**
     * The manager leads this project — the `project_manager` pivot, via
     * `Project::managers()` — NOT the legacy `project_manager_id` mirror
     * column. Mirrors `TaskPolicy::managesProject()`.
     */
    private function leadsProject(User $user, Project $project): bool
    {
        $employeeId = $user->employee?->id;

        return $employeeId !== null
            && $project->managers()
                ->where('employees.id', $employeeId)
                ->exists();
    }

    private function isProjectMember(string $employeeId, Project $project): bool
    {
        return $project->employees()
            ->where('employees.id', $employeeId)
            ->exists();
    }
}
