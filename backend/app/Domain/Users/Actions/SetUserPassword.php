<?php

namespace App\Domain\Users\Actions;

use App\Models\User;
use Illuminate\Support\Facades\Hash;

class SetUserPassword
{
    public function execute(User $user, string $password): User
    {
        // Hashing here mirrors CreateUser/UpdateUser. The model's `hashed` cast would
        // do it anyway, but the cast is idempotent (it no-ops on an already-hashed
        // value), so there is no double-hash and the action stays usable on its own.
        $user->update(['password' => Hash::make($password)]);

        return $user;
    }
}
