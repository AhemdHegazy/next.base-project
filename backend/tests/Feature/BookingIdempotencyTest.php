<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\IdempotencyKey;
use App\Models\Listing;
use App\Models\ListingOccurrence;
use App\Models\Provider;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class BookingIdempotencyTest extends TestCase
{
    use RefreshDatabase;

    protected User $user;
    protected Listing $listing;
    protected ListingOccurrence $occurrence;
    protected string $idempotencyKey;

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

        // Create provider and listing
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
            'max_capacity' => 10,
            'current_bookings' => 0,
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
            'current_bookings' => 0,
            'is_available' => true,
        ]);

        $this->idempotencyKey = 'test-idempotency-key-' . uniqid();
    }

    /**
     * Test that duplicate requests with same idempotency key return same response.
     */
    public function test_duplicate_request_with_same_idempotency_key_returns_cached_response(): void
    {
        $token = JWTAuth::fromUser($this->user);

        $payload = [
            'listing_id' => $this->listing->id,
            'occurrence_id' => $this->occurrence->id,
        ];

        // First request
        $response1 = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
            'Idempotency-Key' => $this->idempotencyKey,
        ])->postJson('/api/v1/bookings', $payload);

        $response1->assertStatus(201);
        $bookingId1 = $response1->json('data.booking.id');

        // Second request with same idempotency key
        $response2 = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
            'Idempotency-Key' => $this->idempotencyKey,
        ])->postJson('/api/v1/bookings', $payload);

        $response2->assertStatus(201);
        $bookingId2 = $response2->json('data.booking.id');

        // Should return same booking ID
        $this->assertEquals($bookingId1, $bookingId2);

        // Should only have one booking in database
        $this->assertEquals(1, Booking::where('id', $bookingId1)->count());
    }

    /**
     * Test that different request with same idempotency key returns error.
     */
    public function test_different_request_with_same_idempotency_key_returns_error(): void
    {
        $token = JWTAuth::fromUser($this->user);

        $payload1 = [
            'listing_id' => $this->listing->id,
            'occurrence_id' => $this->occurrence->id,
        ];

        // First request
        $response1 = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
            'Idempotency-Key' => $this->idempotencyKey,
        ])->postJson('/api/v1/bookings', $payload1);

        $response1->assertStatus(201);

        // Second request with different payload but same key
        $payload2 = [
            'listing_id' => $this->listing->id,
            'occurrence_id' => $this->occurrence->id,
            'notes' => 'Different notes',
        ];

        $response2 = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
            'Idempotency-Key' => $this->idempotencyKey,
        ])->postJson('/api/v1/bookings', $payload2);

        $response2->assertStatus(409);
        $response2->assertJson([
            'success' => false,
            'error' => [
                'code' => 'IDEMPOTENCY_KEY_MISMATCH',
            ],
        ]);
    }

    /**
     * Test that idempotency key is stored in database.
     */
    public function test_idempotency_key_is_stored_in_database(): void
    {
        $token = JWTAuth::fromUser($this->user);

        $payload = [
            'listing_id' => $this->listing->id,
            'occurrence_id' => $this->occurrence->id,
        ];

        $this->withHeaders([
            'Authorization' => "Bearer {$token}",
            'Idempotency-Key' => $this->idempotencyKey,
        ])->postJson('/api/v1/bookings', $payload);

        $this->assertDatabaseHas('idempotency_keys', [
            'key' => $this->idempotencyKey,
            'user_id' => $this->user->id,
            'route' => '/api/v1/bookings',
        ]);
    }

    /**
     * Test that booking is created without idempotency key.
     */
    public function test_booking_created_without_idempotency_key(): void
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
    }
}
