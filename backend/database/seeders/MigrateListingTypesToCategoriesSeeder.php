<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Listing;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class MigrateListingTypesToCategoriesSeeder extends Seeder
{
    /**
     * Run the database seeds.
     * 
     * Maps existing listings with type='event' to Event category
     * Maps existing listings with type='consultation' to Consultation category
     */
    public function run(): void
    {
        // Ensure categories exist
        $eventCategory = Category::where('name', 'Event')->first();
        $consultationCategory = Category::where('name', 'Consultation')->first();

        if (!$eventCategory || !$consultationCategory) {
            $this->command->error('Categories not found. Please run CategorySeeder first.');
            return;
        }

        // Map event listings
        $eventListings = Listing::where('type', 'event')
            ->whereNull('category_id')
            ->get();
        
        $eventCount = 0;
        foreach ($eventListings as $listing) {
            $listing->category_id = $eventCategory->id;
            $listing->save();
            $eventCount++;
        }

        // Map consultation listings
        $consultationListings = Listing::where('type', 'consultation')
            ->whereNull('category_id')
            ->get();
        
        $consultationCount = 0;
        foreach ($consultationListings as $listing) {
            $listing->category_id = $consultationCategory->id;
            $listing->save();
            $consultationCount++;
        }

        $this->command->info("Migrated {$eventCount} event listings and {$consultationCount} consultation listings to categories.");
    }
}
