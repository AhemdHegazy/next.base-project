<?php

namespace Tests\Feature\Leave;

use App\Models\LeaveRequest;
use Illuminate\Foundation\Testing\RefreshDatabase;

class LeaveCancellationTest extends LeaveTestCase
{
    use RefreshDatabase;

    /** @return array{0: LeaveRequest, 1: \App\Models\EmployeeLeaveBalance} */
    private function approvedRequest(): array
    {
        $type = $this->annualType();
        $balance = $this->allocate($this->engineer, $type, 21);

        $id = $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->assertStatus(201)
            ->json('data.id');

        $this->as($this->managerUser)
            ->postJson("/api/v1/leave-requests/{$id}/approve")
            ->assertStatus(200);

        return [LeaveRequest::findOrFail($id), $balance];
    }

    public function test_owner_cancels_pending_request_and_reservation_is_released(): void
    {
        $type = $this->annualType();
        $balance = $this->allocate($this->engineer, $type, 21);

        $id = $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->json('data.id');

        $this->as($this->engineerUser)
            ->postJson("/api/v1/leave-requests/{$id}/cancel", ['reason' => 'Plans changed.'])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'cancelled');

        $fresh = $balance->fresh();
        $this->assertSame(0.0, $fresh->pending_days);
        $this->assertSame(0.0, $fresh->used_days);

        $this->assertDatabaseHas('leave_request_actions', [
            'leave_request_id' => $id,
            'action' => 'cancelled',
        ]);
    }

    public function test_approved_leave_cannot_be_cancelled_directly(): void
    {
        [$request] = $this->approvedRequest();

        $this->as($this->engineerUser)
            ->postJson("/api/v1/leave-requests/{$request->id}/cancel")
            ->assertStatus(403);
    }

    public function test_approved_leave_cancellation_needs_reviewer_approval_then_restores_balance(): void
    {
        [$request, $balance] = $this->approvedRequest();
        $this->assertSame(5.0, $balance->fresh()->used_days);

        // Reason is mandatory.
        $this->as($this->engineerUser)
            ->postJson("/api/v1/leave-requests/{$request->id}/request-cancellation")
            ->assertStatus(422);

        $this->as($this->engineerUser)
            ->postJson("/api/v1/leave-requests/{$request->id}/request-cancellation", [
                'reason' => 'Trip cancelled.',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'cancellation_requested');

        // Balance untouched until the reviewer signs off.
        $this->assertSame(5.0, $balance->fresh()->used_days);

        $this->as($this->managerUser)
            ->postJson("/api/v1/leave-requests/{$request->id}/approve-cancellation")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'cancelled');

        $fresh = $balance->fresh();
        $this->assertSame(0.0, $fresh->used_days);
        $this->assertNotNull($request->fresh()->balance_restored_at);

        $this->assertDatabaseHas('leave_request_actions', [
            'leave_request_id' => $request->id,
            'action' => 'balance_restored',
        ]);
    }

    public function test_duplicate_cancellation_approval_does_not_restore_twice(): void
    {
        [$request, $balance] = $this->approvedRequest();

        $this->as($this->engineerUser)
            ->postJson("/api/v1/leave-requests/{$request->id}/request-cancellation", ['reason' => 'Trip cancelled.'])
            ->assertStatus(200);

        $this->as($this->managerUser)
            ->postJson("/api/v1/leave-requests/{$request->id}/approve-cancellation")
            ->assertStatus(200);

        // Now cancelled — decideCancellation is no longer available.
        $this->as($this->admin)
            ->postJson("/api/v1/leave-requests/{$request->id}/approve-cancellation")
            ->assertStatus(403);

        $this->assertSame(0.0, $balance->fresh()->used_days);
    }

    public function test_rejecting_cancellation_keeps_the_leave_approved(): void
    {
        [$request, $balance] = $this->approvedRequest();

        $this->as($this->engineerUser)
            ->postJson("/api/v1/leave-requests/{$request->id}/request-cancellation", ['reason' => 'Maybe not.'])
            ->assertStatus(200);

        $this->as($this->managerUser)
            ->postJson("/api/v1/leave-requests/{$request->id}/reject-cancellation", ['note' => 'Already staffed around it.'])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'approved');

        // Deduction stands.
        $this->assertSame(5.0, $balance->fresh()->used_days);
    }

    public function test_started_leave_cannot_request_cancellation(): void
    {
        $type = $this->annualType();
        $balance = $this->allocate($this->engineer, $type, 21);

        // Force an approved request that started last week (bypasses the
        // API date window on purpose — legacy data shape).
        $request = LeaveRequest::create([
            'request_number' => 'LR-TEST-00001',
            'employee_id' => $this->engineer->id,
            'leave_type_id' => $type->id,
            'start_date' => now()->subDays(7)->toDateString(),
            'end_date' => now()->addDays(2)->toDateString(),
            'total_days' => 5,
            'days_by_year' => [(string) now()->year => 5.0],
            'reason' => 'Long trip.',
            'status' => 'approved',
            'balance_deducted_at' => now()->subDays(8),
        ]);
        $balance->update(['used_days' => 5]);

        $this->as($this->engineerUser)
            ->postJson("/api/v1/leave-requests/{$request->id}/request-cancellation", ['reason' => 'Too late.'])
            ->assertStatus(403);
    }

    public function test_manager_cannot_cancel_on_behalf_of_employee(): void
    {
        $type = $this->annualType();
        $this->allocate($this->engineer, $type, 21);

        $id = $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->json('data.id');

        $this->as($this->managerUser)
            ->postJson("/api/v1/leave-requests/{$id}/cancel")
            ->assertStatus(403);
    }
}
