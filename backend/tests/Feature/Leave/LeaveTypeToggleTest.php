<?php

namespace Tests\Feature\Leave;

use App\Models\LeaveType;
use Illuminate\Foundation\Testing\RefreshDatabase;

/**
 * Edge case: "historical requests must remain valid when leave type
 * settings change." The `deducts_balance` snapshot on the request —
 * not the live type config — drives every balance movement.
 */
class LeaveTypeToggleTest extends LeaveTestCase
{
    use RefreshDatabase;

    public function test_cancel_releases_reservation_even_after_type_stops_deducting(): void
    {
        $type = $this->annualType();
        $balance = $this->allocate($this->engineer, $type, 21);

        $id = $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->assertStatus(201)
            ->json('data.id');
        $this->assertSame(5.0, $balance->fresh()->pending_days);

        // Admin flips the type to non-deducting while the request waits.
        $type->update(['deduct_from_balance' => false]);

        $this->as($this->engineerUser)
            ->postJson("/api/v1/leave-requests/{$id}/cancel")
            ->assertStatus(200);

        // The reservation made at submission time is still released.
        $this->assertSame(0.0, $balance->fresh()->pending_days);
    }

    public function test_rejection_releases_reservation_even_after_type_stops_deducting(): void
    {
        $type = $this->annualType();
        $balance = $this->allocate($this->engineer, $type, 21);

        $id = $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->json('data.id');

        $type->update(['deduct_from_balance' => false]);

        $this->as($this->managerUser)
            ->postJson("/api/v1/leave-requests/{$id}/reject", ['rejection_reason' => 'No longer needed.'])
            ->assertStatus(200);

        $fresh = $balance->fresh();
        $this->assertSame(0.0, $fresh->pending_days);
        $this->assertSame(0.0, $fresh->used_days);
    }

    public function test_approval_still_deducts_per_the_submission_snapshot(): void
    {
        $type = $this->annualType();
        $balance = $this->allocate($this->engineer, $type, 21);

        $id = $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->json('data.id');

        $type->update(['deduct_from_balance' => false]);

        $this->as($this->managerUser)
            ->postJson("/api/v1/leave-requests/{$id}/approve")
            ->assertStatus(200);

        // The submission-time reservation converts to used — nothing strands.
        $fresh = $balance->fresh();
        $this->assertSame(5.0, $fresh->used_days);
        $this->assertSame(0.0, $fresh->pending_days);
    }

    public function test_non_deducting_submission_never_deducts_even_if_type_starts_deducting(): void
    {
        $type = LeaveType::factory()->nonDeducting()->create();
        $balance = $this->allocate($this->engineer, $type, 21);

        $id = $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->assertStatus(201)
            ->json('data.id');
        $this->assertSame(0.0, $balance->fresh()->pending_days);

        $type->update(['deduct_from_balance' => true]);

        $this->as($this->managerUser)
            ->postJson("/api/v1/leave-requests/{$id}/approve")
            ->assertStatus(200);

        // No reservation was ever made — approval must not invent one.
        $fresh = $balance->fresh();
        $this->assertSame(0.0, $fresh->used_days);
        $this->assertSame(0.0, $fresh->pending_days);
    }

    public function test_edit_cannot_stretch_beyond_365_days(): void
    {
        $type = $this->annualType();
        $this->allocate($this->engineer, $type, 21);

        $id = $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->json('data.id');

        $this->as($this->engineerUser)
            ->putJson("/api/v1/leave-requests/{$id}", [
                'end_date' => $this->nextSunday()->addDays(500)->toDateString(),
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'RANGE_TOO_WIDE');
    }
}
