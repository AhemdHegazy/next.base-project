<?php

namespace App\Policies;

use App\Models\NonBillableCategory;
use App\Models\User;

/**
 * Everyone reads (timesheet grid needs the list); only admins mutate.
 */
class NonBillableCategoryPolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, NonBillableCategory $category): bool
    {
        return true;
    }

    public function create(User $user): bool
    {
        return $user->isAdmin();
    }

    public function update(User $user, NonBillableCategory $category): bool
    {
        return $user->isAdmin();
    }

    public function delete(User $user, NonBillableCategory $category): bool
    {
        return $user->isAdmin();
    }
}
