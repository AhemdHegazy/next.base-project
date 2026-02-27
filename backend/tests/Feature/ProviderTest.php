<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\ConsultationSlot;
use App\Models\Listing;
use App\Models\ListingOccurrence;
use App\Models\Provider;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class ProviderTest extends TestCase
{
    use RefreshDatabase;

    protected User $providerUser;
    protected User $otherProviderUser;
    protected Provider $provider;
    protected Provider $otherProvider;
    protected Listing $listing;
    protected Listing $otherProviderListing;
    protected User $user;
    protected Booking $booking;
    protected Booking $otherProviderBooking;

    protected function setUp(): void
    {
        parent::setUp();

        // Create provider user
        $this->providerUser = User::create([
            'name' => 'Provider User',
            'email' => 'provider@example.com',
            'password' => Hash::make('password'),
            'role' => 'provider',
        ]);

        $this->provider = Provider::create([
            'user_id' => $this->providerUser->id,
            'display_name' => 'Test Provider',
            'verification_status' => 'verified',
            'is_active' => true,
            'is_verified' => true,
        ]);

        // Create another provider for authorization tests
        $this->otherProviderUser = User::create([
            'name' => 'Other Provider',
            'email' => 'otherprovider@example.com',
            'password' => Hash::make('password'),
            'role' => 'provider',
        ]);

        $this->otherProvider = Provider::create([
            'user_id' => $this->otherProviderUser->id,
            'display_name' => 'Other Provider',
            'verification_status' => 'verified',
            'is_active' => true,
            'is_verified' => true,
        ]);

        // Create a listing for the provider
        $this->listing = Listing::create([
            'provider_id' => $this->provider->id,
            'type' => 'event',
            'status' => 'draft',
            'title' => 'Test Event',
            'category' => 'career',
            'format' => 'in_person',
            'price' => 500,
            'currency' => 'EGP',
            'max_capacity' => 50,
        ]);

        // Create a listing for the other provider
        $this->otherProviderListing = Listing::create([
            'provider_id' => $this->otherProvider->id,
            'type' => 'event',
            'status' => 'published',
            'title' => 'Other Provider Event',
            'category' => 'tech',
            'format' => 'online',
            'price' => 300,
            'currency' => 'EGP',
            'max_capacity' => 30,
        ]);

        // Create a user for booking tests
        $this->user = User::create([
            'name' => 'Test User',
            'email' => 'user@example.com',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);

        // Create an occurrence for the listing
        $occurrence = ListingOccurrence::create([
            'listing_id' => $this->listing->id,
            'occurrence_date' => now()->addDays(7),
            'start_time' => '10:00',
            'end_time' => '14:00',
            'max_capacity' => 50,
            'current_bookings' => 0,
            'is_available' => true,
        ]);

        // Create a booking for provider's listing
        $this->booking = Booking::create([
            'user_id' => $this->user->id,
            'listing_id' => $this->listing->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $occurrence->id,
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

        // Create a booking for other provider's listing
        $otherOccurrence = ListingOccurrence::create([
            'listing_id' => $this->otherProviderListing->id,
            'occurrence_date' => now()->addDays(7),
            'start_time' => '15:00',
            'end_time' => '17:00',
            'max_capacity' => 30,
            'current_bookings' => 0,
            'is_available' => true,
        ]);

        $this->otherProviderBooking = Booking::create([
            'user_id' => $this->user->id,
            'listing_id' => $this->otherProviderListing->id,
            'provider_id' => $this->otherProvider->id,
            'listing_occurrence_id' => $otherOccurrence->id,
            'status' => 'confirmed',
            'booking_date' => now()->addDays(7),
            'booking_time' => '15:00',
            'checkin_code' => '999999',
            'booked_at' => now(),
            'amount_paid' => 300,
            'payment_status' => 'pending',
            'payment_method' => 'on_site',
            'attendee_count' => 1,
        ]);
    }

    /**
     * Test provider can create draft listing.
     */
    public function test_provider_can_create_draft_listing(): void
    {
        $token = JWTAuth::fromUser($this->providerUser);

        $payload = [
            'type' => 'event',
            'title' => 'New Workshop',
            'category' => 'tech',
            'format' => 'online',
            'price' => 200,
            'currency' => 'EGP',
            'max_capacity' => 25,
        ];

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/provider/listings', $payload);

        // Assert response
        $response->assertStatus(201);
        $response->assertJsonStructure([
            'success',
            'data' => [
                'listing' => [
                    'id',
                    'type',
                    'title',
                    'status',
                    'category',
                    'format',
                    'price',
                    'currency',
                ],
            ],
            'message',
        ]);

        // Assert response payload
        $response->assertJson([
            'success' => true,
            'data' => [
                'listing' => [
                    'type' => 'event',
                    'title' => 'New Workshop',
                    'status' => 'draft',
                    'category' => 'tech',
                    'format' => 'online',
                    'price' => 200.0,
                    'currency' => 'EGP',
                ],
            ],
        ]);

        $listingId = $response->json('data.listing.id');

        // Assert DB state
        $this->assertDatabaseHas('listings', [
            'id' => $listingId,
            'provider_id' => $this->provider->id,
            'type' => 'event',
            'status' => 'draft',
            'title' => 'New Workshop',
            'category' => 'tech',
            'format' => 'online',
            'price' => 200,
            'currency' => 'EGP',
            'max_capacity' => 25,
        ]);

        // Verify listing belongs to provider
        $listing = Listing::find($listingId);
        $this->assertEquals($this->provider->id, $listing->provider_id);
    }

    /**
     * Test provider can update own listing.
     */
    public function test_provider_can_update_own_listing(): void
    {
        $token = JWTAuth::fromUser($this->providerUser);

        $payload = [
            'title' => 'Updated Event Title',
            'price' => 600,
            'description' => 'Updated description',
        ];

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->putJson("/api/v1/provider/listings/{$this->listing->id}", $payload);

        // Assert response
        $response->assertStatus(200);
        $response->assertJsonStructure([
            'success',
            'data' => [
                'listing' => [
                    'id',
                    'title',
                    'price',
                    'description',
                ],
            ],
            'message',
        ]);

        // Assert response payload
        $response->assertJson([
            'success' => true,
            'data' => [
                'listing' => [
                    'id' => $this->listing->id,
                    'title' => 'Updated Event Title',
                    'price' => 600.0,
                    'description' => 'Updated description',
                ],
            ],
        ]);

        // Assert DB state
        $this->assertDatabaseHas('listings', [
            'id' => $this->listing->id,
            'provider_id' => $this->provider->id,
            'title' => 'Updated Event Title',
            'price' => 600,
            'description' => 'Updated description',
        ]);

        // Verify other fields unchanged
        $listing = Listing::find($this->listing->id);
        $this->assertEquals('event', $listing->type);
        $this->assertEquals('draft', $listing->status);
        $this->assertEquals('career', $listing->category);
    }

    /**
     * Test provider cannot update another provider's listing.
     */
    public function test_provider_cannot_update_another_provider_listing(): void
    {
        $token = JWTAuth::fromUser($this->providerUser);

        $payload = [
            'title' => 'Hacked Title',
            'price' => 1,
        ];

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->putJson("/api/v1/provider/listings/{$this->otherProviderListing->id}", $payload);

        // Assert authorization failure
        $response->assertStatus(403);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'UNAUTHORIZED',
            ],
        ]);

        // Assert DB state unchanged
        $this->assertDatabaseHas('listings', [
            'id' => $this->otherProviderListing->id,
            'provider_id' => $this->otherProvider->id,
            'title' => 'Other Provider Event',
            'price' => 300,
        ]);

        // Verify listing was not updated
        $this->otherProviderListing->refresh();
        $this->assertEquals('Other Provider Event', $this->otherProviderListing->title);
        $this->assertEquals(300, $this->otherProviderListing->price);
    }

    /**
     * Test provider can publish own listing.
     */
    public function test_provider_can_publish_own_listing(): void
    {
        $token = JWTAuth::fromUser($this->providerUser);

        // Ensure listing has required fields for publishing
        $this->listing->update([
            'title' => 'Test Event',
            'category' => 'career',
            'format' => 'in_person',
            'price' => 500,
        ]);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/provider/listings/{$this->listing->id}/publish");

        // Assert response
        $response->assertStatus(200);
        $response->assertJsonStructure([
            'success',
            'data' => [
                'listing' => [
                    'id',
                    'status',
                ],
            ],
            'message',
        ]);

        // Assert response payload
        $response->assertJson([
            'success' => true,
            'data' => [
                'listing' => [
                    'id' => $this->listing->id,
                    'status' => 'published',
                ],
            ],
        ]);

        // Assert DB state
        $this->assertDatabaseHas('listings', [
            'id' => $this->listing->id,
            'provider_id' => $this->provider->id,
            'status' => 'published',
        ]);

        // Verify listing status changed
        $this->listing->refresh();
        $this->assertEquals('published', $this->listing->status);
    }

    /**
     * Test provider cannot publish listing without required fields.
     */
    public function test_provider_cannot_publish_listing_without_required_fields(): void
    {
        $token = JWTAuth::fromUser($this->providerUser);

        // Create a listing missing required fields
        $incompleteListing = Listing::create([
            'provider_id' => $this->provider->id,
            'type' => 'event',
            'status' => 'draft',
            'title' => 'Incomplete Listing',
            'category' => null, // Missing required field
            'format' => 'in_person',
            'price' => 500,
            'currency' => 'EGP',
            'max_capacity' => 50,
        ]);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/provider/listings/{$incompleteListing->id}/publish");

        // Assert validation failure
        $response->assertStatus(400);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'VALIDATION_ERROR',
            ],
        ]);

        // Assert DB state unchanged
        $this->assertDatabaseHas('listings', [
            'id' => $incompleteListing->id,
            'status' => 'draft',
        ]);
    }

    /**
     * Test provider can create consultation listing with duration.
     */
    public function test_provider_can_create_consultation_listing(): void
    {
        $token = JWTAuth::fromUser($this->providerUser);

        $payload = [
            'type' => 'consultation',
            'title' => 'Career Consultation',
            'category' => 'career',
            'format' => 'online',
            'price' => 300,
            'currency' => 'EGP',
            'duration_minutes' => 60,
        ];

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/provider/listings', $payload);

        // Assert response
        $response->assertStatus(201);
        $response->assertJson([
            'success' => true,
            'data' => [
                'listing' => [
                    'type' => 'consultation',
                    'status' => 'draft',
                    'duration_minutes' => 60,
                ],
            ],
        ]);

        $listingId = $response->json('data.listing.id');

        // Assert DB state
        $this->assertDatabaseHas('listings', [
            'id' => $listingId,
            'provider_id' => $this->provider->id,
            'type' => 'consultation',
            'duration_minutes' => 60,
        ]);
    }

    /**
     * Test provider cannot publish consultation without slots.
     */
    public function test_provider_cannot_publish_consultation_without_slots(): void
    {
        $token = JWTAuth::fromUser($this->providerUser);

        // Create consultation listing without slots
        $consultationListing = Listing::create([
            'provider_id' => $this->provider->id,
            'type' => 'consultation',
            'status' => 'draft',
            'title' => 'Consultation Without Slots',
            'category' => 'career',
            'format' => 'online',
            'price' => 300,
            'currency' => 'EGP',
            'duration_minutes' => 60,
        ]);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/provider/listings/{$consultationListing->id}/publish");

        // Assert validation failure
        $response->assertStatus(400);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'VALIDATION_ERROR',
            ],
        ]);

        // Assert error mentions consultation slots
        $errorMessage = $response->json('error.message');
        $this->assertStringContainsString('consultation slot', strtolower($errorMessage));

        // Assert DB state unchanged
        $this->assertDatabaseHas('listings', [
            'id' => $consultationListing->id,
            'status' => 'draft',
        ]);
    }

    /**
     * Test provider sees only own bookings.
     */
    public function test_provider_sees_only_own_bookings(): void
    {
        $token = JWTAuth::fromUser($this->providerUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/v1/provider/bookings');

        // Assert response
        $response->assertStatus(200);
        $response->assertJsonStructure([
            'success',
            'data' => [
                'data' => [
                    '*' => [
                        'id',
                        'status',
                        'booking_date',
                        'checkin_code',
                        'user',
                        'listing',
                    ],
                ],
                'meta' => [
                    'current_page',
                    'per_page',
                    'total',
                ],
            ],
            'message',
        ]);

        // Assert response payload: provider only sees own bookings
        $bookings = $response->json('data.data');
        $this->assertGreaterThanOrEqual(1, count($bookings));

        // Verify all bookings belong to this provider
        foreach ($bookings as $booking) {
            $this->assertEquals($this->provider->id, $booking['listing']['provider_id'] ?? null);
        }

        // Verify booking IDs
        $bookingIds = collect($bookings)->pluck('id')->toArray();
        $this->assertContains($this->booking->id, $bookingIds);
        $this->assertNotContains($this->otherProviderBooking->id, $bookingIds);

        // Assert DB state: both bookings exist but only one returned
        $this->assertDatabaseHas('bookings', ['id' => $this->booking->id]);
        $this->assertDatabaseHas('bookings', ['id' => $this->otherProviderBooking->id]);
    }

    /**
     * Test provider bookings filtered by status.
     */
    public function test_provider_bookings_filtered_by_status(): void
    {
        $token = JWTAuth::fromUser($this->providerUser);

        // Create a cancelled booking for this provider
        $cancelledBooking = Booking::create([
            'user_id' => $this->user->id,
            'listing_id' => $this->listing->id,
            'provider_id' => $this->provider->id,
            'status' => 'cancelled',
            'booking_date' => now()->addDays(7),
            'booking_time' => '10:00',
            'checkin_code' => '111111',
            'booked_at' => now(),
            'cancelled_at' => now(),
            'amount_paid' => 500,
            'payment_status' => 'pending',
            'payment_method' => 'on_site',
            'attendee_count' => 1,
        ]);

        // Test upcoming filter
        $upcomingResponse = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/v1/provider/bookings?status=upcoming');

        $upcomingResponse->assertStatus(200);
        $upcomingBookings = $upcomingResponse->json('data.data');
        foreach ($upcomingBookings as $booking) {
            $this->assertNotEquals('cancelled', $booking['status']);
            $this->assertGreaterThanOrEqual(
                now()->toDateString(),
                $booking['booking_date']
            );
        }

        // Test cancelled filter
        $cancelledResponse = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/v1/provider/bookings?status=cancelled');

        $cancelledResponse->assertStatus(200);
        $cancelledBookings = $cancelledResponse->json('data.data');
        foreach ($cancelledBookings as $booking) {
            $this->assertEquals('cancelled', $booking['status']);
        }
        $this->assertContains($cancelledBooking->id, collect($cancelledBookings)->pluck('id')->toArray());
    }

    /**
     * Test provider can check-in with valid code.
     */
    public function test_provider_can_checkin_with_valid_code(): void
    {
        $token = JWTAuth::fromUser($this->providerUser);

        $payload = [
            'checkin_code' => $this->booking->checkin_code,
        ];

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/provider/checkin', $payload);

        // Assert response
        $response->assertStatus(200);
        $response->assertJsonStructure([
            'success',
            'data' => [
                'booking' => [
                    'id',
                    'status',
                    'checked_in_at',
                    'checkin_code',
                ],
                'audit_log_id',
            ],
            'message',
        ]);

        // Assert response payload
        $response->assertJson([
            'success' => true,
            'data' => [
                'booking' => [
                    'id' => $this->booking->id,
                    'status' => 'completed',
                    'checkin_code' => $this->booking->checkin_code,
                ],
            ],
        ]);

        // Assert checked_in_at is set
        $checkedInAt = $response->json('data.booking.checked_in_at');
        $this->assertNotNull($checkedInAt);

        // Assert DB state
        $this->booking->refresh();
        $this->assertEquals('completed', $this->booking->status);
        $this->assertNotNull($this->booking->checked_in_at);

        $this->assertDatabaseHas('bookings', [
            'id' => $this->booking->id,
            'status' => 'completed',
            'checked_in_at' => $this->booking->checked_in_at->toDateTimeString(),
        ]);

        // Assert audit log created
        $this->assertDatabaseHas('checkin_audit_logs', [
            'provider_id' => $this->provider->id,
            'booking_id' => $this->booking->id,
            'checkin_code' => $this->booking->checkin_code,
            'status' => 'success',
        ]);
    }

    /**
     * Test provider cannot check-in invalid code.
     */
    public function test_provider_cannot_checkin_invalid_code(): void
    {
        $token = JWTAuth::fromUser($this->providerUser);

        $payload = [
            'checkin_code' => '000000', // Invalid code
        ];

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/provider/checkin', $payload);

        // Assert response
        $response->assertStatus(404);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'CHECKIN_FAILED',
            ],
        ]);

        // Assert DB state unchanged
        $this->booking->refresh();
        $this->assertEquals('confirmed', $this->booking->status);
        $this->assertNull($this->booking->checked_in_at);

        // Assert audit log created with failure
        $this->assertDatabaseHas('checkin_audit_logs', [
            'provider_id' => $this->provider->id,
            'checkin_code' => '000000',
            'status' => 'failed',
        ]);
    }

    /**
     * Test provider cannot check-in foreign booking.
     */
    public function test_provider_cannot_checkin_foreign_booking(): void
    {
        $token = JWTAuth::fromUser($this->providerUser);

        // Attempt to check-in booking from another provider
        $payload = [
            'checkin_code' => $this->otherProviderBooking->checkin_code,
        ];

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/provider/checkin', $payload);

        // Assert response: 404 because booking not found for this provider
        $response->assertStatus(404);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'CHECKIN_FAILED',
            ],
        ]);

        // Assert DB state unchanged
        $this->otherProviderBooking->refresh();
        $this->assertEquals('confirmed', $this->otherProviderBooking->status);
        $this->assertNull($this->otherProviderBooking->checked_in_at);

        // Assert audit log created with failure
        $this->assertDatabaseHas('checkin_audit_logs', [
            'provider_id' => $this->provider->id,
            'checkin_code' => $this->otherProviderBooking->checkin_code,
            'status' => 'failed',
            'failure_reason' => 'Invalid check-in code or booking not found for this provider',
        ]);
    }

    /**
     * Test provider cannot check-in cancelled booking.
     */
    public function test_provider_cannot_checkin_cancelled_booking(): void
    {
        $token = JWTAuth::fromUser($this->providerUser);

        // Cancel the booking
        $this->booking->update([
            'status' => 'cancelled',
            'cancelled_at' => now(),
        ]);

        $payload = [
            'checkin_code' => $this->booking->checkin_code,
        ];

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/provider/checkin', $payload);

        // Assert response
        $response->assertStatus(400);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'BOOKING_CANCELLED',
            ],
        ]);

        // Assert DB state unchanged
        $this->booking->refresh();
        $this->assertEquals('cancelled', $this->booking->status);
        $this->assertNull($this->booking->checked_in_at);
    }

    /**
     * Test provider cannot check-in pending booking.
     */
    public function test_provider_cannot_checkin_pending_booking(): void
    {
        $token = JWTAuth::fromUser($this->providerUser);

        // Set booking to pending
        $this->booking->update([
            'status' => 'pending',
        ]);

        $payload = [
            'checkin_code' => $this->booking->checkin_code,
        ];

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/provider/checkin', $payload);

        // Assert response
        $response->assertStatus(400);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'BOOKING_PENDING',
            ],
        ]);

        // Assert DB state unchanged
        $this->booking->refresh();
        $this->assertEquals('pending', $this->booking->status);
        $this->assertNull($this->booking->checked_in_at);
    }

    /**
     * Test check-in is idempotent (safe to retry).
     */
    public function test_checkin_is_idempotent(): void
    {
        $token = JWTAuth::fromUser($this->providerUser);

        $payload = [
            'checkin_code' => $this->booking->checkin_code,
        ];

        // First check-in
        $response1 = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/provider/checkin', $payload);

        $response1->assertStatus(200);
        $checkedInAt1 = $response1->json('data.booking.checked_in_at');
        $this->assertNotNull($checkedInAt1);

        // Second check-in (should be idempotent)
        $response2 = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/provider/checkin', $payload);

        // Should return success (idempotent)
        $response2->assertStatus(200);
        $checkedInAt2 = $response2->json('data.booking.checked_in_at');

        // Should return same checked_in_at timestamp
        $this->assertEquals($checkedInAt1, $checkedInAt2);

        // Assert DB state: booking still completed with same timestamp
        $this->booking->refresh();
        $this->assertEquals('completed', $this->booking->status);
        $this->assertEquals($checkedInAt1, $this->booking->checked_in_at->toIso8601String());
    }

    /**
     * Test provider cannot access endpoint without authentication.
     */
    public function test_provider_cannot_access_without_authentication(): void
    {
        // Attempt to create listing without token
        $response = $this->postJson('/api/v1/provider/listings', [
            'type' => 'event',
            'title' => 'Unauthorized Listing',
        ]);

        $response->assertStatus(401);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'UNAUTHENTICATED',
            ],
        ]);
    }

    /**
     * Test regular user cannot access provider endpoints.
     */
    public function test_regular_user_cannot_access_provider_endpoints(): void
    {
        $token = JWTAuth::fromUser($this->user);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/provider/listings', [
            'type' => 'event',
            'title' => 'Unauthorized Listing',
        ]);

        // Assert authorization failure
        $response->assertStatus(403);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'UNAUTHORIZED',
            ],
        ]);
    }
}

