<?php

namespace App\Policies;

use App\Models\Currency;
use App\Models\User;

/**
 * Currency reference table — admin manages, everyone (admin + accountant)
 * reads. Engineers/managers don't see the invoicing module so they never
 * hit these endpoints in practice.
 */
class CurrencyPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isAdmin() || $user->isAccountant();
    }

    public function view(User $user, Currency $currency): bool
    {
        return $user->isAdmin() || $user->isAccountant();
    }

    public function create(User $user): bool
    {
        return $user->isAdmin();
    }

    public function update(User $user, Currency $currency): bool
    {
        return $user->isAdmin();
    }

    public function delete(User $user, Currency $currency): bool
    {
        return $user->isAdmin();
    }
}
