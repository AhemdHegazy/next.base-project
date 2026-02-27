<?php

namespace Database\Seeders;

use App\Models\Interest;
use Illuminate\Database\Seeder;

class InterestSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $interests = [
            [
                'name' => 'career',
                'display_name' => 'Career Development',
                'description' => null,
                'icon_name' => null,
                'color' => null,
                'order' => 0,
                'is_active' => true,
            ],
            [
                'name' => 'soft_skills',
                'display_name' => 'Soft Skills',
                'description' => null,
                'icon_name' => null,
                'color' => null,
                'order' => 1,
                'is_active' => true,
            ],
            [
                'name' => 'tech',
                'display_name' => 'Technology',
                'description' => null,
                'icon_name' => null,
                'color' => null,
                'order' => 2,
                'is_active' => true,
            ],
            [
                'name' => 'languages',
                'display_name' => 'Languages',
                'description' => null,
                'icon_name' => null,
                'color' => null,
                'order' => 3,
                'is_active' => true,
            ],
            [
                'name' => 'entrepreneurship',
                'display_name' => 'Entrepreneurship',
                'description' => null,
                'icon_name' => null,
                'color' => null,
                'order' => 4,
                'is_active' => true,
            ],
            [
                'name' => 'wellbeing',
                'display_name' => 'Wellbeing',
                'description' => null,
                'icon_name' => null,
                'color' => null,
                'order' => 5,
                'is_active' => true,
            ],
            [
                'name' => 'finance',
                'display_name' => 'Finance',
                'description' => null,
                'icon_name' => null,
                'color' => null,
                'order' => 6,
                'is_active' => true,
            ],
            [
                'name' => 'creativity',
                'display_name' => 'Creativity',
                'description' => null,
                'icon_name' => null,
                'color' => null,
                'order' => 7,
                'is_active' => true,
            ],
        ];

        foreach ($interests as $interest) {
            Interest::updateOrCreate(
                ['name' => $interest['name']],
                $interest
            );
        }
    }
}
