<?php

namespace Database\Seeders;

use App\Models\University;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class UniversitiesSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $defaultUniversities = [
            [
                'name' => 'Ahram Canadian University',
                'slug' => 'ahram-canadian-university',
                'country' => 'Egypt',
                'sort_order' => 1,
            ],
            [
                'name' => 'Ain Shams University',
                'slug' => 'ain-shams-university',
                'country' => 'Egypt',
                'sort_order' => 2,
            ],
            [
                'name' => 'Al-Azhar University',
                'slug' => 'al-azhar-university',
                'country' => 'Egypt',
                'sort_order' => 3,
            ],
            [
                'name' => 'Alexandria University',
                'slug' => 'alexandria-university',
                'country' => 'Egypt',
                'sort_order' => 4,
            ],
        ];

        foreach ($defaultUniversities as $universityData) {
            University::updateOrCreate(
                ['slug' => $universityData['slug']],
                [
                    'name' => $universityData['name'],
                    'country' => $universityData['country'],
                    'sort_order' => $universityData['sort_order'],
                    'is_active' => true,
                ]
            );
        }

        $this->command->info('Default universities seeded successfully.');
    }
}
