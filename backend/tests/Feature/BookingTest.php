<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\ConsultationSlot;
use App\Models\IdempotencyKey;
use App\Models\Listing;
use App\Models\ListingOccurrence;
use App\Models\Provider;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class BookingTest extends TestCase
{
    use RefreshDatabase;

    protected User $user;
    protected User $otherUser;
    protected Listing $eventListing;
    protected Listing $consultationListing;
    protected ListingOccurrence $occurrence;
    protected ConsultationSlot $consultationSlot;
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

        // Create other user (for authorization tests)
        $this->otherUser = User::create([
            'name' => 'Other User',
            'email' => 'other@example.com',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);

        // Create provider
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

        // Create event listing
        $this->eventListing = Listing::create([
            'provider_id' => $this->provider->id,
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

        // Create occurrence for event
        $this->occurrence = ListingOccurrence::create([
            'listing_id' => $this->eventListing->id,
            'occurrence_date' => now()->addDays(7),
            'start_time' => '10:00',
            'end_time' => '14:00',
            'max_capacity' => 10,
            'current_bookings' => 0,
            'is_available' => true,
        ]);

        // Create consultation listing
        $this->consultationListing = Listing::create([
            'provider_id' => $this->provider->id,
            'type' => 'consultation',
            'status' => 'published',
            'title' => 'Test Consultation',
            'category' => 'career',
            'price' => 300,
            'currency' => 'EGP',
            'duration_minutes' => 60,
            'current_bookings' => 0,
        ]);

        // Create consultation slot (Monday, 10:00-12:00)
        $this->consultationSlot = ConsultationSlot::create([
            'listing_id' => $this->consultationListing->id,
            'day_of_week' => ConsultationSlot::MONDAY, // 1 = Monday
            'start_time' => '10:00',
            'end_time' => '12:00',
            'timezone' => 'Africa/Cairo',
            'is_active' => true,
        ]);
    }

    /**
     * Test successful event booking.
     */
    public function test_successful_event_booking(): void
    {
        $token = JWTAuth::fromUser($this->user);

        $payload = [
            'listing_id' => $this->eventListing->id,
            'occurrence_id' => $this->occurrence->id,
        ];

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/bookings', $payload);

        // Assert response
        $response->assertStatus(201);
        $response->assertJsonStructure([
            'success',
            'data' => [
                'booking' => [
                    'id',
                    'status',
                    'booking_date',
                    'booking_time',
                    'checkin_code',
                    'listing' => [
                        'id',
                        'type',
                        'title',
                    ],
                    'provider' => [
                        'id',
                        'display_name',
                    ],
                ],
            ],
            'message',
        ]);

        $bookingId = $response->json('data.booking.id');

        // Assert response payload
        $response->assertJson([
            'success' => true,
            'data' => [
                'booking' => [
                    'status' => 'confirmed',
                    'listing' => [
                        'id' => $this->eventListing->id,
                        'type' => 'event',
                        'title' => 'Test Event',
                    ],
                ],
            ],
        ]);

        // Assert DB state
        $this->assertDatabaseHas('bookings', [
            'id' => $bookingId,
            'user_id' => $this->user->id,
            'listing_id' => $this->eventListing->id,
            'listing_occurrence_id' => $this->occurrence->id,
            'status' => 'confirmed',
            'checkin_code' => $response->json('data.booking.checkin_code'),
        ]);

        // Assert booking has required fields
        $booking = Booking::find($bookingId);
        $this->assertNotNull($booking->checkin_code);
        $this->assertEquals(6, strlen($booking->checkin_code));
        $this->assertNotNull($booking->booked_at);
        $this->assertEquals($this->occurrence->occurrence_date->format('Y-m-d'), $booking->booking_date->format('Y-m-d'));

        // Assert capacity counters incremented
        $this->occurrence->refresh();
        $this->eventListing->refresh();
        $this->assertEquals(1, $this->occurrence->current_bookings);
        $this->assertEquals(1, $this->eventListing->current_bookings);
    }

    /**
     * Test successful consultation booking.
     */
    public function test_successful_consultation_booking(): void
    {
        $token = JWTAuth::fromUser($this->user);

        $payload = [
            'listing_id' => $this->consultationListing->id,
            'consultation_slot_id' => $this->consultationSlot->id,
        ];

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/bookings', $payload);

        // Assert response
        $response->assertStatus(201);
        $response->assertJsonStructure([
            'success',
            'data' => [
                'booking' => [
                    'id',
                    'status',
                    'booking_date',
                    'booking_time',
                    'checkin_code',
                    'listing' => [
                        'id',
                        'type',
                        'title',
                    ],
                    'consultation_slot' => [
                        'id',
                        'day_of_week',
                    ],
                ],
            ],
        ]);

        $bookingId = $response->json('data.booking.id');

        // Assert response payload
        $response->assertJson([
            'success' => true,
            'data' => [
                'booking' => [
                    'status' => 'confirmed',
                    'listing' => [
                        'id' => $this->consultationListing->id,
                        'type' => 'consultation',
                    ],
                ],
            ],
        ]);

        // Assert DB state
        $this->assertDatabaseHas('bookings', [
            'id' => $bookingId,
            'user_id' => $this->user->id,
            'listing_id' => $this->consultationListing->id,
            'consultation_slot_id' => $this->consultationSlot->id,
            'status' => 'confirmed',
            'checkin_code' => $response->json('data.booking.checkin_code'),
        ]);

        // Assert booking has required fields
        $booking = Booking::find($bookingId);
        $this->assertNotNull($booking->checkin_code);
        $this->assertEquals(6, strlen($booking->checkin_code));
        $this->assertNotNull($booking->booked_at);
        $this->assertNotNull($booking->booking_date);
        $this->assertNotNull($booking->booking_time);
    }

    /**
     * Test booking fails when capacity exceeded.
     */
    public function test_booking_fails_when_capacity_exceeded(): void
    {
        // Fill up capacity
        $this->occurrence->update(['current_bookings' => 10, 'max_capacity' => 10]);
        $this->eventListing->update(['current_bookings' => 10, 'max_capacity' => 10]);

        $token = JWTAuth::fromUser($this->user);

        $payload = [
            'listing_id' => $this->eventListing->id,
            'occurrence_id' => $this->occurrence->id,
        ];

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/bookings', $payload);

        // Assert response
        $response->assertStatus(400);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'BOOKING_CREATION_FAILED',
            ],
        ]);

        // Assert no booking created
        $this->assertDatabaseMissing('bookings', [
            'user_id' => $this->user->id,
            'listing_id' => $this->eventListing->id,
            'listing_occurrence_id' => $this->occurrence->id,
        ]);

        // Assert capacity counters unchanged
        $this->occurrence->refresh();
        $this->eventListing->refresh();
        $this->assertEquals(10, $this->occurrence->current_bookings);
        $this->assertEquals(10, $this->eventListing->current_bookings);
    }

    /**
     * Test booking fails when slot unavailable.
     */
    public function test_booking_fails_when_slot_unavailable(): void
    {
        // Calculate next Monday for booking date
        $today = now();
        $daysUntilMonday = (ConsultationSlot::MONDAY - $today->dayOfWeek + 7) % 7;
        if ($daysUntilMonday === 0 && $today->format('H:i') >= '12:00') {
            $daysUntilMonday = 7; // If Monday already passed today, use next week
        }
        $nextMonday = $today->copy()->addDays($daysUntilMonday);

        // Create booking for the slot to make it unavailable
        Booking::create([
            'user_id' => $this->otherUser->id,
            'listing_id' => $this->consultationListing->id,
            'provider_id' => $this->provider->id,
            'consultation_slot_id' => $this->consultationSlot->id,
            'status' => 'confirmed',
            'booking_date' => $nextMonday->format('Y-m-d'),
            'booking_time' => '10:00',
            'checkin_code' => '123456',
            'booked_at' => now(),
            'amount_paid' => 300,
            'payment_status' => 'pending',
            'payment_method' => 'on_site',
            'attendee_count' => 1,
        ]);

        $token = JWTAuth::fromUser($this->user);

        $payload = [
            'listing_id' => $this->consultationListing->id,
            'consultation_slot_id' => $this->consultationSlot->id,
        ];

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/bookings', $payload);

        // Assert response
        $response->assertStatus(400);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'BOOKING_CREATION_FAILED',
            ],
        ]);

        // Assert only one booking exists (the one we created)
        $this->assertEquals(1, Booking::where('consultation_slot_id', $this->consultationSlot->id)->count());
    }

    /**
     * Test duplicate booking prevented by idempotency.
     */
    public function test_duplicate_booking_prevented_by_idempotency(): void
    {
        $token = JWTAuth::fromUser($this->user);
        $idempotencyKey = 'test-idempotency-key-' . uniqid();

        $payload = [
            'listing_id' => $this->eventListing->id,
            'occurrence_id' => $this->occurrence->id,
        ];

        // First request
        $response1 = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
            'Idempotency-Key' => $idempotencyKey,
        ])->postJson('/api/v1/bookings', $payload);

        $response1->assertStatus(201);
        $bookingId1 = $response1->json('data.booking.id');

        // Second request with same idempotency key
        $response2 = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
            'Idempotency-Key' => $idempotencyKey,
        ])->postJson('/api/v1/bookings', $payload);

        // Assert idempotency behavior: should return cached response
        $response2->assertStatus(201);
        $bookingId2 = $response2->json('data.booking.id');

        // Should return same booking ID
        $this->assertEquals($bookingId1, $bookingId2);

        // Assert only one booking in database
        $this->assertEquals(1, Booking::where('id', $bookingId1)->count());

        // Assert idempotency key stored in database
        $this->assertDatabaseHas('idempotency_keys', [
            'idempotency_key' => $idempotencyKey,
            'user_id' => $this->user->id,
            'route' => '/api/v1/bookings',
        ]);

        // Assert response payload matches
        $this->assertEquals(
            $response1->json('data.booking.id'),
            $response2->json('data.booking.id')
        );
        $this->assertEquals(
            $response1->json('data.booking.checkin_code'),
            $response2->json('data.booking.checkin_code')
        );

        // Assert capacity counters incremented only once
        $this->occurrence->refresh();
        $this->eventListing->refresh();
        $this->assertEquals(1, $this->occurrence->current_bookings);
        $this->assertEquals(1, $this->eventListing->current_bookings);
    }

    /**
     * Test user sees only own bookings.
     */
    public function test_user_sees_only_own_bookings(): void
    {
        // Create bookings for both users
        $userBooking = Booking::create([
            'user_id' => $this->user->id,
            'listing_id' => $this->eventListing->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $this->occurrence->id,
            'status' => 'confirmed',
            'booking_date' => now()->addDays(7),
            'booking_time' => '10:00',
            'checkin_code' => '111111',
            'booked_at' => now(),
            'amount_paid' => 500,
            'payment_status' => 'pending',
            'payment_method' => 'on_site',
            'attendee_count' => 1,
        ]);

        $otherUserBooking = Booking::create([
            'user_id' => $this->otherUser->id,
            'listing_id' => $this->eventListing->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $this->occurrence->id,
            'status' => 'confirmed',
            'booking_date' => now()->addDays(7),
            'booking_time' => '10:00',
            'checkin_code' => '222222',
            'booked_at' => now(),
            'amount_paid' => 500,
            'payment_status' => 'pending',
            'payment_method' => 'on_site',
            'attendee_count' => 1,
        ]);

        $token = JWTAuth::fromUser($this->user);

        // Get user's bookings
        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/v1/me/bookings');

        // Assert response
        $response->assertStatus(200);
        $response->assertJsonStructure([
            'success',
            'data' => [
                'data' => [
                    '*' => [
                        'id',
                        'status',
                        'checkin_code',
                        'listing',
                        'provider',
                    ],
                ],
            ],
            'meta' => [
                'current_page',
                'per_page',
                'total',
            ],
        ]);

        // Assert response payload: user only sees own booking
        $bookings = $response->json('data.data');
        $this->assertCount(1, $bookings);
        $this->assertEquals($userBooking->id, $bookings[0]['id']);
        $this->assertEquals('111111', $bookings[0]['checkin_code']);

        // Assert DB state: both bookings exist
        $this->assertDatabaseHas('bookings', ['id' => $userBooking->id]);
        $this->assertDatabaseHas('bookings', ['id' => $otherUserBooking->id]);

        // Try to access other user's booking directly
        $showResponse = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson("/api/v1/bookings/{$otherUserBooking->id}");

        // Should return 404 (not found - filtered by user_id)
        $showResponse->assertStatus(404);
    }

    /**
     * Test cancellation works.
     */
    public function test_cancellation_works(): void
    {
        $booking = Booking::create([
            'user_id' => $this->user->id,
            'listing_id' => $this->eventListing->id,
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

        // Set capacity counters
        $this->occurrence->update(['current_bookings' => 1]);
        $this->eventListing->update(['current_bookings' => 1]);

        $token = JWTAuth::fromUser($this->user);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/bookings/{$booking->id}/cancel");

        // Assert response
        $response->assertStatus(200);
        $response->assertJsonStructure([
            'success',
            'data' => [
                'booking' => [
                    'id',
                    'status',
                    'cancelled_at',
                ],
            ],
            'message',
        ]);

        // Assert response payload
        $response->assertJson([
            'success' => true,
            'data' => [
                'booking' => [
                    'id' => $booking->id,
                    'status' => 'cancelled',
                ],
            ],
        ]);

        // Assert DB state
        $booking->refresh();
        $this->assertEquals('cancelled', $booking->status);
        $this->assertNotNull($booking->cancelled_at);
        $this->assertNull($booking->deleted_at); // No hard delete

        $this->assertDatabaseHas('bookings', [
            'id' => $booking->id,
            'status' => 'cancelled',
            'cancelled_at' => $booking->cancelled_at->toDateTimeString(),
        ]);

        // Assert capacity counters decremented (for confirmed bookings)
        $this->occurrence->refresh();
        $this->eventListing->refresh();
        $this->assertEquals(0, $this->occurrence->current_bookings);
        $this->assertEquals(0, $this->eventListing->current_bookings);
    }

    /**
     * Test double cancellation safe (idempotent).
     */
    public function test_double_cancellation_safe(): void
    {
        $booking = Booking::create([
            'user_id' => $this->user->id,
            'listing_id' => $this->eventListing->id,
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

        // Set capacity counters
        $this->occurrence->update(['current_bookings' => 1]);
        $this->eventListing->update(['current_bookings' => 1]);

        $token = JWTAuth::fromUser($this->user);

        // First cancellation
        $response1 = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/bookings/{$booking->id}/cancel");

        $response1->assertStatus(200);
        $cancelledAt1 = $response1->json('data.booking.cancelled_at');

        // Assert DB state after first cancellation
        $booking->refresh();
        $this->assertEquals('cancelled', $booking->status);
        $this->assertNotNull($booking->cancelled_at);

        // Capacity should be decremented after first cancellation
        $initialOccurrenceBookings = $this->occurrence->fresh()->current_bookings;
        $initialListingBookings = $this->eventListing->fresh()->current_bookings;

        // Second cancellation (should be idempotent)
        $response2 = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/bookings/{$booking->id}/cancel");

        // Assert idempotency behavior: should succeed, not error
        $response2->assertStatus(200);
        $cancelledAt2 = $response2->json('data.booking.cancelled_at');

        // Should return same cancelled_at timestamp
        $this->assertEquals($cancelledAt1, $cancelledAt2);

        // Assert response payload matches
        $response2->assertJson([
            'success' => true,
            'data' => [
                'booking' => [
                    'id' => $booking->id,
                    'status' => 'cancelled',
                    'cancelled_at' => $cancelledAt1,
                ],
            ],
        ]);

        // Assert DB state: booking still cancelled
        $booking->refresh();
        $this->assertEquals('cancelled', $booking->status);
        $this->assertEquals($cancelledAt1, $booking->cancelled_at->toIso8601String());

        // Assert capacity counters not decremented again (idempotent)
        $this->occurrence->refresh();
        $this->eventListing->refresh();
        $this->assertEquals($initialOccurrenceBookings, $this->occurrence->current_bookings);
        $this->assertEquals($initialListingBookings, $this->eventListing->current_bookings);

        // Assert no additional cancellation records created
        $this->assertEquals(1, Booking::where('id', $booking->id)->where('status', 'cancelled')->count());
    }
}

