<?php

namespace App\Policies;

use App\Models\ProjectStatus;
use App\Models\User;

class ProjectStatusPolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, ProjectStatus $projectStatus): bool
    {
        return true;
    }

    public function create(User $user): bool
    {
        return $user->isAdmin();
    }

    public function update(User $user, ProjectStatus $projectStatus): bool
    {
        return $user->isAdmin();
    }

    public function delete(User $user, ProjectStatus $projectStatus): bool
    {
        return $user->isAdmin();
    }
}
