<?php

namespace App\Policies;

use App\Models\Project;
use App\Models\ProjectAttachment;
use App\Models\User;

/**
 * Authorization for project attachments.
 *
 *               | viewAny | create              | delete | requestDeletion
 *  -------------|---------|---------------------|--------|----------------
 *  admin        | ✅      | ✅                  | ✅     | ❌ (use delete)
 *  manager      | ✅      | ❌                  | ❌     | ❌
 *  accountant   | ✅      | ✅ if assigned      | ❌     | ✅ if assigned
 *  user (eng.)  | ✅      | ❌                  | ❌     | ❌
 *
 * `viewAny` delegates to `ProjectPolicy::view` — you can only see attachments
 * for projects you're allowed to view.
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

        if ($user->isAccountant()) {
            return $project->accountant_id === $user->id;
        }

        return false;
    }

    public function delete(User $user, ProjectAttachment $attachment): bool
    {
        return $user->isAdmin();
    }

    public function requestDeletion(User $user, ProjectAttachment $attachment): bool
    {
        if (! $user->isAccountant()) {
            return false;
        }

        return $attachment->project->accountant_id === $user->id;
    }
}
