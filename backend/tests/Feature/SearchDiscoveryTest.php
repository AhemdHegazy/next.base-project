<?php

namespace Tests\Feature;

use App\Models\Listing;
use App\Models\Provider;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SearchDiscoveryTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $user = User::factory()->create();
        $this->provider = Provider::factory()->create([
            'user_id' => $user->id,
            'display_name' => 'John Doe',
        ]);
    }

    /** @test */
    public function it_requires_minimum_2_characters(): void
    {
        $response = $this->getJson('/api/v1/search?q=a');

        $response->assertStatus(400)
            ->assertJsonStructure([
                'success',
                'error' => [
                    'code',
                    'message',
                ],
            ]);
    }

    /** @test */
    public function it_can_search_listings_by_title(): void
    {
        $listing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'title' => 'Career Development Workshop',
            'status' => 'published',
        ]);

        $response = $this->getJson('/api/v1/search?q=Career');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data' => [
                    'query',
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
        $this->assertEquals($listing->id, $data[0]['id']);
    }

    /** @test */
    public function it_can_search_listings_by_description(): void
    {
        $listing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'description' => 'Learn advanced programming techniques',
            'status' => 'published',
        ]);

        $response = $this->getJson('/api/v1/search?q=programming');

        $response->assertStatus(200);
        $data = $response->json('data.data');
        $this->assertCount(1, $data);
        $this->assertEquals($listing->id, $data[0]['id']);
    }

    /** @test */
    public function it_can_search_listings_by_provider_name(): void
    {
        $listing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'status' => 'published',
        ]);

        $response = $this->getJson('/api/v1/search?q=John');

        $response->assertStatus(200);
        $data = $response->json('data.data');
        $this->assertCount(1, $data);
        $this->assertEquals($listing->id, $data[0]['id']);
    }

    /** @test */
    public function search_is_case_insensitive(): void
    {
        $listing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'title' => 'Career Development Workshop',
            'status' => 'published',
        ]);

        $response = $this->getJson('/api/v1/search?q=CAREER');

        $response->assertStatus(200);
        $data = $response->json('data.data');
        $this->assertCount(1, $data);
    }

    /** @test */
    public function it_only_searches_published_listings(): void
    {
        $publishedListing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'title' => 'Published Workshop',
            'status' => 'published',
        ]);

        $draftListing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'title' => 'Draft Workshop',
            'status' => 'draft',
        ]);

        $response = $this->getJson('/api/v1/search?q=Workshop');

        $response->assertStatus(200);
        $data = $response->json('data.data');
        $this->assertCount(1, $data);
        $this->assertEquals($publishedListing->id, $data[0]['id']);
    }

    /** @test */
    public function it_supports_filters_with_search(): void
    {
        $eventListing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'title' => 'Tech Event',
            'type' => 'event',
            'status' => 'published',
        ]);

        $consultationListing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'title' => 'Tech Consultation',
            'type' => 'consultation',
            'status' => 'published',
        ]);

        $response = $this->getJson('/api/v1/search?q=Tech&type=event');

        $response->assertStatus(200);
        $data = $response->json('data.data');
        $this->assertCount(1, $data);
        $this->assertEquals('event', $data[0]['type']);
    }

    /** @test */
    public function it_returns_empty_results_for_no_matches(): void
    {
        $response = $this->getJson('/api/v1/search?q=NonexistentTerm12345');

        $response->assertStatus(200);
        $data = $response->json('data.data');
        $this->assertCount(0, $data);
        $this->assertEquals(0, $response->json('data.meta.total'));
    }
}



