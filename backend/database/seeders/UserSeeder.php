<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class UserSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        // Create demo users
        $users = [
            [
                'name' => 'Ahmed Ali',
                'email' => 'ahmed@example.com',
                'password' => Hash::make('password'),
                'phone' => '+201234567890',
                'phone_verified_at' => now(),
                'avatar_url' => 'https://i.pravatar.cc/150?img=1',
                'interests' => ['career', 'tech', 'entrepreneurship'],
                'area' => 'maadi',
                'is_student' => true,
            ],
            [
                'name' => 'Sara Mohamed',
                'email' => 'sara@example.com',
                'password' => Hash::make('password'),
                'phone' => '+201234567891',
                'phone_verified_at' => now(),
                'avatar_url' => 'https://i.pravatar.cc/150?img=2',
                'interests' => ['wellbeing', 'creativity', 'soft_skills'],
                'area' => 'nasr_city',
                'is_student' => false,
            ],
            [
                'name' => 'Omar Hassan',
                'email' => 'omar@example.com',
                'password' => Hash::make('password'),
                'phone' => '+201234567892',
                'phone_verified_at' => now(),
                'avatar_url' => 'https://i.pravatar.cc/150?img=3',
                'interests' => ['finance', 'languages', 'career'],
                'area' => 'downtown',
                'is_student' => true,
            ],
        ];

        foreach ($users as $user) {
            User::create(array_merge($user, [
                'id' => Str::uuid()->toString(),
            ]));
        }
    }
}
