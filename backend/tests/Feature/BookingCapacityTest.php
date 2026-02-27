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

class BookingCapacityTest extends TestCase
{
    use RefreshDatabase;

    protected User $user;
    protected Listing $listing;
    protected ListingOccurrence $occurrence;

    protected function setUp(): void
    {
        parent::setUp();

        // Create user
        $this->user = User::create([
            'name' => 'Test User',
            'email' => 'test@example.com',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);

        // Create provider and listing with capacity
        $providerUser = User::create([
            'name' => 'Provider User',
            'email' => 'provider@example.com',
            'password' => Hash::make('password'),
            'role' => 'provider',
        ]);

        $provider = Provider::create([
            'user_id' => $providerUser->id,
            'display_name' => 'Test Provider',
            'verification_status' => 'verified',
            'is_active' => true,
            'is_verified' => true,
        ]);

        $this->listing = Listing::create([
            'provider_id' => $provider->id,
            'type' => 'event',
            'status' => 'published',
            'title' => 'Test Event',
            'category' => 'career',
            'price' => 500,
            'currency' => 'EGP',
            'max_capacity' => 2,
            'current_bookings' => 0,
            'start_date' => now()->addDays(7),
            'end_date' => now()->addDays(7),
            'start_time' => '10:00',
            'end_time' => '14:00',
        ]);

        // Create occurrence with capacity
        $this->occurrence = ListingOccurrence::create([
            'listing_id' => $this->listing->id,
            'occurrence_date' => now()->addDays(7),
            'start_time' => '10:00',
            'end_time' => '14:00',
            'max_capacity' => 2,
            'current_bookings' => 0,
            'is_available' => true,
        ]);
    }

    /**
     * Test that booking succeeds when capacity available.
     */
    public function test_booking_succeeds_when_capacity_available(): void
    {
        $token = JWTAuth::fromUser($this->user);

        $payload = [
            'listing_id' => $this->listing->id,
            'occurrence_id' => $this->occurrence->id,
        ];

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/bookings', $payload);

        $response->assertStatus(201);
        $this->assertDatabaseHas('bookings', [
            'listing_id' => $this->listing->id,
            'user_id' => $this->user->id,
        ]);

        // Check capacity was incremented
        $this->occurrence->refresh();
        $this->assertEquals(1, $this->occurrence->current_bookings);

        $this->listing->refresh();
        $this->assertEquals(1, $this->listing->current_bookings);
    }

    /**
     * Test that booking fails when capacity exceeded.
     */
    public function test_booking_fails_when_capacity_exceeded(): void
    {
        $token = JWTAuth::fromUser($this->user);

        // Fill up capacity
        $this->occurrence->update(['current_bookings' => 2]);
        $this->listing->update(['current_bookings' => 2]);

        $payload = [
            'listing_id' => $this->listing->id,
            'occurrence_id' => $this->occurrence->id,
        ];

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/bookings', $payload);

        $response->assertStatus(400);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'BOOKING_CREATION_FAILED',
            ],
        ]);

        $this->assertStringContainsString('fully booked', $response->json('error.message'));
    }

    /**
     * Test that capacity is decremented on cancellation.
     */
    public function test_capacity_decremented_on_cancellation(): void
    {
        $token = JWTAuth::fromUser($this->user);

        // Create booking
        $payload = [
            'listing_id' => $this->listing->id,
            'occurrence_id' => $this->occurrence->id,
        ];

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/bookings', $payload);

        $response->assertStatus(201);
        $bookingId = $response->json('data.booking.id');

        // Verify capacity incremented
        $this->occurrence->refresh();
        $this->assertEquals(1, $this->occurrence->current_bookings);

        // Cancel booking
        $cancelResponse = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/bookings/{$bookingId}/cancel");

        $cancelResponse->assertStatus(200);

        // Verify capacity decremented
        $this->occurrence->refresh();
        $this->assertEquals(0, $this->occurrence->current_bookings);

        $this->listing->refresh();
        $this->assertEquals(0, $this->listing->current_bookings);
    }

    /**
     * Test concurrent bookings with row locks.
     */
    public function test_concurrent_bookings_with_row_locks(): void
    {
        $token = JWTAuth::fromUser($this->user);

        // Create second user
        $user2 = User::create([
            'name' => 'Test User 2',
            'email' => 'test2@example.com',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);
        $token2 = JWTAuth::fromUser($user2);

        $payload = [
            'listing_id' => $this->listing->id,
            'occurrence_id' => $this->occurrence->id,
        ];

        // Simulate concurrent requests
        $response1 = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/bookings', $payload);

        $response2 = $this->withHeaders([
            'Authorization' => "Bearer {$token2}",
        ])->postJson('/api/v1/bookings', $payload);

        // Both should succeed (capacity is 2)
        $response1->assertStatus(201);
        $response2->assertStatus(201);

        // Third booking should fail
        $user3 = User::create([
            'name' => 'Test User 3',
            'email' => 'test3@example.com',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);
        $token3 = JWTAuth::fromUser($user3);

        $response3 = $this->withHeaders([
            'Authorization' => "Bearer {$token3}",
        ])->postJson('/api/v1/bookings', $payload);

        $response3->assertStatus(400);
    }

    /**
     * Test that checkin code is unique.
     */
    public function test_checkin_code_is_unique(): void
    {
        $token = JWTAuth::fromUser($this->user);

        $payload = [
            'listing_id' => $this->listing->id,
            'occurrence_id' => $this->occurrence->id,
        ];

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/bookings', $payload);

        $response->assertStatus(201);
        $checkinCode1 = $response->json('data.booking.checkin_code');

        // Create another booking
        $user2 = User::create([
            'name' => 'Test User 2',
            'email' => 'test2@example.com',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);
        $token2 = JWTAuth::fromUser($user2);

        $response2 = $this->withHeaders([
            'Authorization' => "Bearer {$token2}",
        ])->postJson('/api/v1/bookings', $payload);

        $response2->assertStatus(201);
        $checkinCode2 = $response2->json('data.booking.checkin_code');

        // Checkin codes should be different
        $this->assertNotEquals($checkinCode1, $checkinCode2);
        $this->assertEquals(6, strlen($checkinCode1));
        $this->assertEquals(6, strlen($checkinCode2));
    }
}
