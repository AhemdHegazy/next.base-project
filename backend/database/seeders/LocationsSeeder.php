<?php

namespace Database\Seeders;

use App\Models\Location;
use Illuminate\Database\Seeder;

class LocationsSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $locations = [
            ['name' => 'Maadi', 'slug' => 'maadi', 'city' => 'Cairo', 'country' => 'Egypt', 'sort_order' => 1],
            ['name' => 'Nasr City', 'slug' => 'nasr-city', 'city' => 'Cairo', 'country' => 'Egypt', 'sort_order' => 2],
            ['name' => 'Heliopolis', 'slug' => 'heliopolis', 'city' => 'Cairo', 'country' => 'Egypt', 'sort_order' => 3],
            ['name' => 'Downtown', 'slug' => 'downtown', 'city' => 'Cairo', 'country' => 'Egypt', 'sort_order' => 4],
            ['name' => 'New Cairo', 'slug' => 'new-cairo', 'city' => 'Cairo', 'country' => 'Egypt', 'sort_order' => 5],
            ['name' => 'Dokki', 'slug' => 'dokki', 'city' => 'Giza', 'country' => 'Egypt', 'sort_order' => 6],
            ['name' => 'Mohandessin', 'slug' => 'mohandessin', 'city' => 'Giza', 'country' => 'Egypt', 'sort_order' => 7],
            ['name' => 'Zamalek', 'slug' => 'zamalek', 'city' => 'Cairo', 'country' => 'Egypt', 'sort_order' => 8],
            ['name' => '6th of October', 'slug' => '6th-of-october', 'city' => 'Giza', 'country' => 'Egypt', 'sort_order' => 9],
        ];

        foreach ($locations as $locationData) {
            Location::updateOrCreate(
                ['slug' => $locationData['slug']],
                [
                    'name' => $locationData['name'],
                    'city' => $locationData['city'],
                    'country' => $locationData['country'],
                    'sort_order' => $locationData['sort_order'],
                    'is_active' => true,
                ]
            );
        }

        $this->command->info('Default locations seeded successfully.');
    }
}
