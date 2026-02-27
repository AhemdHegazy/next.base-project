<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Listing;
use App\Models\ListingOccurrence;
use App\Models\Provider;
use App\Models\Review;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class ReviewTest extends TestCase
{
    use RefreshDatabase;

    protected User $user;
    protected User $otherUser;
    protected Provider $provider;
    protected Listing $eventListing;
    protected ListingOccurrence $occurrence;
    protected Booking $completedBooking;
    protected Booking $confirmedBooking;

    protected function setUp(): void
    {
        parent::setUp();

        // Create main user
        $this->user = User::create([
            'name' => 'Test User',
            'email' => 'test@example.com',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);

        // Create another user for authorization tests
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

        // Create occurrence
        $this->occurrence = ListingOccurrence::create([
            'listing_id' => $this->eventListing->id,
            'occurrence_date' => now()->addDays(7),
            'start_time' => '10:00',
            'end_time' => '14:00',
            'max_capacity' => 10,
            'current_bookings' => 0,
            'is_available' => true,
        ]);

        // Create completed booking for review creation tests
        $this->completedBooking = Booking::create([
            'user_id' => $this->user->id,
            'listing_id' => $this->eventListing->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $this->occurrence->id,
            'status' => 'completed',
            'booking_date' => now()->subDays(1)->format('Y-m-d'),
            'booking_time' => '10:00',
            'checkin_code' => '123456',
            'booked_at' => now()->subDays(2),
            'amount_paid' => 500,
            'payment_status' => 'pending',
            'payment_method' => 'on_site',
            'attendee_count' => 1,
        ]);

        // Create confirmed booking for non-completed booking tests
        $this->confirmedBooking = Booking::create([
            'user_id' => $this->user->id,
            'listing_id' => $this->eventListing->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $this->occurrence->id,
            'status' => 'confirmed',
            'booking_date' => now()->addDays(7)->format('Y-m-d'),
            'booking_time' => '10:00',
            'checkin_code' => '654321',
            'booked_at' => now()->subDays(1),
            'amount_paid' => 500,
            'payment_status' => 'pending',
            'payment_method' => 'on_site',
            'attendee_count' => 1,
        ]);
    }

    /**
     * Test user can create review for completed booking.
     */
    public function test_user_can_create_review_for_completed_booking(): void
    {
        $token = JWTAuth::fromUser($this->user);

        $payload = [
            'booking_id' => $this->completedBooking->id,
            'rating' => 5,
            'comment' => 'Great event! Highly recommended.',
        ];

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/reviews', $payload);

        // Assert response
        $response->assertStatus(201);
        $response->assertJsonStructure([
            'success',
            'data' => [
                'review' => [
                    'id',
                    'rating',
                    'comment',
                    'created_at',
                    'user' => ['id', 'name'],
                    'booking' => ['id'],
                    'listing' => ['id', 'title'],
                    'provider' => ['id', 'display_name'],
                ],
            ],
            'message',
        ]);

        $reviewId = $response->json('data.review.id');

        // Assert DB state
        $this->assertDatabaseHas('reviews', [
            'id' => $reviewId,
            'booking_id' => $this->completedBooking->id,
            'user_id' => $this->user->id,
            'listing_id' => $this->eventListing->id,
            'provider_id' => $this->provider->id,
            'rating' => 5,
            'comment' => 'Great event! Highly recommended.',
        ]);

        // Assert response payload
        $response->assertJson([
            'success' => true,
            'data' => [
                'review' => [
                    'rating' => 5,
                    'comment' => 'Great event! Highly recommended.',
                    'user' => [
                        'id' => $this->user->id,
                        'name' => $this->user->name,
                    ],
                ],
            ],
        ]);
    }

    /**
     * Test user cannot review non-completed booking.
     */
    public function test_user_cannot_review_non_completed_booking(): void
    {
        $token = JWTAuth::fromUser($this->user);

        $payload = [
            'booking_id' => $this->confirmedBooking->id,
            'rating' => 5,
            'comment' => 'Great event!',
        ];

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/reviews', $payload);

        // Assert response
        $response->assertStatus(400);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'REVIEW_CREATION_FAILED',
                'message' => 'Review can only be created for completed bookings.',
            ],
        ]);

        // Assert no review created
        $this->assertDatabaseMissing('reviews', [
            'booking_id' => $this->confirmedBooking->id,
        ]);
    }

    /**
     * Test user cannot review another user's booking.
     */
    public function test_user_cannot_review_another_user_booking(): void
    {
        // Create a booking for other user
        $otherUserBooking = Booking::create([
            'user_id' => $this->otherUser->id,
            'listing_id' => $this->eventListing->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $this->occurrence->id,
            'status' => 'completed',
            'booking_date' => now()->subDays(1)->format('Y-m-d'),
            'booking_time' => '10:00',
            'checkin_code' => '999999',
            'booked_at' => now()->subDays(2),
            'amount_paid' => 500,
            'payment_status' => 'pending',
            'payment_method' => 'on_site',
            'attendee_count' => 1,
        ]);

        $token = JWTAuth::fromUser($this->user);

        $payload = [
            'booking_id' => $otherUserBooking->id,
            'rating' => 5,
            'comment' => 'Great event!',
        ];

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/reviews', $payload);

        // Assert response (403 Forbidden)
        $response->assertStatus(403);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'REVIEW_CREATION_FORBIDDEN',
            ],
        ]);

        // Assert no review created
        $this->assertDatabaseMissing('reviews', [
            'booking_id' => $otherUserBooking->id,
            'user_id' => $this->user->id,
        ]);
    }

    /**
     * Test duplicate review prevented.
     */
    public function test_duplicate_review_prevented(): void
    {
        // Create existing review for the completed booking
        Review::create([
            'booking_id' => $this->completedBooking->id,
            'user_id' => $this->user->id,
            'listing_id' => $this->eventListing->id,
            'provider_id' => $this->provider->id,
            'rating' => 4,
            'comment' => 'First review',
            'version' => 1,
        ]);

        $token = JWTAuth::fromUser($this->user);

        $payload = [
            'booking_id' => $this->completedBooking->id,
            'rating' => 5,
            'comment' => 'Second review attempt',
        ];

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/reviews', $payload);

        // Assert response (409 Conflict)
        $response->assertStatus(409);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'REVIEW_CREATION_FAILED',
                'message' => 'Review already exists for this booking.',
            ],
        ]);

        // Assert only one review exists for this booking
        $this->assertEquals(1, Review::where('booking_id', $this->completedBooking->id)->count());
        
        // Assert the original review is still there
        $this->assertDatabaseHas('reviews', [
            'booking_id' => $this->completedBooking->id,
            'rating' => 4,
            'comment' => 'First review',
        ]);
    }

    /**
     * Test listing reviews endpoint returns reviews.
     */
    public function test_listing_reviews_endpoint_returns_reviews(): void
    {
        // Create multiple reviews for the listing
        $booking1 = Booking::create([
            'user_id' => $this->user->id,
            'listing_id' => $this->eventListing->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $this->occurrence->id,
            'status' => 'completed',
            'booking_date' => now()->subDays(3)->format('Y-m-d'),
            'booking_time' => '10:00',
            'checkin_code' => '111111',
            'booked_at' => now()->subDays(4),
            'amount_paid' => 500,
            'payment_status' => 'pending',
            'payment_method' => 'on_site',
            'attendee_count' => 1,
        ]);

        $review1 = Review::create([
            'booking_id' => $booking1->id,
            'user_id' => $this->user->id,
            'listing_id' => $this->eventListing->id,
            'provider_id' => $this->provider->id,
            'rating' => 5,
            'comment' => 'Excellent event!',
            'version' => 1,
        ]);

        $booking2 = Booking::create([
            'user_id' => $this->otherUser->id,
            'listing_id' => $this->eventListing->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $this->occurrence->id,
            'status' => 'completed',
            'booking_date' => now()->subDays(2)->format('Y-m-d'),
            'booking_time' => '10:00',
            'checkin_code' => '222222',
            'booked_at' => now()->subDays(3),
            'amount_paid' => 500,
            'payment_status' => 'pending',
            'payment_method' => 'on_site',
            'attendee_count' => 1,
        ]);

        $review2 = Review::create([
            'booking_id' => $booking2->id,
            'user_id' => $this->otherUser->id,
            'listing_id' => $this->eventListing->id,
            'provider_id' => $this->provider->id,
            'rating' => 4,
            'comment' => 'Very good!',
            'version' => 1,
        ]);

        // Public endpoint (no auth required)
        $response = $this->getJson("/api/v1/listings/{$this->eventListing->id}/reviews");

        // Assert response
        $response->assertStatus(200);
        $response->assertJsonStructure([
            'success',
            'data' => [
                'listing' => ['id', 'title'],
                'data' => [
                    '*' => [
                        'id',
                        'rating',
                        'comment',
                        'created_at',
                        'user' => ['id', 'name'],
                    ],
                ],
                'meta' => [
                    'current_page',
                    'per_page',
                    'total',
                    'last_page',
                    'from',
                    'to',
                ],
            ],
            'message',
        ]);

        // Assert pagination
        $response->assertJson([
            'success' => true,
            'data' => [
                'listing' => [
                    'id' => $this->eventListing->id,
                    'title' => $this->eventListing->title,
                ],
                'meta' => [
                    'total' => 2,
                    'per_page' => 20,
                    'current_page' => 1,
                ],
            ],
        ]);

        // Assert reviews are sorted by newest first (review2 should be first)
        $reviews = $response->json('data.data');
        $this->assertEquals($review2->id, $reviews[0]['id']); // Newest first
        $this->assertEquals($review1->id, $reviews[1]['id']);

        // Assert user data is present but sanitized (no email)
        $firstReview = $reviews[0];
        $this->assertArrayHasKey('user', $firstReview);
        $this->assertArrayHasKey('name', $firstReview['user']);
        $this->assertArrayNotHasKey('email', $firstReview['user']);
        $this->assertArrayNotHasKey('phone', $firstReview['user']);
    }

    /**
     * Test provider reviews endpoint returns reviews.
     */
    public function test_provider_reviews_endpoint_returns_reviews(): void
    {
        // Create another listing for the same provider
        $listing2 = Listing::create([
            'provider_id' => $this->provider->id,
            'type' => 'event',
            'status' => 'published',
            'title' => 'Another Event',
            'category' => 'career',
            'price' => 300,
            'currency' => 'EGP',
            'max_capacity' => 5,
            'current_bookings' => 0,
            'start_date' => now()->addDays(10),
            'end_date' => now()->addDays(10),
            'start_time' => '14:00',
            'end_time' => '16:00',
        ]);

        $occurrence2 = ListingOccurrence::create([
            'listing_id' => $listing2->id,
            'occurrence_date' => now()->addDays(10),
            'start_time' => '14:00',
            'end_time' => '16:00',
            'max_capacity' => 5,
            'current_bookings' => 0,
            'is_available' => true,
        ]);

        // Create reviews for different listings but same provider
        $booking1 = Booking::create([
            'user_id' => $this->user->id,
            'listing_id' => $this->eventListing->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $this->occurrence->id,
            'status' => 'completed',
            'booking_date' => now()->subDays(5)->format('Y-m-d'),
            'booking_time' => '10:00',
            'checkin_code' => '333333',
            'booked_at' => now()->subDays(6),
            'amount_paid' => 500,
            'payment_status' => 'pending',
            'payment_method' => 'on_site',
            'attendee_count' => 1,
        ]);

        $review1 = Review::create([
            'booking_id' => $booking1->id,
            'user_id' => $this->user->id,
            'listing_id' => $this->eventListing->id,
            'provider_id' => $this->provider->id,
            'rating' => 5,
            'comment' => 'Great provider!',
            'version' => 1,
        ]);

        $booking2 = Booking::create([
            'user_id' => $this->otherUser->id,
            'listing_id' => $listing2->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $occurrence2->id,
            'status' => 'completed',
            'booking_date' => now()->subDays(1)->format('Y-m-d'),
            'booking_time' => '14:00',
            'checkin_code' => '444444',
            'booked_at' => now()->subDays(2),
            'amount_paid' => 300,
            'payment_status' => 'pending',
            'payment_method' => 'on_site',
            'attendee_count' => 1,
        ]);

        $review2 = Review::create([
            'booking_id' => $booking2->id,
            'user_id' => $this->otherUser->id,
            'listing_id' => $listing2->id,
            'provider_id' => $this->provider->id,
            'rating' => 4,
            'comment' => 'Good experience',
            'version' => 1,
        ]);

        // Public endpoint (no auth required)
        $response = $this->getJson("/api/v1/providers/{$this->provider->id}/reviews");

        // Assert response
        $response->assertStatus(200);
        $response->assertJsonStructure([
            'success',
            'data' => [
                'provider' => ['id', 'display_name'],
                'data' => [
                    '*' => [
                        'id',
                        'rating',
                        'comment',
                        'created_at',
                        'user' => ['id', 'name'],
                    ],
                ],
                'meta' => [
                    'current_page',
                    'per_page',
                    'total',
                    'last_page',
                    'from',
                    'to',
                ],
            ],
            'message',
        ]);

        // Assert pagination
        $response->assertJson([
            'success' => true,
            'data' => [
                'provider' => [
                    'id' => $this->provider->id,
                    'display_name' => $this->provider->display_name,
                ],
                'meta' => [
                    'total' => 2,
                    'per_page' => 20,
                    'current_page' => 1,
                ],
            ],
        ]);

        // Assert reviews are sorted by newest first
        $reviews = $response->json('data.data');
        $this->assertEquals($review2->id, $reviews[0]['id']); // Newest first
        $this->assertEquals($review1->id, $reviews[1]['id']);

        // Assert user data is present but sanitized (no email)
        $firstReview = $reviews[0];
        $this->assertArrayHasKey('user', $firstReview);
        $this->assertArrayHasKey('name', $firstReview['user']);
        $this->assertArrayNotHasKey('email', $firstReview['user']);
        $this->assertArrayNotHasKey('phone', $firstReview['user']);
    }

    /**
     * Test pagination works.
     */
    public function test_pagination_works(): void
    {
        // Create 25 reviews for pagination test
        for ($i = 0; $i < 25; $i++) {
            $booking = Booking::create([
                'user_id' => $i % 2 === 0 ? $this->user->id : $this->otherUser->id,
                'listing_id' => $this->eventListing->id,
                'provider_id' => $this->provider->id,
                'listing_occurrence_id' => $this->occurrence->id,
                'status' => 'completed',
                'booking_date' => now()->subDays($i + 1)->format('Y-m-d'),
                'booking_time' => '10:00',
                'checkin_code' => str_pad((string) ($i + 100000), 6, '0', STR_PAD_LEFT),
                'booked_at' => now()->subDays($i + 2),
                'amount_paid' => 500,
                'payment_status' => 'pending',
                'payment_method' => 'on_site',
                'attendee_count' => 1,
            ]);

            Review::create([
                'booking_id' => $booking->id,
                'user_id' => $booking->user_id,
                'listing_id' => $this->eventListing->id,
                'provider_id' => $this->provider->id,
                'rating' => ($i % 5) + 1, // Ratings 1-5
                'comment' => "Review number {$i}",
                'version' => 1,
                'created_at' => now()->subDays($i), // Different created_at for sorting
            ]);
        }

        // Test first page (default per_page = 20)
        $response = $this->getJson("/api/v1/listings/{$this->eventListing->id}/reviews");

        $response->assertStatus(200);
        $response->assertJson([
            'success' => true,
            'data' => [
                'meta' => [
                    'total' => 25,
                    'per_page' => 20,
                    'current_page' => 1,
                    'last_page' => 2,
                    'from' => 1,
                    'to' => 20,
                ],
            ],
        ]);

        // Assert 20 items on first page
        $this->assertCount(20, $response->json('data.data'));

        // Test second page
        $response = $this->getJson("/api/v1/listings/{$this->eventListing->id}/reviews?page=2");

        $response->assertStatus(200);
        $response->assertJson([
            'success' => true,
            'data' => [
                'meta' => [
                    'total' => 25,
                    'per_page' => 20,
                    'current_page' => 2,
                    'last_page' => 2,
                    'from' => 21,
                    'to' => 25,
                ],
            ],
        ]);

        // Assert 5 items on second page
        $this->assertCount(5, $response->json('data.data'));

        // Test custom per_page
        $response = $this->getJson("/api/v1/listings/{$this->eventListing->id}/reviews?per_page=10");

        $response->assertStatus(200);
        $response->assertJson([
            'success' => true,
            'data' => [
                'meta' => [
                    'total' => 25,
                    'per_page' => 10,
                    'current_page' => 1,
                    'last_page' => 3,
                ],
            ],
        ]);

        // Assert 10 items per page
        $this->assertCount(10, $response->json('data.data'));

        // Test per_page limit (max 100)
        $response = $this->getJson("/api/v1/listings/{$this->eventListing->id}/reviews?per_page=200");

        $response->assertStatus(200);
        // Should cap at 100
        $this->assertEquals(100, $response->json('data.meta.per_page'));
    }
}

