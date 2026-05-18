<?php

namespace App\Domain\Users\Actions;

use App\Models\User;

class SetUserActive
{
    public function execute(User $user, bool $active): User
    {
        $user->update(['is_active' => $active]);
        return $user->fresh();
    }
}
