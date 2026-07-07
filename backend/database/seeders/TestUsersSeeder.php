<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class TestUsersSeeder extends Seeder
{
    public function run(): void
    {
        $users = [
            [
                'email'    => env('MANAGER_EMAIL', 'manager@bis-futureskill.sa'),
                'name'     => 'Test Manager',
                'password' => Hash::make(env('MANAGER_PASSWORD', 'Manager@12345')),
                'role'     => 'manager',
            ],
            [
                'email'    => env('TEACHER_EMAIL', 'teacher@bis-futureskill.sa'),
                'name'     => 'Test Teacher',
                'password' => Hash::make(env('TEACHER_PASSWORD', 'Teacher@12345')),
                'role'     => 'teacher',
            ],
            [
                'email'    => env('STUDENT_EMAIL', 'student@bis-futureskill.sa'),
                'name'     => 'Test Student',
                'password' => Hash::make(env('STUDENT_PASSWORD', 'Student@12345')),
                'role'     => 'student',
            ],
        ];

        foreach ($users as $data) {
            User::firstOrCreate(
                ['email' => $data['email']],
                array_merge($data, ['is_active' => true]),
            );
        }
    }
}
