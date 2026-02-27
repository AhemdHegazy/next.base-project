<?php

namespace Database\Factories;

use App\Models\Listing;
use App\Models\Provider;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\Listing>
 */
class ListingFactory extends Factory
{
    protected $model = Listing::class;

    public function definition(): array
    {
        return [
            'provider_id' => Provider::factory(),
            'type' => fake()->randomElement(['event', 'consultation']),
            'status' => 'published',
            'title' => fake()->sentence(),
            'subtitle' => fake()->sentence(),
            'description' => fake()->paragraph(),
            'cover_image_url' => fake()->imageUrl(),
            'gallery_urls' => [],
            'category' => fake()->randomElement(['career', 'tech', 'wellbeing']),
            'tags' => ['tag1', 'tag2'],
            'format' => 'in_person',
            'area' => 'maadi',
            'venue_name' => fake()->company(),
            'venue_address' => fake()->address(),
            'price' => fake()->randomFloat(2, 100, 1000),
            'original_price' => null,
            'currency' => 'EGP',
            'max_capacity' => fake()->numberBetween(10, 50),
            'current_bookings' => 0,
            'duration_minutes' => null,
            'schedule_type' => 'single',
            'start_date' => now()->addDays(7),
            'end_date' => now()->addDays(7),
            'start_time' => '10:00',
            'end_time' => '14:00',
            'is_featured' => false,
            'rating_average' => 0,
            'rating_count' => 0,
        ];
    }
}
