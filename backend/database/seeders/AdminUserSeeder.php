<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

/**
 * Seeds one user per role for local development of the Rigid ERP.
 *
 * Three accounts: admin, manager, engineer (the `user` role). Idempotent
 * via firstOrCreate so reseeding doesn't blow up.
 *
 * Default password for all three: `password`.
 */
class AdminUserSeeder extends Seeder
{
    public function run(): void
    {
        $accounts = [
            [
                'name' => 'Rigid Admin',
                'email' => 'admin@regd.local',
                'role' => 'admin',
            ],
            [
                'name' => 'Rigid Manager',
                'email' => 'manager@regd.local',
                'role' => 'manager',
            ],
            [
                'name' => 'Rigid Engineer',
                'email' => 'engineer@regd.local',
                'role' => 'user',
            ],
        ];

        foreach ($accounts as $account) {
            User::firstOrCreate(
                ['email' => $account['email']],
                [
                    'name' => $account['name'],
                    'password' => Hash::make('password'),
                    'role' => $account['role'],
                    'email_verified_at' => now(),
                ]
            );
        }
    }
}
