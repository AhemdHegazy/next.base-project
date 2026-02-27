<?php

namespace Tests\Feature;

use App\Models\Listing;
use App\Models\ListingOccurrence;
use App\Models\Provider;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class EventDiscoveryTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $user = User::factory()->create();
        $this->provider = Provider::factory()->create(['user_id' => $user->id]);
    }

    /** @test */
    public function it_returns_events_for_current_week(): void
    {
        // Create event with occurrence in current week
        $event = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'type' => 'event',
            'status' => 'published',
        ]);

        $occurrence = ListingOccurrence::factory()->create([
            'listing_id' => $event->id,
            'occurrence_date' => now()->addDays(2), // Within current week
            'is_available' => true,
        ]);

        $response = $this->getJson('/api/v1/events?week=current');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data' => [
                    'week' => [
                        'start',
                        'end',
                    ],
                    'data' => [
                        '*' => [
                            'id',
                            'type',
                            'title',
                            'occurrences',
                        ],
                    ],
                    'count',
                ],
            ]);

        $data = $response->json('data.data');
        $this->assertCount(1, $data);
        $this->assertEquals('event', $data[0]['type']);
    }

    /** @test */
    public function it_only_returns_upcoming_events(): void
    {
        // Past event
        $pastEvent = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'type' => 'event',
            'status' => 'published',
        ]);

        ListingOccurrence::factory()->create([
            'listing_id' => $pastEvent->id,
            'occurrence_date' => now()->subDays(1), // Past
            'is_available' => true,
        ]);

        // Future event
        $futureEvent = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'type' => 'event',
            'status' => 'published',
        ]);

        ListingOccurrence::factory()->create([
            'listing_id' => $futureEvent->id,
            'occurrence_date' => now()->addDays(2), // Future
            'is_available' => true,
        ]);

        $response = $this->getJson('/api/v1/events?week=current');

        $response->assertStatus(200);
        $data = $response->json('data.data');
        $this->assertCount(1, $data);
        $this->assertEquals($futureEvent->id, $data[0]['id']);
    }

    /** @test */
    public function it_only_returns_available_occurrences(): void
    {
        $event = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'type' => 'event',
            'status' => 'published',
        ]);

        $availableOccurrence = ListingOccurrence::factory()->create([
            'listing_id' => $event->id,
            'occurrence_date' => now()->addDays(2),
            'is_available' => true,
        ]);

        $unavailableOccurrence = ListingOccurrence::factory()->create([
            'listing_id' => $event->id,
            'occurrence_date' => now()->addDays(3),
            'is_available' => false,
        ]);

        $response = $this->getJson('/api/v1/events?week=current');

        $response->assertStatus(200);
        $data = $response->json('data.data');
        $this->assertCount(1, $data);
        $occurrences = $data[0]['occurrences'];
        $this->assertCount(1, $occurrences);
        $this->assertEquals($availableOccurrence->id, $occurrences[0]['id']);
    }

    /** @test */
    public function it_excludes_consultations(): void
    {
        $consultation = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'type' => 'consultation',
            'status' => 'published',
        ]);

        $response = $this->getJson('/api/v1/events?week=current');

        $response->assertStatus(200);
        $data = $response->json('data.data');
        $this->assertCount(0, $data);
    }

    /** @test */
    public function it_excludes_draft_listings(): void
    {
        $draftEvent = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'type' => 'event',
            'status' => 'draft',
        ]);

        ListingOccurrence::factory()->create([
            'listing_id' => $draftEvent->id,
            'occurrence_date' => now()->addDays(2),
            'is_available' => true,
        ]);

        $response = $this->getJson('/api/v1/events?week=current');

        $response->assertStatus(200);
        $data = $response->json('data.data');
        $this->assertCount(0, $data);
    }

    /** @test */
    public function it_returns_week_boundaries_in_iso8601(): void
    {
        $response = $this->getJson('/api/v1/events?week=current');

        $response->assertStatus(200);
        $week = $response->json('data.week');
        
        $this->assertStringContainsString('T', $week['start']); // ISO-8601
        $this->assertStringContainsString('T', $week['end']); // ISO-8601
    }
}



