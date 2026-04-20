<?php

namespace App\Policies;

use App\Models\ProjectKind;
use App\Models\User;

/**
 * Phase 1 role matrix for the ProjectKind reference table.
 * Everyone reads (project form + timesheet grid need the list);
 * only admins mutate.
 */
class ProjectKindPolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, ProjectKind $projectKind): bool
    {
        return true;
    }

    public function create(User $user): bool
    {
        return $user->isAdmin();
    }

    public function update(User $user, ProjectKind $projectKind): bool
    {
        return $user->isAdmin();
    }

    public function delete(User $user, ProjectKind $projectKind): bool
    {
        return $user->isAdmin();
    }
}
