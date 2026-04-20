<?php

namespace App\Policies;

use App\Models\Service;
use App\Models\User;

/**
 * Phase 1 role matrix for the Service catalog.
 * Everyone reads (project form + timesheet grid need the list);
 * only admins mutate.
 */
class ServicePolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, Service $service): bool
    {
        return true;
    }

    public function create(User $user): bool
    {
        return $user->isAdmin();
    }

    public function update(User $user, Service $service): bool
    {
        return $user->isAdmin();
    }

    public function delete(User $user, Service $service): bool
    {
        return $user->isAdmin();
    }
}
