<?php

namespace Tests\Feature;

use App\Models\Listing;
use App\Models\ListingOccurrence;
use App\Models\Provider;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ListingDiscoveryTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        // Create test data
        $user = User::factory()->create();
        $this->provider = Provider::factory()->create([
            'user_id' => $user->id,
            'is_verified' => true,
            'is_active' => true,
            'verification_status' => 'verified',
        ]);

        $this->listing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'type' => 'event',
            'status' => 'published',
            'category' => 'career',
            'area' => 'maadi',
            'format' => 'in_person',
            'price' => 100.00,
            'rating_average' => 4.5,
            'is_featured' => false,
        ]);
    }

    /** @test */
    public function it_can_list_all_published_listings(): void
    {
        // Create additional listings
        $listing2 = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'status' => 'published',
        ]);

        $draftListing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'status' => 'draft',
        ]);

        $response = $this->getJson('/api/v1/listings');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data' => [
                    '*' => [
                        'id',
                        'type',
                        'title',
                        'price',
                        'currency',
                        'created_at',
                        'updated_at',
                    ],
                ],
                'meta' => [
                    'current_page',
                    'per_page',
                    'total',
                    'last_page',
                ],
            ]);

        // Should only return published listings
        $data = $response->json('data');
        $this->assertCount(2, $data);
        $this->assertNotContains($draftListing->id, array_column($data, 'id'));
    }

    /** @test */
    public function it_can_filter_listings_by_type(): void
    {
        $eventListing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'type' => 'event',
            'status' => 'published',
        ]);

        $consultationListing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'type' => 'consultation',
            'status' => 'published',
        ]);

        $response = $this->getJson('/api/v1/listings?type=event');

        $response->assertStatus(200);
        $data = $response->json('data');
        $this->assertCount(2, $data); // Original + new event
        $this->assertTrue(collect($data)->every(fn($item) => $item['type'] === 'event'));
    }

    /** @test */
    public function it_can_filter_listings_by_category(): void
    {
        $techListing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'category' => 'tech',
            'status' => 'published',
        ]);

        $response = $this->getJson('/api/v1/listings?category=career');

        $response->assertStatus(200);
        $data = $response->json('data');
        $this->assertCount(1, $data);
        $this->assertEquals('career', $data[0]['category']);
    }

    /** @test */
    public function it_can_filter_listings_by_category_id(): void
    {
        $response = $this->getJson('/api/v1/listings?category_id=career');

        $response->assertStatus(200);
        $data = $response->json('data');
        $this->assertCount(1, $data);
        $this->assertEquals('career', $data[0]['category']);
    }

    /** @test */
    public function it_can_filter_listings_by_location(): void
    {
        $nasrCityListing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'area' => 'nasr_city',
            'status' => 'published',
        ]);

        $response = $this->getJson('/api/v1/listings?area=maadi');

        $response->assertStatus(200);
        $data = $response->json('data');
        $this->assertCount(1, $data);
        $this->assertEquals('maadi', $data[0]['area']);
    }

    /** @test */
    public function it_can_filter_listings_by_location_id(): void
    {
        $response = $this->getJson('/api/v1/listings?location_id=maadi');

        $response->assertStatus(200);
        $data = $response->json('data');
        $this->assertCount(1, $data);
        $this->assertEquals('maadi', $data[0]['area']);
    }

    /** @test */
    public function it_can_filter_listings_by_format(): void
    {
        $onlineListing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'format' => 'online',
            'status' => 'published',
        ]);

        $response = $this->getJson('/api/v1/listings?format=in_person');

        $response->assertStatus(200);
        $data = $response->json('data');
        $this->assertCount(1, $data);
        $this->assertEquals('in_person', $data[0]['format']);
    }

    /** @test */
    public function it_can_filter_listings_by_price_range(): void
    {
        $cheapListing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'price' => 50.00,
            'status' => 'published',
        ]);

        $expensiveListing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'price' => 200.00,
            'status' => 'published',
        ]);

        $response = $this->getJson('/api/v1/listings?min_price=75&max_price=150');

        $response->assertStatus(200);
        $data = $response->json('data');
        $this->assertCount(1, $data);
        $this->assertEquals(100.00, $data[0]['price']);
    }

    /** @test */
    public function it_can_filter_listings_by_min_rating(): void
    {
        $highRatedListing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'rating_average' => 4.8,
            'status' => 'published',
        ]);

        $lowRatedListing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'rating_average' => 3.0,
            'status' => 'published',
        ]);

        $response = $this->getJson('/api/v1/listings?min_rating=4.5');

        $response->assertStatus(200);
        $data = $response->json('data');
        $this->assertCount(2, $data); // Original (4.5) + high rated (4.8)
        $this->assertTrue(collect($data)->every(fn($item) => $item['rating_average'] >= 4.5));
    }

    /** @test */
    public function it_can_filter_listings_by_featured(): void
    {
        $featuredListing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'is_featured' => true,
            'status' => 'published',
        ]);

        $response = $this->getJson('/api/v1/listings?featured=true');

        $response->assertStatus(200);
        $data = $response->json('data');
        $this->assertCount(1, $data);
        $this->assertTrue($data[0]['is_featured']);
    }

    /** @test */
    public function it_can_filter_listings_by_verified_provider(): void
    {
        $unverifiedUser = User::factory()->create();
        $unverifiedProvider = Provider::factory()->create([
            'user_id' => $unverifiedUser->id,
            'is_verified' => false,
            'verification_status' => 'pending',
        ]);

        $unverifiedListing = Listing::factory()->create([
            'provider_id' => $unverifiedProvider->id,
            'status' => 'published',
        ]);

        $response = $this->getJson('/api/v1/listings?verified_provider=true');

        $response->assertStatus(200);
        $data = $response->json('data');
        $this->assertCount(1, $data);
        $this->assertEquals($this->listing->id, $data[0]['id']);
    }

    /** @test */
    public function it_can_sort_listings_by_newest(): void
    {
        $oldListing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'status' => 'published',
            'created_at' => now()->subDays(5),
        ]);

        $response = $this->getJson('/api/v1/listings?sort=newest');

        $response->assertStatus(200);
        $data = $response->json('data');
        $this->assertCount(2, $data);
        // Newest first
        $this->assertGreaterThan(
            strtotime($data[1]['created_at']),
            strtotime($data[0]['created_at'])
        );
    }

    /** @test */
    public function it_can_sort_listings_by_price_low(): void
    {
        $cheapListing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'price' => 50.00,
            'status' => 'published',
        ]);

        $response = $this->getJson('/api/v1/listings?sort=price_low');

        $response->assertStatus(200);
        $data = $response->json('data');
        $this->assertCount(2, $data);
        $this->assertEquals(50.00, $data[0]['price']);
        $this->assertEquals(100.00, $data[1]['price']);
    }

    /** @test */
    public function it_can_sort_listings_by_price_high(): void
    {
        $expensiveListing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'price' => 200.00,
            'status' => 'published',
        ]);

        $response = $this->getJson('/api/v1/listings?sort=price_high');

        $response->assertStatus(200);
        $data = $response->json('data');
        $this->assertCount(2, $data);
        $this->assertEquals(200.00, $data[0]['price']);
        $this->assertEquals(100.00, $data[1]['price']);
    }

    /** @test */
    public function it_can_sort_listings_by_rating(): void
    {
        $highRatedListing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'rating_average' => 4.8,
            'status' => 'published',
        ]);

        $response = $this->getJson('/api/v1/listings?sort=rating');

        $response->assertStatus(200);
        $data = $response->json('data');
        $this->assertCount(2, $data);
        $this->assertEquals(4.8, $data[0]['rating_average']);
        $this->assertEquals(4.5, $data[1]['rating_average']);
    }

    /** @test */
    public function it_returns_pagination_metadata(): void
    {
        // Create enough listings for pagination
        Listing::factory()->count(25)->create([
            'provider_id' => $this->provider->id,
            'status' => 'published',
        ]);

        $response = $this->getJson('/api/v1/listings?per_page=10');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'meta' => [
                    'current_page',
                    'per_page',
                    'total',
                    'last_page',
                    'from',
                    'to',
                ],
            ]);

        $meta = $response->json('meta');
        $this->assertEquals(1, $meta['current_page']);
        $this->assertEquals(10, $meta['per_page']);
        $this->assertEquals(26, $meta['total']); // 25 + 1 original
        $this->assertEquals(3, $meta['last_page']);
    }

    /** @test */
    public function it_can_show_a_specific_listing(): void
    {
        $response = $this->getJson("/api/v1/listings/{$this->listing->id}");

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data' => [
                    'listing' => [
                        'id',
                        'type',
                        'title',
                        'price',
                        'provider' => [
                            'id',
                            'display_name',
                            'is_verified',
                        ],
                        'created_at',
                        'updated_at',
                    ],
                ],
            ]);

        $listing = $response->json('data.listing');
        $this->assertEquals($this->listing->id, $listing['id']);
        $this->assertIsString($listing['created_at']); // ISO-8601
        $this->assertIsFloat($listing['price']); // Numeric
    }

    /** @test */
    public function it_returns_404_for_non_existent_listing(): void
    {
        $response = $this->getJson('/api/v1/listings/99999');

        $response->assertStatus(404)
            ->assertJsonStructure([
                'success',
                'error' => [
                    'code',
                    'message',
                ],
            ]);
    }

    /** @test */
    public function it_returns_404_for_draft_listing(): void
    {
        $draftListing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'status' => 'draft',
        ]);

        $response = $this->getJson("/api/v1/listings/{$draftListing->id}");

        $response->assertStatus(404);
    }

    /** @test */
    public function it_can_get_listings_for_a_provider(): void
    {
        $otherProvider = Provider::factory()->create();
        $otherListing = Listing::factory()->create([
            'provider_id' => $otherProvider->id,
            'status' => 'published',
        ]);

        $response = $this->getJson("/api/v1/providers/{$this->provider->id}/listings");

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data' => [
                    'provider' => [
                        'id',
                        'display_name',
                    ],
                    'data' => [
                        '*' => [
                            'id',
                            'title',
                        ],
                    ],
                    'meta',
                ],
            ]);

        $data = $response->json('data.data');
        $this->assertCount(1, $data);
        $this->assertEquals($this->listing->id, $data[0]['id']);
    }

    /** @test */
    public function it_returns_dates_in_iso8601_format(): void
    {
        $response = $this->getJson("/api/v1/listings/{$this->listing->id}");

        $response->assertStatus(200);
        $listing = $response->json('data.listing');
        
        // Check ISO-8601 format (contains 'T' and timezone)
        $this->assertStringContainsString('T', $listing['created_at']);
        $this->assertStringContainsString('T', $listing['updated_at']);
    }

    /** @test */
    public function it_returns_prices_as_numeric(): void
    {
        $response = $this->getJson("/api/v1/listings/{$this->listing->id}");

        $response->assertStatus(200);
        $listing = $response->json('data.listing');
        
        $this->assertIsFloat($listing['price']);
        if ($listing['original_price']) {
            $this->assertIsFloat($listing['original_price']);
        }
    }
}
