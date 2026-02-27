<?php

namespace Database\Seeders;

use App\Models\Category;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class CategorySeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        // Create default categories for explore page
        $categories = [
            [
                'name' => 'Events',
                'slug' => 'events',
                'field' => 'career',
                'listing_type' => 'event',
                'icon' => 'Calendar',
                'color' => '#2196F3', // Blue
                'button_text' => 'Join Event',
                'is_active' => true,
                'sort_order' => 1,
                'scheduling_modes' => ['single_date', 'date_range', 'multiple_sessions'],
            ],
            [
                'name' => 'Consultations',
                'slug' => 'consultations',
                'field' => 'tech',
                'listing_type' => 'consultation',
                'icon' => 'MessageCircle',
                'color' => '#FF9800', // Orange
                'button_text' => 'Book Consultation',
                'is_active' => true,
                'sort_order' => 2,
                'scheduling_modes' => ['availability', 'multiple_sessions'],
            ],
            [
                'name' => 'Courses',
                'slug' => 'courses',
                'field' => 'education',
                'listing_type' => 'course',
                'icon' => 'GraduationCap',
                'color' => '#4CAF50', // Green
                'button_text' => 'Enroll Now',
                'is_active' => true,
                'sort_order' => 3,
                'scheduling_modes' => ['date_range', 'availability', 'multiple_sessions'],
            ],
        ];

        foreach ($categories as $categoryData) {
            Category::updateOrCreate(
                ['slug' => $categoryData['slug']],
                $categoryData
            );
        }

        $this->command->info('Default categories seeded successfully.');
    }
}
