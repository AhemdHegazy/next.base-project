<?php

namespace Database\Seeders;

use App\Models\Field;
use Illuminate\Database\Seeder;

class FieldsSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $defaultFields = [
            ['name' => 'Engineering & Technology', 'slug' => 'engineering-technology', 'sort_order' => 1],
            ['name' => 'Business & Finance', 'slug' => 'business-finance', 'sort_order' => 2],
            ['name' => 'Design & Creative', 'slug' => 'design-creative', 'sort_order' => 3],
            ['name' => 'Law & Legal', 'slug' => 'law-legal', 'sort_order' => 4],
            ['name' => 'Architecture & Construction', 'slug' => 'architecture-construction', 'sort_order' => 5],
            ['name' => 'Arts & Entertainment', 'slug' => 'arts-entertainment', 'sort_order' => 6],
            ['name' => 'Agriculture & Environment', 'slug' => 'agriculture-environment', 'sort_order' => 7],
            ['name' => 'Government & Public Sector', 'slug' => 'government-public-sector', 'sort_order' => 8],
            ['name' => 'Medicine & Healthcare', 'slug' => 'medicine-healthcare', 'sort_order' => 9],
            ['name' => 'Marketing & Sales', 'slug' => 'marketing-sales', 'sort_order' => 10],
            ['name' => 'Education & Training', 'slug' => 'education-training', 'sort_order' => 11],
            ['name' => 'Media & Communications', 'slug' => 'media-communications', 'sort_order' => 12],
            ['name' => 'Pharmacy & Life Sciences', 'slug' => 'pharmacy-life-sciences', 'sort_order' => 13],
            ['name' => 'Hospitality & Tourism', 'slug' => 'hospitality-tourism', 'sort_order' => 14],
            ['name' => 'Social Work & NGO', 'slug' => 'social-work-ngo', 'sort_order' => 15],
            ['name' => 'Freelance & Entrepreneurship', 'slug' => 'freelance-entrepreneurship', 'sort_order' => 16],
            ['name' => 'Still Exploring', 'slug' => 'still-exploring', 'sort_order' => 99],
        ];

        foreach ($defaultFields as $fieldData) {
            Field::updateOrCreate(
                ['slug' => $fieldData['slug']],
                [
                    'name' => $fieldData['name'],
                    'sort_order' => $fieldData['sort_order'],
                    'is_active' => true,
                ]
            );
        }

        $this->command->info('Default fields seeded successfully.');
    }
}
