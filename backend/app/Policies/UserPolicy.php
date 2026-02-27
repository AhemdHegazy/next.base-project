<?php

namespace App\Policies;

use App\Models\User;

class UserPolicy
{
    /**
     * Determine if the user can view any users.
     */
    public function viewAny(User $user): bool
    {
        // Only admins can view all users
        return $user->isAdmin();
    }

    /**
     * Determine if the user can view the user.
     */
    public function view(User $user, User $model): bool
    {
        // Admins can view any user
        return $user->isAdmin();
    }

    /**
     * Determine if the user can create users.
     */
    public function create(User $user): bool
    {
        // Only admins can create users
        return $user->isAdmin();
    }

    /**
     * Determine if the user can update the user.
     */
    public function update(User $user, User $model): bool
    {
        // Admins can update any user
        return $user->isAdmin();
    }

    /**
     * Determine if the user can delete the user.
     */
    public function delete(User $user, User $model): bool
    {
        // Only admins can delete users
        // Cannot delete self
        return $user->isAdmin() && $user->id !== $model->id;
    }

    /**
     * Determine if the user can suspend the user.
     */
    public function suspend(User $user, User $model): bool
    {
        // Only admins can suspend users
        // Cannot suspend self
        return $user->isAdmin() && $user->id !== $model->id;
    }

    /**
     * Determine if the user can unsuspend the user.
     */
    public function unsuspend(User $user, User $model): bool
    {
        // Only admins can unsuspend users
        // Cannot unsuspend self
        return $user->isAdmin() && $user->id !== $model->id;
    }

    /**
     * Determine if the user can reset password for the user.
     */
    public function resetPassword(User $user, User $model): bool
    {
        // Only admins can reset passwords
        // Cannot reset own password
        return $user->isAdmin() && $user->id !== $model->id;
    }
}

