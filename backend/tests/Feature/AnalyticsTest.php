<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Listing;
use App\Models\ListingOccurrence;
use App\Models\Provider;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class AnalyticsTest extends TestCase
{
    use RefreshDatabase;

    protected User $adminUser;
    protected User $providerUser;
    protected User $regularUser;
    protected Provider $provider;
    protected Listing $listing;

    protected function setUp(): void
    {
        parent::setUp();

        // Clear cache before each test
        Cache::flush();

        // Create admin user
        $this->adminUser = User::create([
            'name' => 'Admin User',
            'email' => 'admin@example.com',
            'password' => Hash::make('password'),
            'role' => 'admin',
        ]);

        // Create provider user
        $this->providerUser = User::create([
            'name' => 'Provider User',
            'email' => 'provider@example.com',
            'password' => Hash::make('password'),
            'role' => 'provider',
        ]);

        // Create regular user
        $this->regularUser = User::create([
            'name' => 'Regular User',
            'email' => 'user@example.com',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);

        // Create provider
        $this->provider = Provider::create([
            'user_id' => $this->providerUser->id,
            'display_name' => 'Test Provider',
            'verification_status' => Provider::STATUS_VERIFIED,
            'is_active' => true,
            'is_verified' => true,
        ]);

        // Create listing
        $this->listing = Listing::create([
            'provider_id' => $this->provider->id,
            'type' => 'event',
            'status' => Listing::STATUS_PUBLISHED,
            'title' => 'Test Listing',
            'category' => 'career',
            'format' => 'in_person',
            'price' => 500,
            'currency' => 'EGP',
            'max_capacity' => 50,
            'current_bookings' => 0,
        ]);
    }

    /**
     * Test: Admin can get analytics overview.
     */
    public function test_admin_can_get_analytics_overview(): void
    {
        // Create some test data
        $occurrence = ListingOccurrence::create([
            'listing_id' => $this->listing->id,
            'occurrence_date' => now()->addDays(7),
            'start_time' => '10:00',
            'end_time' => '14:00',
            'max_capacity' => 50,
            'current_bookings' => 1,
            'is_available' => true,
        ]);

        // Create bookings
        Booking::create([
            'user_id' => $this->regularUser->id,
            'listing_id' => $this->listing->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $occurrence->id,
            'status' => 'confirmed',
            'booking_date' => now()->addDays(7),
            'booking_time' => '10:00',
            'checkin_code' => '123456',
            'booked_at' => now(),
            'amount_paid' => 500,
            'payment_status' => 'paid',
        ]);

        // Create a booking from today
        Booking::create([
            'user_id' => $this->regularUser->id,
            'listing_id' => $this->listing->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $occurrence->id,
            'status' => 'confirmed',
            'booking_date' => now()->addDays(8),
            'booking_time' => '11:00',
            'checkin_code' => '123457',
            'booked_at' => now()->startOfDay()->addHours(2),
            'amount_paid' => 500,
            'payment_status' => 'paid',
        ]);

        $token = JWTAuth::fromUser($this->adminUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/v1/admin/analytics/overview');

        $response->assertStatus(200);
        $response->assertJson([
            'success' => true,
            'message' => 'Analytics overview retrieved successfully',
        ]);
        $response->assertJsonStructure([
            'data' => [
                'total_users',
                'total_providers',
                'total_listings',
                'total_bookings',
                'bookings_today',
                'bookings_this_week',
            ],
        ]);

        $data = $response->json('data');
        $this->assertGreaterThanOrEqual(3, $data['total_users']); // At least admin, provider, regular user
        $this->assertGreaterThanOrEqual(1, $data['total_providers']);
        $this->assertGreaterThanOrEqual(1, $data['total_listings']);
        $this->assertGreaterThanOrEqual(2, $data['total_bookings']);
        $this->assertGreaterThanOrEqual(1, $data['bookings_today']);
        $this->assertGreaterThanOrEqual(2, $data['bookings_this_week']);
    }

    /**
     * Test: Analytics overview is cached.
     */
    public function test_analytics_overview_is_cached(): void
    {
        $token = JWTAuth::fromUser($this->adminUser);

        // First request - should hit database
        $response1 = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/v1/admin/analytics/overview');

        $response1->assertStatus(200);
        $data1 = $response1->json('data');

        // Create new data
        User::create([
            'name' => 'New User',
            'email' => 'newuser@example.com',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);

        // Second request - should return cached data (same as first)
        $response2 = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/v1/admin/analytics/overview');

        $response2->assertStatus(200);
        $data2 = $response2->json('data');

        // Cached data should be the same (new user not included)
        $this->assertEquals($data1['total_users'], $data2['total_users']);
    }

    /**
     * Test: Non-admin cannot access admin analytics.
     */
    public function test_non_admin_cannot_access_admin_analytics(): void
    {
        $token = JWTAuth::fromUser($this->regularUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/v1/admin/analytics/overview');

        $response->assertStatus(403);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'UNAUTHORIZED',
            ],
        ]);
    }

    /**
     * Test: Unauthenticated user cannot access admin analytics.
     */
    public function test_unauthenticated_user_cannot_access_admin_analytics(): void
    {
        $response = $this->getJson('/api/v1/admin/analytics/overview');

        $response->assertStatus(401);
    }

    /**
     * Test: Provider can get their analytics.
     */
    public function test_provider_can_get_analytics(): void
    {
        // Create bookings for this provider
        $occurrence = ListingOccurrence::create([
            'listing_id' => $this->listing->id,
            'occurrence_date' => now()->addDays(7),
            'start_time' => '10:00',
            'end_time' => '14:00',
            'max_capacity' => 50,
            'current_bookings' => 2,
            'is_available' => true,
        ]);

        Booking::create([
            'user_id' => $this->regularUser->id,
            'listing_id' => $this->listing->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $occurrence->id,
            'status' => 'confirmed',
            'booking_date' => now()->addDays(7),
            'booking_time' => '10:00',
            'checkin_code' => '123456',
            'booked_at' => now(),
            'amount_paid' => 500,
            'payment_status' => 'paid',
        ]);

        Booking::create([
            'user_id' => $this->regularUser->id,
            'listing_id' => $this->listing->id,
            'provider_id' => $this->provider->id,
            'listing_occurrence_id' => $occurrence->id,
            'status' => 'confirmed',
            'booking_date' => now()->addDays(8),
            'booking_time' => '11:00',
            'checkin_code' => '123457',
            'booked_at' => now()->startOfDay()->addHours(2),
            'amount_paid' => 750,
            'payment_status' => 'paid',
        ]);

        $token = JWTAuth::fromUser($this->providerUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/v1/provider/analytics');

        $response->assertStatus(200);
        $response->assertJson([
            'success' => true,
            'message' => 'Provider analytics retrieved successfully',
        ]);
        $response->assertJsonStructure([
            'data' => [
                'total_listings',
                'active_listings',
                'total_bookings',
                'bookings_today',
                'bookings_this_week',
                'total_revenue',
                'revenue_today',
                'revenue_this_week',
            ],
        ]);

        $data = $response->json('data');
        $this->assertGreaterThanOrEqual(1, $data['total_listings']);
        $this->assertGreaterThanOrEqual(1, $data['active_listings']);
        $this->assertGreaterThanOrEqual(2, $data['total_bookings']);
        $this->assertGreaterThanOrEqual(1, $data['bookings_today']);
        $this->assertGreaterThanOrEqual(2, $data['bookings_this_week']);
        $this->assertEquals(1250.0, $data['total_revenue']); // 500 + 750
        $this->assertGreaterThanOrEqual(750.0, $data['revenue_today']);
        $this->assertGreaterThanOrEqual(1250.0, $data['revenue_this_week']);
    }

    /**
     * Test: Provider analytics is cached.
     */
    public function test_provider_analytics_is_cached(): void
    {
        $token = JWTAuth::fromUser($this->providerUser);

        // First request
        $response1 = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/v1/provider/analytics');

        $response1->assertStatus(200);
        $data1 = $response1->json('data');

        // Create new listing
        Listing::create([
            'provider_id' => $this->provider->id,
            'type' => 'event',
            'status' => Listing::STATUS_PUBLISHED,
            'title' => 'New Listing',
            'category' => 'career',
            'format' => 'in_person',
            'price' => 600,
            'currency' => 'EGP',
            'max_capacity' => 30,
            'current_bookings' => 0,
        ]);

        // Second request - should return cached data
        $response2 = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/v1/provider/analytics');

        $response2->assertStatus(200);
        $data2 = $response2->json('data');

        // Cached data should be the same
        $this->assertEquals($data1['total_listings'], $data2['total_listings']);
    }

    /**
     * Test: Provider without profile cannot get analytics.
     */
    public function test_provider_without_profile_cannot_get_analytics(): void
    {
        // Create provider user without provider profile
        $providerUserWithoutProfile = User::create([
            'name' => 'Provider Without Profile',
            'email' => 'provider2@example.com',
            'password' => Hash::make('password'),
            'role' => 'provider',
        ]);

        $token = JWTAuth::fromUser($providerUserWithoutProfile);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/v1/provider/analytics');

        $response->assertStatus(404);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'PROVIDER_NOT_FOUND',
            ],
        ]);
    }

    /**
     * Test: Non-provider cannot access provider analytics.
     */
    public function test_non_provider_cannot_access_provider_analytics(): void
    {
        $token = JWTAuth::fromUser($this->regularUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/v1/provider/analytics');

        $response->assertStatus(403);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'UNAUTHORIZED',
            ],
        ]);
    }

    /**
     * Test: Unauthenticated user cannot access provider analytics.
     */
    public function test_unauthenticated_user_cannot_access_provider_analytics(): void
    {
        $response = $this->getJson('/api/v1/provider/analytics');

        $response->assertStatus(401);
    }

    /**
     * Test: Provider analytics only shows data for authenticated provider.
     */
    public function test_provider_analytics_only_shows_own_data(): void
    {
        // Create another provider with bookings
        $otherProviderUser = User::create([
            'name' => 'Other Provider',
            'email' => 'otherprovider@example.com',
            'password' => Hash::make('password'),
            'role' => 'provider',
        ]);

        $otherProvider = Provider::create([
            'user_id' => $otherProviderUser->id,
            'display_name' => 'Other Provider',
            'verification_status' => Provider::STATUS_VERIFIED,
            'is_active' => true,
            'is_verified' => true,
        ]);

        $otherListing = Listing::create([
            'provider_id' => $otherProvider->id,
            'type' => 'event',
            'status' => Listing::STATUS_PUBLISHED,
            'title' => 'Other Listing',
            'category' => 'career',
            'format' => 'in_person',
            'price' => 1000,
            'currency' => 'EGP',
            'max_capacity' => 100,
            'current_bookings' => 0,
        ]);

        $occurrence = ListingOccurrence::create([
            'listing_id' => $otherListing->id,
            'occurrence_date' => now()->addDays(7),
            'start_time' => '10:00',
            'end_time' => '14:00',
            'max_capacity' => 100,
            'current_bookings' => 1,
            'is_available' => true,
        ]);

        Booking::create([
            'user_id' => $this->regularUser->id,
            'listing_id' => $otherListing->id,
            'provider_id' => $otherProvider->id,
            'listing_occurrence_id' => $occurrence->id,
            'status' => 'confirmed',
            'booking_date' => now()->addDays(7),
            'booking_time' => '10:00',
            'checkin_code' => '999999',
            'booked_at' => now(),
            'amount_paid' => 1000,
            'payment_status' => 'paid',
        ]);

        // Get analytics for first provider
        $token = JWTAuth::fromUser($this->providerUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/v1/provider/analytics');

        $response->assertStatus(200);
        $data = $response->json('data');

        // Should not include other provider's data
        $this->assertEquals(1, $data['total_listings']); // Only own listing
        $this->assertEquals(0, $data['total_bookings']); // No bookings for this provider
        $this->assertEquals(0.0, $data['total_revenue']); // No revenue for this provider
    }
}

