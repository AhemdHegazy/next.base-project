<?php

namespace Database\Seeders;

use App\Models\Interest;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class InterestsSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $defaultInterests = [
            [
                'name' => 'Career Development',
                'slug' => 'career-development',
                'icon' => '🎯',
                'sort_order' => 1,
            ],
            [
                'name' => 'Soft Skills',
                'slug' => 'soft-skills',
                'icon' => '🤝',
                'sort_order' => 2,
            ],
            [
                'name' => 'Technology',
                'slug' => 'technology',
                'icon' => '💻',
                'sort_order' => 3,
            ],
            [
                'name' => 'Languages',
                'slug' => 'languages',
                'icon' => '🌍',
                'sort_order' => 4,
            ],
            [
                'name' => 'Entrepreneurship',
                'slug' => 'entrepreneurship',
                'icon' => '🚀',
                'sort_order' => 5,
            ],
            [
                'name' => 'Wellbeing',
                'slug' => 'wellbeing',
                'icon' => '🧘',
                'sort_order' => 6,
            ],
            [
                'name' => 'Finance',
                'slug' => 'finance',
                'icon' => '💰',
                'sort_order' => 7,
            ],
            [
                'name' => 'Creativity',
                'slug' => 'creativity',
                'icon' => '🎨',
                'sort_order' => 8,
            ],
        ];

        foreach ($defaultInterests as $interestData) {
            Interest::updateOrCreate(
                ['slug' => $interestData['slug']],
                [
                    'name' => $interestData['name'],
                    'icon' => $interestData['icon'],
                    'sort_order' => $interestData['sort_order'],
                    'is_active' => true,
                ]
            );
        }

        $this->command->info('Default interests seeded successfully.');
    }
}
