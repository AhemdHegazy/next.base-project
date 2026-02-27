<?php

namespace Database\Factories;

use App\Models\Listing;
use App\Models\ListingOccurrence;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\ListingOccurrence>
 */
class ListingOccurrenceFactory extends Factory
{
    protected $model = ListingOccurrence::class;

    public function definition(): array
    {
        return [
            'listing_id' => Listing::factory(),
            'occurrence_date' => now()->addDays(7),
            'start_time' => '10:00',
            'end_time' => '14:00',
            'max_capacity' => fake()->numberBetween(10, 50),
            'current_bookings' => 0,
            'is_available' => true,
        ];
    }
}
