<?php

namespace App\Policies;

use App\Models\LeaveType;
use App\Models\User;

/**
 * Leave types: every authenticated role reads (the request form needs
 * the catalog); only admins mutate.
 */
class LeaveTypePolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, LeaveType $leaveType): bool
    {
        return true;
    }

    public function create(User $user): bool
    {
        return $user->isAdmin();
    }

    public function update(User $user, LeaveType $leaveType): bool
    {
        return $user->isAdmin();
    }

    public function delete(User $user, LeaveType $leaveType): bool
    {
        return $user->isAdmin();
    }
}
