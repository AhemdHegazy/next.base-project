<?php

namespace Database\Seeders;

use App\Models\Target;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class TargetSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        // Create default target audiences
        $targets = [
            [
                'name' => 'Students',
                'slug' => 'students',
                'is_active' => true,
                'sort_order' => 1,
            ],
            [
                'name' => 'Graduates',
                'slug' => 'graduates',
                'is_active' => true,
                'sort_order' => 2,
            ],
            [
                'name' => 'Young Professionals',
                'slug' => 'young-professionals',
                'is_active' => true,
                'sort_order' => 3,
            ],
            [
                'name' => 'Entrepreneurs',
                'slug' => 'entrepreneurs',
                'is_active' => true,
                'sort_order' => 4,
            ],
            [
                'name' => 'Career Changers',
                'slug' => 'career-changers',
                'is_active' => true,
                'sort_order' => 5,
            ],
            [
                'name' => 'Job Seekers',
                'slug' => 'job-seekers',
                'is_active' => true,
                'sort_order' => 6,
            ],
        ];

        foreach ($targets as $targetData) {
            Target::updateOrCreate(
                ['slug' => $targetData['slug']],
                $targetData
            );
        }

        $this->command->info('Default targets seeded successfully.');
    }
}
