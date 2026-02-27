<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        $this->call([
            AdminUserSeeder::class,
            UserSeeder::class,
            ProviderSeeder::class,
            CategorySeeder::class,
            TargetSeeder::class,
            LocationsSeeder::class,
            ListingsSeeder::class, // Must run after Categories and Locations
            ListingSeeder::class, // Keep existing seeder for additional listings
            BookingSeeder::class,
            ReviewSeeder::class,
            SettingSeeder::class,
            InterestsSeeder::class,
            UniversitiesSeeder::class,
            FieldsSeeder::class,
            PolicySeeder::class, // Seed default policies (Terms & Privacy)
        ]);
    }
}
