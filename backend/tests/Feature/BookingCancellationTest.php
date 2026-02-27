<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Listing;
use App\Models\ListingOccurrence;
use App\Models\Provider;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class BookingCancellationTest extends TestCase
{
    use RefreshDatabase;

    protected User $user;
    protected User $otherUser;
    protected Listing $listing;
    protected ListingOccurrence $occurrence;
    protected Provider $provider;

    protected function setUp(): void
    {
        parent::setUp();

        // Create user (booking owner)
        $this->user = User::create([
            'name' => 'Test User',
            'email' => 'test@example.com',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);

        // Create other user (should not be able to cancel)
        $this->otherUser = User::create([
            'name' => 'Other User',
            'email' => 'other@example.com',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);

        // Create provider and listing
        $providerUser = User::create([
            'name' => 'Provider User',
            'email' => 'provider@example.com',
            'password' => Hash::make('password'),
            'role' => 'provider',
        ]);

        $this->provider = Provider::create([
            'user_id' => $providerUser->id,
            'display_name' => 'Test Provider',
            'verification_status' => 'verified',
            'is_active' => true,
            'is_verified' => true,
        ]);

        $this->listing = Listing::create([
            'provider_id' => $this->provider->id,
            'type' => 'event',
            'status' => 'published',
            'title' => 'Test Event',
            'category' => 'career',
            'price' => 500,
            'currency' => 'EGP',
            'max_capacity' => 10,
            'current_bookings' => 1, // One booking exists
            'start_date' => now()->addDays(7),
            'end_date' => now()->addDays(7),
            'start_time' => '10:00',
            'end_time' => '14:00',
        ]);

        // Create occurrence
        $this->occurrence = ListingOccurrence::create([
            'listing_id' => $this->listing->id,
            'occurrence_date' => now()->addDays(7),
            'start_time' => '10:00',
            'end_time' => '14:00',
            'max_capacity' => 10,
            'current_bookings' => 1, // One booking exists
            'is_available' => true,
        ]);
    }

    /**
     * Test that user can cancel their own pending booking.
     */
    public function test_user_can_cancel_own_pending_booking(): void
    {
        $booking = Booking::create([
            'user_id' => $this->user->id,
            'listing_id' => $this->listing->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $this->occurrence->id,
            'status' => 'pending',
            'booking_date' => now()->addDays(7),
            'booking_time' => '10:00',
            'checkin_code' => '123456',
            'booked_at' => now(),
            'amount_paid' => 500,
            'payment_status' => 'pending',
            'payment_method' => 'on_site',
            'attendee_count' => 1,
        ]);

        $token = JWTAuth::fromUser($this->user);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/bookings/{$booking->id}/cancel");

        $response->assertStatus(200);
        $response->assertJson([
            'success' => true,
            'data' => [
                'booking' => [
                    'id' => $booking->id,
                    'status' => 'cancelled',
                ],
            ],
        ]);

        // Verify booking is cancelled
        $booking->refresh();
        $this->assertEquals('cancelled', $booking->status);
        $this->assertNotNull($booking->cancelled_at);
        $this->assertNull($booking->deleted_at); // No hard delete
    }

    /**
     * Test that user can cancel their own confirmed booking.
     */
    public function test_user_can_cancel_own_confirmed_booking(): void
    {
        $booking = Booking::create([
            'user_id' => $this->user->id,
            'listing_id' => $this->listing->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $this->occurrence->id,
            'status' => 'confirmed',
            'booking_date' => now()->addDays(7),
            'booking_time' => '10:00',
            'checkin_code' => '123456',
            'booked_at' => now(),
            'amount_paid' => 500,
            'payment_status' => 'pending',
            'payment_method' => 'on_site',
            'attendee_count' => 1,
        ]);

        $token = JWTAuth::fromUser($this->user);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/bookings/{$booking->id}/cancel");

        $response->assertStatus(200);
        $response->assertJson([
            'success' => true,
            'data' => [
                'booking' => [
                    'id' => $booking->id,
                    'status' => 'cancelled',
                ],
            ],
        ]);

        // Verify booking is cancelled
        $booking->refresh();
        $this->assertEquals('cancelled', $booking->status);
        $this->assertNotNull($booking->cancelled_at);

        // Verify capacity counters are decremented (only for confirmed bookings)
        $this->occurrence->refresh();
        $this->listing->refresh();
        $this->assertEquals(0, $this->occurrence->current_bookings);
        $this->assertEquals(0, $this->listing->current_bookings);
    }

    /**
     * Test that user cannot cancel another user's booking.
     */
    public function test_user_cannot_cancel_another_user_booking(): void
    {
        $booking = Booking::create([
            'user_id' => $this->otherUser->id,
            'listing_id' => $this->listing->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $this->occurrence->id,
            'status' => 'confirmed',
            'booking_date' => now()->addDays(7),
            'booking_time' => '10:00',
            'checkin_code' => '123456',
            'booked_at' => now(),
            'amount_paid' => 500,
            'payment_status' => 'pending',
            'payment_method' => 'on_site',
            'attendee_count' => 1,
        ]);

        $token = JWTAuth::fromUser($this->user);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/bookings/{$booking->id}/cancel");

        $response->assertStatus(404); // Booking not found (filtered by user_id)
    }

    /**
     * Test that user cannot cancel a completed booking.
     */
    public function test_user_cannot_cancel_completed_booking(): void
    {
        $booking = Booking::create([
            'user_id' => $this->user->id,
            'listing_id' => $this->listing->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $this->occurrence->id,
            'status' => 'completed',
            'booking_date' => now()->subDays(7),
            'booking_time' => '10:00',
            'checkin_code' => '123456',
            'booked_at' => now()->subDays(8),
            'amount_paid' => 500,
            'payment_status' => 'paid',
            'payment_method' => 'on_site',
            'attendee_count' => 1,
        ]);

        $token = JWTAuth::fromUser($this->user);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/bookings/{$booking->id}/cancel");

        $response->assertStatus(403); // Forbidden by policy
    }

    /**
     * Test that cancellation is idempotent (safe to retry).
     */
    public function test_cancellation_is_idempotent(): void
    {
        $booking = Booking::create([
            'user_id' => $this->user->id,
            'listing_id' => $this->listing->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $this->occurrence->id,
            'status' => 'confirmed',
            'booking_date' => now()->addDays(7),
            'booking_time' => '10:00',
            'checkin_code' => '123456',
            'booked_at' => now(),
            'amount_paid' => 500,
            'payment_status' => 'pending',
            'payment_method' => 'on_site',
            'attendee_count' => 1,
        ]);

        $token = JWTAuth::fromUser($this->user);

        // First cancellation
        $response1 = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/bookings/{$booking->id}/cancel");

        $response1->assertStatus(200);
        $cancelledAt1 = $response1->json('data.booking.cancelled_at');

        // Second cancellation (idempotent retry)
        $response2 = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/bookings/{$booking->id}/cancel");

        $response2->assertStatus(200); // Should succeed, not error
        $cancelledAt2 = $response2->json('data.booking.cancelled_at');

        // Should return same cancelled_at timestamp
        $this->assertEquals($cancelledAt1, $cancelledAt2);

        // Verify booking is still cancelled
        $booking->refresh();
        $this->assertEquals('cancelled', $booking->status);
    }

    /**
     * Test that cancellation sets cancelled_at timestamp.
     */
    public function test_cancellation_sets_cancelled_at_timestamp(): void
    {
        $booking = Booking::create([
            'user_id' => $this->user->id,
            'listing_id' => $this->listing->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $this->occurrence->id,
            'status' => 'confirmed',
            'booking_date' => now()->addDays(7),
            'booking_time' => '10:00',
            'checkin_code' => '123456',
            'booked_at' => now(),
            'amount_paid' => 500,
            'payment_status' => 'pending',
            'payment_method' => 'on_site',
            'attendee_count' => 1,
            'cancelled_at' => null,
        ]);

        $this->assertNull($booking->cancelled_at);

        $token = JWTAuth::fromUser($this->user);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/bookings/{$booking->id}/cancel");

        $response->assertStatus(200);

        $booking->refresh();
        $this->assertNotNull($booking->cancelled_at);
        $this->assertInstanceOf(\Carbon\Carbon::class, $booking->cancelled_at);
    }

    /**
     * Test that cancellation does not hard delete the booking.
     */
    public function test_cancellation_does_not_hard_delete(): void
    {
        $booking = Booking::create([
            'user_id' => $this->user->id,
            'listing_id' => $this->listing->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $this->occurrence->id,
            'status' => 'confirmed',
            'booking_date' => now()->addDays(7),
            'booking_time' => '10:00',
            'checkin_code' => '123456',
            'booked_at' => now(),
            'amount_paid' => 500,
            'payment_status' => 'pending',
            'payment_method' => 'on_site',
            'attendee_count' => 1,
        ]);

        $bookingId = $booking->id;

        $token = JWTAuth::fromUser($this->user);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/bookings/{$bookingId}/cancel");

        $response->assertStatus(200);

        // Verify booking still exists in database (not hard deleted)
        $this->assertDatabaseHas('bookings', [
            'id' => $bookingId,
            'status' => 'cancelled',
        ]);

        // Verify soft delete is not used (deleted_at should be null)
        $booking->refresh();
        $this->assertNull($booking->deleted_at);
    }

    /**
     * Test that pending booking cancellation does not decrement capacity.
     */
    public function test_pending_booking_cancellation_does_not_decrement_capacity(): void
    {
        // Reset capacity counters
        $this->listing->update(['current_bookings' => 0]);
        $this->occurrence->update(['current_bookings' => 0]);

        $booking = Booking::create([
            'user_id' => $this->user->id,
            'listing_id' => $this->listing->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $this->occurrence->id,
            'status' => 'pending', // Pending status
            'booking_date' => now()->addDays(7),
            'booking_time' => '10:00',
            'checkin_code' => '123456',
            'booked_at' => now(),
            'amount_paid' => 500,
            'payment_status' => 'pending',
            'payment_method' => 'on_site',
            'attendee_count' => 1,
        ]);

        $token = JWTAuth::fromUser($this->user);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/bookings/{$booking->id}/cancel");

        $response->assertStatus(200);

        // Verify capacity counters are NOT decremented (pending bookings never incremented capacity)
        $this->occurrence->refresh();
        $this->listing->refresh();
        $this->assertEquals(0, $this->occurrence->current_bookings);
        $this->assertEquals(0, $this->listing->current_bookings);
    }

    /**
     * Test that unauthenticated user cannot cancel booking.
     */
    public function test_unauthenticated_user_cannot_cancel_booking(): void
    {
        $booking = Booking::create([
            'user_id' => $this->user->id,
            'listing_id' => $this->listing->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $this->occurrence->id,
            'status' => 'confirmed',
            'booking_date' => now()->addDays(7),
            'booking_time' => '10:00',
            'checkin_code' => '123456',
            'booked_at' => now(),
            'amount_paid' => 500,
            'payment_status' => 'pending',
            'payment_method' => 'on_site',
            'attendee_count' => 1,
        ]);

        $response = $this->postJson("/api/v1/bookings/{$booking->id}/cancel");

        $response->assertStatus(401); // Unauthorized
    }
}

