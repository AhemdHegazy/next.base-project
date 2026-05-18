<?php

namespace App\Domain\Users\Actions;

use App\Models\User;

class DeleteUser
{
    public function execute(User $user): void
    {
        $user->delete();
    }
}
