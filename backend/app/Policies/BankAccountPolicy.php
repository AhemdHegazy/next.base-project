<?php

namespace App\Policies;

use App\Models\BankAccount;
use App\Models\User;

/**
 * Bank Accounts settings — admin and accountant manage them. Engineers
 * and managers don't see the invoicing module.
 */
class BankAccountPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isAdmin() || $user->isAccountant();
    }

    public function view(User $user, BankAccount $bankAccount): bool
    {
        return $user->isAdmin() || $user->isAccountant();
    }

    public function create(User $user): bool
    {
        return $user->isAdmin() || $user->isAccountant();
    }

    public function update(User $user, BankAccount $bankAccount): bool
    {
        return $user->isAdmin() || $user->isAccountant();
    }

    public function delete(User $user, BankAccount $bankAccount): bool
    {
        return $user->isAdmin() || $user->isAccountant();
    }
}
