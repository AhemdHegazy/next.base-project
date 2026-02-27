<?php

namespace Database\Seeders;

use App\Models\Listing;
use App\Models\Provider;
use App\Models\Category;
use App\Models\Location;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class ListingSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $providers = Provider::all();

        if ($providers->isEmpty()) {
            $this->command->warn('No providers found. Please run ProviderSeeder first.');
            return;
        }

        // Get categories
        $eventCategory = Category::where('slug', 'events')->first();
        $consultationCategory = Category::where('slug', 'consultations')->first();
        $courseCategory = Category::where('slug', 'courses')->first();

        if (!$eventCategory || !$consultationCategory) {
            $this->command->warn('Categories not found. Please run CategorySeeder first.');
            return;
        }

        // Get a location
        $location = Location::where('is_active', true)->first();
        if (!$location) {
            $this->command->warn('No active locations found. Please run LocationsSeeder first.');
            return;
        }

        $provider1 = $providers->first();
        $provider2 = $providers->skip(1)->first() ?? $providers->first();

        // Event listing with single_date scheduling mode
        $eventDate = now()->addDays(7);
        $eventListing = Listing::updateOrCreate(
            [
                'title' => 'Career Development Workshop',
                'provider_id' => $provider1->id,
            ],
            [
                'id' => Str::uuid()->toString(),
                'provider_id' => $provider1->id,
                'category_id' => $eventCategory->id,
                'location_id' => $location->id,
                'status' => 'published',
                'is_active' => true,
                'title' => 'Career Development Workshop',
                'subtitle' => 'Build Your Professional Network',
                'description' => 'Join us for an interactive workshop on career development and networking strategies.',
                'cover_image_url' => 'https://images.unsplash.com/photo-1521737604893-d14cc237f11d?w=800',
                'gallery_urls' => [
                    'https://images.unsplash.com/photo-1521737604893-d14cc237f11d?w=800',
                    'https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=800',
                ],
                'category' => 'career',
                'tags' => ['networking', 'professional', 'workshop'],
                'format' => 'in_person',
                'area' => $location->slug,
                'venue_name' => $location->name . ' Business Center',
                'venue_address' => $location->name . ', Cairo, Egypt',
                'price' => 500.00,
                'original_price' => 750.00,
                'currency' => 'EGP',
                'max_capacity' => 30,
                'current_bookings' => 12,
                'scheduling_mode' => 'single_date',
                'schedule_data' => [
                    'start_datetime' => $eventDate->format('Y-m-d') . ' 10:00:00',
                    'end_datetime' => $eventDate->format('Y-m-d') . ' 14:00:00',
                ],
                'start_date' => $eventDate->format('Y-m-d'),
                'end_date' => $eventDate->format('Y-m-d'),
                'start_time' => '10:00',
                'end_time' => '14:00',
                'is_featured' => true,
                'rating_average' => 4.7,
                'rating_count' => 15,
            ]
        );

        // Generate slots for the event listing
        $eventListing->syncSlots();

        // Consultation listing with availability scheduling mode
        $consultationListing = Listing::updateOrCreate(
            [
                'title' => 'Tech Career Consultation',
                'provider_id' => $provider2->id,
            ],
            [
                'id' => Str::uuid()->toString(),
                'provider_id' => $provider2->id,
                'category_id' => $consultationCategory->id,
                'location_id' => $location->id,
                'status' => 'published',
                'is_active' => true,
                'title' => 'Tech Career Consultation',
                'subtitle' => 'One-on-One Career Guidance',
                'description' => 'Get personalized advice on transitioning into tech or advancing your tech career.',
                'cover_image_url' => 'https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=800',
                'gallery_urls' => [],
                'category' => 'tech',
                'tags' => ['career', 'tech', 'consultation'],
                'format' => 'hybrid',
                'area' => $location->slug,
                'venue_name' => 'Online or In-Person',
                'venue_address' => $location->name . ' Office',
                'online_link' => 'https://meet.example.com',
                'price' => 300.00,
                'original_price' => null,
                'currency' => 'EGP',
                'max_capacity' => 1, // Consultations are 1-on-1
                'duration_minutes' => 60,
                'scheduling_mode' => 'availability',
                'schedule_data' => [
                    'session_duration' => 60, // 60 minutes per session
                    'weekly_slots' => [
                        [
                            'day' => 'monday',
                            'start_time' => '10:00:00',
                            'end_time' => '12:00:00',
                            'capacity' => 1,
                        ],
                        [
                            'day' => 'wednesday',
                            'start_time' => '10:00:00',
                            'end_time' => '12:00:00',
                            'capacity' => 1,
                        ],
                        [
                            'day' => 'friday',
                            'start_time' => '10:00:00',
                            'end_time' => '12:00:00',
                            'capacity' => 1,
                        ],
                    ],
                ],
                'is_featured' => false,
                'rating_average' => 4.9,
                'rating_count' => 8,
            ]
        );

        // Generate slots for the consultation listing (next 30 days)
        $consultationListing->syncSlots();
    }
}
