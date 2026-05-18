<?php

namespace App\Domain\Users\Actions;

use App\Models\User;
use Illuminate\Support\Facades\Hash;

class CreateUser
{
    public function execute(array $data): User
    {
        $data['password'] = Hash::make($data['password']);

        return User::create($data);
    }
}
