<?php

namespace App\Policies;

use App\Models\Project;
use App\Models\ProjectAttachment;
use App\Models\User;

/**
 * Authorization for project attachments.
 *
 *               | viewAny | create                                    | update viewers                 | delete                         | requestDeletion
 *  -------------|---------|-------------------------------------------|--------------------------------|--------------------------------|----------------
 *  admin        | ✅      | ✅                                        | ✅ (any admin)                 | ✅                             | ❌ (use delete)
 *  manager      | ✅*     | ✅ if they lead it AND can_add_files      | ✅ only on files they uploaded | ✅ if they lead AND can view    | ❌
 *  accountant   | ✅*     | ✅ if assigned AND can_add_files          | ✅ only on files they uploaded | ❌                             | ✅ if assigned AND can view
 *  user (eng.)  | ✅      | ❌                                        | ❌                             | ❌                             | ❌
 *
 * *List/show further filter by the per-file viewer list (named managers
 * and accountants). Admin always sees every file. The uploader always
 * sees their own file. Engineers never see restricted files. Viewer
 * names are returned only to admins and the uploader.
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
        $project = $attachment->project;
        if ($project === null || ! $user->can('view', $project)) {
            return false;
        }

        if ($user->isAdmin()) {
            return true;
        }

        if ($attachment->uploaded_by_user_id === $user->id) {
            return true;
        }

        return $attachment->hasViewer($user->id);
    }

    public function create(User $user, Project $project): bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        if ($user->isManager()) {
            $employeeId = $user->employee?->id;

            return $employeeId !== null
                && $this->leadsProject($user, $project)
                && $project->managerCanAddFiles($employeeId);
        }

        if ($user->isAccountant()) {
            return $project->accountantCanAddFiles($user->id);
        }

        return false;
    }

    public function update(User $user, ProjectAttachment $attachment): bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        return $attachment->uploaded_by_user_id === $user->id
            && $this->view($user, $attachment);
    }

    public function delete(User $user, ProjectAttachment $attachment): bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        if ($user->isManager()) {
            return $this->leadsProject($user, $attachment->project)
                && $this->view($user, $attachment);
        }

        return false;
    }

    public function requestDeletion(User $user, ProjectAttachment $attachment): bool
    {
        if (! $user->isAccountant()) {
            return false;
        }

        return $attachment->project->hasAccountantUser($user->id)
            && $this->view($user, $attachment);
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
