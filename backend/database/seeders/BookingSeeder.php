<?php

namespace Database\Seeders;

use App\Models\Booking;
use App\Models\Listing;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class BookingSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $users = User::where('email', '!=', 'provider1@example.com')
            ->where('email', '!=', 'provider2@example.com')
            ->get();

        $listings = Listing::where('status', 'published')->get();

        if ($users->isEmpty() || $listings->isEmpty()) {
            $this->command->warn('No users or listings found. Please run UserSeeder and ListingSeeder first.');
            return;
        }

        $user = $users->first();
        
        // Get listings with available slots
        $listingsWithSlots = Listing::where('status', 'published')
            ->whereHas('slots', function ($query) {
                $query->where('slot_date', '>=', now()->toDateString())
                      ->where('is_available', true)
                      ->whereColumn('current_bookings', '<', 'capacity');
            })
            ->get();

        if ($listingsWithSlots->isEmpty()) {
            $this->command->warn('No listings with available slots found. Please ensure listings have slots generated.');
            return;
        }

        // Booking for first available listing with slots
        $listing = $listingsWithSlots->first();
        $availableSlot = $listing->slots()
            ->where('slot_date', '>=', now()->toDateString())
            ->where('is_available', true)
            ->whereColumn('current_bookings', '<', 'capacity')
            ->orderBy('slot_date')
            ->orderBy('start_time')
            ->first();

        if ($availableSlot) {
            $checkinCode = str_pad((string) rand(100000, 999999), 6, '0', STR_PAD_LEFT);
            
            Booking::create([
                'id' => Str::uuid()->toString(),
                'user_id' => $user->id,
                'listing_id' => $listing->id,
                'provider_id' => $listing->provider_id,
                'listing_slot_id' => $availableSlot->id, // CRITICAL: Use listing_slot_id
                'status' => 'confirmed',
                'booking_date' => $availableSlot->slot_date->format('Y-m-d'),
                'booking_time' => $availableSlot->start_time,
                'checkin_code' => $checkinCode,
                'qr_code_data' => 'https://api.qrserver.com/v1/create-qr-code/?data=' . urlencode('CHECKIN-' . $checkinCode),
                'booked_at' => now(),
                'amount_paid' => $listing->price ?? 0,
                'payment_status' => 'paid',
                'payment_method' => 'on_site',
                'attendee_count' => 1,
                'notes' => 'Looking forward to the event!',
            ]);

            // Increment slot and listing booked counts
            $availableSlot->increment('current_bookings');
            $listing->increment('current_bookings');

            $this->command->info("Created booking for listing '{$listing->title}' with slot on {$availableSlot->slot_date->format('Y-m-d')}.");
        } else {
            $this->command->warn("No available slots found for listing '{$listing->title}'.");
        }
    }
}
