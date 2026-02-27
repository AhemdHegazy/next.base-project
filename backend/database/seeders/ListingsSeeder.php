<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Listing;
use App\Models\Location;
use App\Models\Provider;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

/**
 * ListingsSeeder
 * 
 * Seeds AT LEAST one listing for EACH category.
 * Ensures all categories have active listings for the explore page.
 */
class ListingsSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        // Get categories
        $categories = Category::where('is_active', true)->get();
        
        if ($categories->isEmpty()) {
            $this->command->warn('No active categories found. Please run CategorySeeder first.');
            return;
        }

        // Get providers
        $providers = Provider::where('is_active', true)
            ->where('is_verified', true)
            ->get();

        if ($providers->isEmpty()) {
            $this->command->warn('No active providers found. Please run ProviderSeeder first.');
            return;
        }

        // Get locations
        $locations = Location::where('is_active', true)->get();
        
        if ($locations->isEmpty()) {
            $this->command->warn('No active locations found. Please run LocationsSeeder first.');
            return;
        }

        $provider = $providers->first();
        $location = $locations->first();

        // Seed at least one listing per category
        foreach ($categories as $category) {
            $slug = Str::slug($category->name);
            
            // Check if category already has active listings
            $existingListing = Listing::where('category_id', $category->id)
                ->where('status', Listing::STATUS_PUBLISHED)
                ->where('is_active', true)
                ->first();

            if ($existingListing) {
                $this->command->info("Category '{$category->name}' already has active listings. Skipping...");
                continue;
            }

            // Create listing based on category type
            $listingData = $this->getListingDataForCategory($category, $provider, $location);
            
            $listing = Listing::updateOrCreate(
                [
                    'category_id' => $category->id,
                    'provider_id' => $provider->id,
                    'title' => $listingData['title'],
                ],
                array_merge($listingData, [
                    'id' => Str::uuid()->toString(),
                    'status' => Listing::STATUS_PUBLISHED,
                    'is_active' => true,
                ])
            );

            // Generate slots for the listing based on scheduling_mode
            $listing->syncSlots();

            $this->command->info("Created listing '{$listingData['title']}' for category '{$category->name}' with slots.");
        }

        $this->command->info('Listings seeded successfully. Each category now has at least one active listing.');
    }

    /**
     * Get listing data based on category.
     */
    private function getListingDataForCategory(Category $category, Provider $provider, Location $location): array
    {
        $slug = Str::slug($category->name);
        
        // Base data for all listings
        $baseData = [
            'provider_id' => $provider->id,
            'category_id' => $category->id,
            'location_id' => $location->id,
            'format' => 'in_person',
            'area' => $location->slug,
            'venue_name' => $location->name . ' Business Center',
            'venue_address' => $location->name . ', Cairo, Egypt',
            'price' => 500.00,
            'original_price' => 750.00,
            'currency' => 'EGP',
            'rating_average' => 4.5,
            'rating_count' => 10,
        ];

        // Category-specific data
        switch ($slug) {
            case 'events':
                $eventDate = now()->addDays(7);
                return array_merge($baseData, [
                    'title' => 'Career Growth Workshop',
                    'subtitle' => 'Build Your Professional Network',
                    'description' => 'Join us for an interactive workshop on career development and networking strategies. Learn from industry experts and connect with like-minded professionals.',
                    'cover_image_url' => 'https://images.unsplash.com/photo-1521737604893-d14cc237f11d?w=800',
                    'category' => 'career',
                    'tags' => ['networking', 'professional', 'workshop', 'career'],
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
                ]);

            case 'consultations':
                return array_merge($baseData, [
                    'title' => '1:1 Career Consultation',
                    'subtitle' => 'Personalized Career Guidance',
                    'description' => 'Get personalized advice on your career path, job search strategies, and professional development. One-on-one sessions tailored to your needs.',
                    'cover_image_url' => 'https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=800',
                    'category' => 'career',
                    'tags' => ['career', 'consultation', 'guidance', 'personalized'],
                    'max_capacity' => 1, // Consultations are 1-on-1
                    'duration_minutes' => 60,
                    'scheduling_mode' => 'availability',
                    'schedule_data' => [
                        'session_duration' => 60, // 60 minutes per session
                        'weekly_slots' => [
                            [
                                'day' => 'monday',
                                'start_time' => '10:00:00',
                                'end_time' => '17:00:00',
                                'capacity' => 1,
                            ],
                            [
                                'day' => 'wednesday',
                                'start_time' => '10:00:00',
                                'end_time' => '17:00:00',
                                'capacity' => 1,
                            ],
                            [
                                'day' => 'friday',
                                'start_time' => '10:00:00',
                                'end_time' => '17:00:00',
                                'capacity' => 1,
                            ],
                        ],
                    ],
                    'is_featured' => false,
                ]);

            case 'courses':
                $courseStartDate = now()->addDays(14);
                $courseEndDate = $courseStartDate->copy()->addDays(21); // 3 weeks course
                return array_merge($baseData, [
                    'title' => 'Intro to UX Design',
                    'subtitle' => 'Learn Design Fundamentals',
                    'description' => 'A comprehensive introduction to UX design principles, user research, wireframing, and prototyping. Perfect for beginners looking to start a career in design.',
                    'cover_image_url' => 'https://images.unsplash.com/photo-1561070791-2526d30994b5?w=800',
                    'category' => 'design',
                    'tags' => ['design', 'ux', 'course', 'beginner'],
                    'max_capacity' => 20,
                    'current_bookings' => 8,
                    'scheduling_mode' => 'date_range',
                    'schedule_data' => [
                        'start_date' => $courseStartDate->format('Y-m-d'),
                        'end_date' => $courseEndDate->format('Y-m-d'),
                        'daily_start_time' => '18:00:00',
                        'daily_end_time' => '20:00:00',
                    ],
                    'start_date' => $courseStartDate->format('Y-m-d'),
                    'end_date' => $courseEndDate->format('Y-m-d'),
                    'start_time' => '18:00',
                    'end_time' => '20:00',
                    'is_featured' => true,
                ]);

            default:
                // Generic listing for any other category
                $defaultDate = now()->addDays(10);
                return array_merge($baseData, [
                    'title' => $category->name . ' Experience',
                    'subtitle' => 'Explore ' . $category->name,
                    'description' => 'Discover opportunities in ' . $category->name . '. Join our upcoming experience and learn from industry experts.',
                    'cover_image_url' => 'https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=800',
                    'category' => Str::slug($category->name),
                    'tags' => [Str::slug($category->name)],
                    'max_capacity' => 20,
                    'scheduling_mode' => 'single_date',
                    'schedule_data' => [
                        'start_datetime' => $defaultDate->format('Y-m-d') . ' 10:00:00',
                        'end_datetime' => $defaultDate->format('Y-m-d') . ' 12:00:00',
                    ],
                    'start_date' => $defaultDate->format('Y-m-d'),
                    'end_date' => $defaultDate->format('Y-m-d'),
                    'start_time' => '10:00',
                    'end_time' => '12:00',
                    'is_featured' => false,
                ]);
        }
    }
}
