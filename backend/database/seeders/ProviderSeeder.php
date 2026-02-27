<?php

namespace Database\Seeders;

use App\Models\Provider;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class ProviderSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        // Get or create users for providers
        $user1 = User::where('email', 'ahmed@example.com')->first();

        $user2 = User::where('email', 'provider1@example.com')->first();
        if (!$user2) {
            $user2 = User::create([
                'id' => Str::uuid()->toString(),
                'name' => 'Dr. Mohamed El-Sayed',
                'email' => 'provider1@example.com',
                'password' => bcrypt('password'),
                'role' => 'provider',
                'phone' => '+201234567893',
                'phone_verified_at' => now(),
            ]);
        }
        $user2->refresh(); // Ensure we have the latest data

        $user3 = User::where('email', 'provider2@example.com')->first();
        if (!$user3) {
            $user3 = User::create([
                'id' => Str::uuid()->toString(),
                'name' => 'Eng. Fatma Ibrahim',
                'email' => 'provider2@example.com',
                'password' => bcrypt('password'),
                'role' => 'provider',
                'phone' => '+201234567894',
                'phone_verified_at' => now(),
            ]);
        }
        $user3->refresh(); // Ensure we have the latest data

        $providers = [
            [
                'user_id' => $user2->id,
                'display_name' => 'Dr. Mohamed El-Sayed',
                'bio' => 'Career coach with 10+ years of experience helping professionals achieve their goals.',
                'avatar_url' => 'https://i.pravatar.cc/150?img=4',
                'cover_image_url' => 'https://images.unsplash.com/photo-1521737604893-d14cc237f11d?w=800',
                'expertise_areas' => ['career', 'soft_skills', 'leadership'],
                'area' => 'maadi',
                'phone' => '+201234567893',
                'email' => 'provider1@example.com',
                'website' => 'https://example.com',
                'instagram' => '@mohamedcoach',
                'linkedin' => 'linkedin.com/in/mohamedelsayed',
                'verification_status' => 'verified',
                'is_active' => true,
                'is_verified' => true,
                'rating_average' => 0,
                'rating_count' => 0,
            ],
            [
                'user_id' => $user3->id,
                'display_name' => 'Eng. Fatma Ibrahim',
                'bio' => 'Tech mentor specializing in web development and career transitions into tech.',
                'avatar_url' => 'https://i.pravatar.cc/150?img=5',
                'cover_image_url' => 'https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=800',
                'expertise_areas' => ['tech', 'career', 'entrepreneurship'],
                'area' => 'nasr_city',
                'phone' => '+201234567894',
                'email' => 'provider2@example.com',
                'website' => 'https://example.com',
                'instagram' => '@fatmatech',
                'linkedin' => 'linkedin.com/in/fatmaibrahim',
                'verification_status' => 'verified',
                'is_active' => true,
                'is_verified' => true,
                'rating_average' => 0,
                'rating_count' => 0,
            ],
        ];

        foreach ($providers as $provider) {
            Provider::create(array_merge($provider, [
                'id' => Str::uuid()->toString(),
            ]));
        }
    }
}
