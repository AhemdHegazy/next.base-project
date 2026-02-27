<?php

namespace Tests\Feature;

use App\Http\Resources\ListingResource;
use App\Models\Listing;
use App\Models\ListingSlot;
use App\Models\Provider;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ListingAvailabilityStatusTest extends TestCase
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
    }

    /** @test */
    public function listing_with_only_past_slots_returns_no_slots_configured(): void
    {
        // Create a published listing
        $listing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'status' => 'published',
            'max_capacity' => 10,
        ]);

        // Create a slot with slot_date < today (past slot)
        $pastDate = Carbon::now()->subDays(5)->format('Y-m-d');
        ListingSlot::create([
            'listing_id' => $listing->id,
            'slot_date' => $pastDate,
            'start_time' => '10:00:00',
            'end_time' => '12:00:00',
            'capacity' => 10,
            'current_bookings' => 0,
            'is_available' => true,
        ]);

        // Load the listing with slots relationship
        $listing->load('slots');

        // Create ListingResource instance
        $resource = new ListingResource($listing);
        $resourceArray = $resource->toArray(request());

        // Assert availability_status is 'no_slots_configured'
        $this->assertEquals('no_slots_configured', $resourceArray['availability_status']);
    }

    /** @test */
    public function listing_with_future_slots_returns_available(): void
    {
        // Create a published listing
        $listing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'status' => 'published',
            'max_capacity' => 10,
        ]);

        // Create a slot with slot_date >= today (future slot)
        $futureDate = Carbon::now()->addDays(5)->format('Y-m-d');
        ListingSlot::create([
            'listing_id' => $listing->id,
            'slot_date' => $futureDate,
            'start_time' => '10:00:00',
            'end_time' => '12:00:00',
            'capacity' => 10,
            'current_bookings' => 0,
            'is_available' => true,
        ]);

        // Load the listing with slots relationship
        $listing->load('slots');

        // Create ListingResource instance
        $resource = new ListingResource($listing);
        $resourceArray = $resource->toArray(request());

        // Assert availability_status is 'available'
        $this->assertEquals('available', $resourceArray['availability_status']);
    }

    /** @test */
    public function listing_with_no_slots_returns_no_slots_configured(): void
    {
        // Create a published listing without any slots
        $listing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'status' => 'published',
            'max_capacity' => 10,
        ]);

        // Load the listing (no slots)
        $listing->load('slots');

        // Create ListingResource instance
        $resource = new ListingResource($listing);
        $resourceArray = $resource->toArray(request());

        // Assert availability_status is 'no_slots_configured'
        $this->assertEquals('no_slots_configured', $resourceArray['availability_status']);
    }

    /** @test */
    public function listing_with_fully_booked_slots_returns_fully_booked(): void
    {
        // Create a published listing
        $listing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'status' => 'published',
            'max_capacity' => 10,
        ]);

        // Create a future slot that is fully booked
        $futureDate = Carbon::now()->addDays(5)->format('Y-m-d');
        ListingSlot::create([
            'listing_id' => $listing->id,
            'slot_date' => $futureDate,
            'start_time' => '10:00:00',
            'end_time' => '12:00:00',
            'capacity' => 10,
            'current_bookings' => 10, // Fully booked
            'is_available' => true,
        ]);

        // Load the listing with slots relationship
        $listing->load('slots');

        // Create ListingResource instance
        $resource = new ListingResource($listing);
        $resourceArray = $resource->toArray(request());

        // Assert availability_status is 'fully_booked'
        $this->assertEquals('fully_booked', $resourceArray['availability_status']);
    }

    /** @test */
    public function listing_with_mixed_past_and_future_slots_returns_available(): void
    {
        // Create a published listing
        $listing = Listing::factory()->create([
            'provider_id' => $this->provider->id,
            'status' => 'published',
            'max_capacity' => 10,
        ]);

        // Create a past slot
        $pastDate = Carbon::now()->subDays(5)->format('Y-m-d');
        ListingSlot::create([
            'listing_id' => $listing->id,
            'slot_date' => $pastDate,
            'start_time' => '10:00:00',
            'end_time' => '12:00:00',
            'capacity' => 10,
            'current_bookings' => 0,
            'is_available' => true,
        ]);

        // Create a future slot
        $futureDate = Carbon::now()->addDays(5)->format('Y-m-d');
        ListingSlot::create([
            'listing_id' => $listing->id,
            'slot_date' => $futureDate,
            'start_time' => '14:00:00',
            'end_time' => '16:00:00',
            'capacity' => 10,
            'current_bookings' => 0,
            'is_available' => true,
        ]);

        // Load the listing with slots relationship
        $listing->load('slots');

        // Create ListingResource instance
        $resource = new ListingResource($listing);
        $resourceArray = $resource->toArray(request());

        // Assert availability_status is 'available' (because future slot exists)
        $this->assertEquals('available', $resourceArray['availability_status']);
    }
}
