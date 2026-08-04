<?php

namespace App\Policies;

use App\Models\Project;
use App\Models\ProjectAttachment;
use App\Models\User;

/**
 * Authorization for project attachments.
 *
 *               | viewAny | create              | delete              | requestDeletion
 *  -------------|---------|---------------------|----------------------|----------------
 *  admin        | ✅      | ✅                  | ✅                   | ❌ (use delete)
 *  manager      | ✅      | ✅ if they lead it  | ✅ if they lead it   | ❌
 *  accountant   | ✅      | ✅ if assigned      | ❌                   | ✅ if assigned
 *  user (eng.)  | ✅      | ❌                  | ❌                   | ❌
 *
 * `viewAny` delegates to `ProjectPolicy::view` — you can only see attachments
 * for projects you're allowed to view.
 *
 * `create()`/`delete()` grow a manager branch scoped to "leads this
 * project" — the `project_manager` pivot, via `Project::managers()` — NOT
 * the legacy `project_manager_id` mirror column. "Projects they lead" was
 * never in the LOST list for the admin-equivalence revocation; this policy
 * had simply shipped literal-admin-only with no manager branch at all.
 * Mirrors `ProjectPolicy::leadsProject()` / `TaskPolicy::managesProject()`.
 */
class ProjectAttachmentPolicy
{
    public function viewAny(User $user, Project $project): bool
    {
        return $user->can('view', $project);
    }

    public function view(User $user, ProjectAttachment $attachment): bool
    {
        return $user->can('view', $attachment->project);
    }

    public function create(User $user, Project $project): bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        if ($user->isManager()) {
            return $this->leadsProject($user, $project);
        }

        if ($user->isAccountant()) {
            return $project->accountant_id === $user->id;
        }

        return false;
    }

    public function delete(User $user, ProjectAttachment $attachment): bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        if ($user->isManager()) {
            return $this->leadsProject($user, $attachment->project);
        }

        return false;
    }

    public function requestDeletion(User $user, ProjectAttachment $attachment): bool
    {
        if (! $user->isAccountant()) {
            return false;
        }

        return $attachment->project->accountant_id === $user->id;
    }

    /**
     * The manager leads this project — the `project_manager` pivot, via
     * `Project::managers()` — NOT the legacy `project_manager_id` mirror
     * column. Mirrors `ProjectPolicy::leadsProject()`.
     */
    private function leadsProject(User $user, Project $project): bool
    {
        $employeeId = $user->employee?->id;

        return $employeeId !== null
            && $project->managers()
                ->where('employees.id', $employeeId)
                ->exists();
    }
}
