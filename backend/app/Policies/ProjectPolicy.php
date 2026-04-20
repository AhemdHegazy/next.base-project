<?php

namespace App\Policies;

use App\Models\Project;
use App\Models\User;

/**
 * RegD ERP role matrix for the Project model — Phase 1 minimum.
 *
 *               | viewAny | view | create | update | delete
 *  -------------|---------|------|--------|--------|-------
 *  admin        | ✅      | ✅   | ✅     | ✅     | ✅
 *  manager      | ✅      | ✅   | ❌     | ❌     | ❌
 *  user (eng.)  | ✅      | ✅   | ❌     | ❌     | ❌
 *
 * Everyone can read the project list because the Phase 2 timesheet
 * grid needs it — engineers pick projects from the assigned list, and
 * the manager review queue shows project codes inline. Only admins
 * mutate. Phase 6 will tighten `view` to "manager sees projects they
 * manage, engineer sees projects they're assigned to", but for Phase 1
 * CRUD we keep visibility open.
 */
class ProjectPolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, Project $project): bool
    {
        return true;
    }

    public function create(User $user): bool
    {
        return $user->isAdmin();
    }

    public function update(User $user, Project $project): bool
    {
        return $user->isAdmin();
    }

    public function delete(User $user, Project $project): bool
    {
        return $user->isAdmin();
    }

    public function restore(User $user, Project $project): bool
    {
        return $user->isAdmin();
    }
}
