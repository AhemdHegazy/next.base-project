<?php

namespace Database\Seeders;

use App\Models\Booking;
use App\Models\Review;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class ReviewSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        // Get completed bookings
        $completedBookings = Booking::where('status', 'completed')
            ->orWhere('status', 'confirmed')
            ->get();

        if ($completedBookings->isEmpty()) {
            // Create a review for a confirmed booking
            $booking = Booking::where('status', 'confirmed')->first();
            
            if ($booking) {
                Review::create([
                    'id' => Str::uuid()->toString(),
                    'booking_id' => $booking->id,
                    'user_id' => $booking->user_id,
                    'listing_id' => $booking->listing_id,
                    'provider_id' => $booking->provider_id,
                    'rating' => 5,
                    'comment' => 'Great workshop! Very informative and well-organized.',
                    'tags' => ['helpful', 'engaging', 'clear'],
                    'is_flagged' => false,
                ]);
            }
        } else {
            foreach ($completedBookings->take(2) as $booking) {
                Review::create([
                    'id' => Str::uuid()->toString(),
                    'booking_id' => $booking->id,
                    'user_id' => $booking->user_id,
                    'listing_id' => $booking->listing_id,
                    'provider_id' => $booking->provider_id,
                    'rating' => rand(4, 5),
                    'comment' => 'Excellent experience. Highly recommended!',
                    'tags' => ['helpful', 'professional'],
                    'is_flagged' => false,
                ]);
            }
        }
    }
}
