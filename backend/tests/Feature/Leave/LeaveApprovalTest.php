<?php

namespace Tests\Feature\Leave;

use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Notifications\LeaveRequestApprovedNotification;
use App\Notifications\LeaveRequestModificationRequestedNotification;
use App\Notifications\LeaveRequestRejectedNotification;
use App\Services\LeaveApprovalService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;

class LeaveApprovalTest extends LeaveTestCase
{
    use RefreshDatabase;

    /** @return array{0: LeaveRequest, 1: \App\Models\EmployeeLeaveBalance} */
    private function pendingRequest(float $allocated = 21): array
    {
        $type = $this->annualType();
        $balance = $this->allocate($this->engineer, $type, $allocated);

        $id = $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->assertStatus(201)
            ->json('data.id');

        return [LeaveRequest::findOrFail($id), $balance];
    }

    public function test_manager_approves_direct_report_and_balance_moves_once(): void
    {
        Notification::fake();
        [$request, $balance] = $this->pendingRequest();

        $this->as($this->managerUser)
            ->postJson("/api/v1/leave-requests/{$request->id}/approve")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'approved');

        $fresh = $balance->fresh();
        $this->assertSame(5.0, $fresh->used_days);
        $this->assertSame(0.0, $fresh->pending_days);
        $this->assertNotNull($request->fresh()->balance_deducted_at);

        $this->assertDatabaseHas('leave_request_actions', [
            'leave_request_id' => $request->id,
            'action' => 'balance_deducted',
        ]);
        Notification::assertSentTo($this->engineerUser, LeaveRequestApprovedNotification::class);
    }

    public function test_duplicate_approval_does_not_deduct_twice(): void
    {
        [$request, $balance] = $this->pendingRequest();

        $this->as($this->managerUser)
            ->postJson("/api/v1/leave-requests/{$request->id}/approve")
            ->assertStatus(200);

        // Second reviewer (admin) races in after the decision landed.
        $this->as($this->admin)
            ->postJson("/api/v1/leave-requests/{$request->id}/approve")
            ->assertStatus(403); // no longer reviewable → policy denies

        $fresh = $balance->fresh();
        $this->assertSame(5.0, $fresh->used_days);
        $this->assertSame(0.0, $fresh->pending_days);
    }

    public function test_idempotency_marker_blocks_double_deduction_even_if_status_regresses(): void
    {
        [$request, $balance] = $this->pendingRequest();

        $this->as($this->managerUser)
            ->postJson("/api/v1/leave-requests/{$request->id}/approve")
            ->assertStatus(200);

        // Simulate a broken client/state glitch: status flips back to
        // pending but the deduction marker remains.
        $request->fresh()->update(['status' => 'pending']);

        app(LeaveApprovalService::class)->approve($request->fresh(), $this->admin);

        $fresh = $balance->fresh();
        $this->assertSame(5.0, $fresh->used_days, 'used_days must not double');
    }

    /**
     * Manager admin-equivalence is revoked: reviewer scope is now
     * ManagerScopeService reach (projects the manager leads + self). An
     * outsider with no project link to the manager is out of reach, so
     * approval 403s even though the no-self-approval rule (a separate,
     * ownership-based guard) doesn't apply here.
     */
    public function test_manager_cannot_approve_unrelated_employees_request(): void
    {
        $type = $this->annualType();
        $outsider = Employee::factory()->create(); // no manager link
        $outsiderUser = $this->makeUser('user');
        $outsider->update(['user_id' => $outsiderUser->id]);
        $this->allocate($outsider, $type, 21);

        $id = $this->as($outsiderUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->assertStatus(201)
            ->json('data.id');

        $this->as($this->managerUser)
            ->postJson("/api/v1/leave-requests/{$id}/approve")
            ->assertStatus(403);
    }

    public function test_no_self_approval_even_for_admins(): void
    {
        $type = $this->annualType();
        $adminEmployee = Employee::factory()->create(['user_id' => $this->admin->id]);
        $this->allocate($adminEmployee, $type, 21);

        $id = $this->as($this->admin)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->assertStatus(201)
            ->json('data.id');

        $this->as($this->admin)
            ->postJson("/api/v1/leave-requests/{$id}/approve")
            ->assertStatus(403);
    }

    public function test_engineer_cannot_approve_anything(): void
    {
        [$request] = $this->pendingRequest();

        $this->as($this->engineerUser)
            ->postJson("/api/v1/leave-requests/{$request->id}/approve")
            ->assertStatus(403);
    }

    public function test_rejection_requires_reason_and_releases_pending_days(): void
    {
        Notification::fake();
        [$request, $balance] = $this->pendingRequest();

        // Missing reason → validation failure.
        $this->as($this->managerUser)
            ->postJson("/api/v1/leave-requests/{$request->id}/reject")
            ->assertStatus(422);

        $this->as($this->managerUser)
            ->postJson("/api/v1/leave-requests/{$request->id}/reject", [
                'rejection_reason' => 'Project deadline that week.',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'rejected');

        $fresh = $balance->fresh();
        $this->assertSame(0.0, $fresh->pending_days);
        $this->assertSame(0.0, $fresh->used_days);
        Notification::assertSentTo($this->engineerUser, LeaveRequestRejectedNotification::class);
    }

    public function test_modification_request_and_resubmit_flow(): void
    {
        Notification::fake();
        [$request, $balance] = $this->pendingRequest();

        // Manager asks for changes — message required.
        $this->as($this->managerUser)
            ->postJson("/api/v1/leave-requests/{$request->id}/request-modification")
            ->assertStatus(422);

        $this->as($this->managerUser)
            ->postJson("/api/v1/leave-requests/{$request->id}/request-modification", [
                'modification_message' => 'Please shift by one week.',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'modification_requested');

        Notification::assertSentTo($this->engineerUser, LeaveRequestModificationRequestedNotification::class);
        // Reservation is kept while the employee edits.
        $this->assertSame(5.0, $balance->fresh()->pending_days);

        // Employee resubmits with new dates (3 working days).
        $sunday = $this->nextSunday()->addWeeks(2);
        $this->as($this->engineerUser)
            ->postJson("/api/v1/leave-requests/{$request->id}/resubmit", [
                'start_date' => $sunday->toDateString(),
                'end_date' => $sunday->copy()->addDays(2)->toDateString(),
                'employee_response' => 'Moved a week later, shortened.',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'resubmitted')
            ->assertJsonPath('data.total_days', 3);

        // Reservation swapped to the new amount.
        $this->assertSame(3.0, $balance->fresh()->pending_days);

        // Manager approves the resubmission.
        $this->as($this->managerUser)
            ->postJson("/api/v1/leave-requests/{$request->id}/approve")
            ->assertStatus(200);

        $fresh = $balance->fresh();
        $this->assertSame(3.0, $fresh->used_days);
        $this->assertSame(0.0, $fresh->pending_days);
    }

    public function test_approval_revalidates_balance_shrunk_while_pending(): void
    {
        [$request, $balance] = $this->pendingRequest();

        // Admin slashes the allocation to 2 days while the request waits.
        $balance->update(['allocated_days' => 2]);

        $this->as($this->managerUser)
            ->postJson("/api/v1/leave-requests/{$request->id}/approve")
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'INSUFFICIENT_BALANCE');

        $this->assertSame('pending', $request->fresh()->status->value);
        $this->assertSame(0.0, $balance->fresh()->used_days);
    }

    public function test_approving_an_inactive_employees_request_fails(): void
    {
        [$request] = $this->pendingRequest();
        $this->engineer->update(['status' => 'inactive']);

        $this->as($this->managerUser)
            ->postJson("/api/v1/leave-requests/{$request->id}/approve")
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'EMPLOYEE_INACTIVE');
    }

    public function test_owner_can_edit_pending_request_and_reservation_follows(): void
    {
        [$request, $balance] = $this->pendingRequest();

        $sunday = $this->nextSunday()->addWeeks(3);
        $this->as($this->engineerUser)
            ->putJson("/api/v1/leave-requests/{$request->id}", [
                'start_date' => $sunday->toDateString(),
                'end_date' => $sunday->copy()->addDay()->toDateString(),
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.total_days', 2);

        $this->assertSame(2.0, $balance->fresh()->pending_days);
    }

    public function test_owner_cannot_edit_someone_elses_request(): void
    {
        [$request] = $this->pendingRequest();
        $stranger = $this->makeUser('user');
        Employee::factory()->create(['user_id' => $stranger->id]);

        $this->as($stranger)
            ->putJson("/api/v1/leave-requests/{$request->id}", ['reason' => 'hijack'])
            ->assertStatus(403);
    }

    /**
     * The reviewer inbox is scoped to `ManagerScopeService` reach (own row +
     * members of projects they lead) — an outsider with no project link to
     * the manager never appears. Their own request is filtered out too, but
     * that exclusion is ownership-based, not role-based, so it applies to
     * admins reviewing their own requests as well.
     */
    public function test_pending_review_inbox_is_scoped_to_reach_and_excludes_own_requests(): void
    {
        $type = $this->annualType();
        $this->allocate($this->engineer, $type, 21);
        $this->allocate($this->managerEmployee, $type, 21);

        // Engineer's request — inside the manager's scope.
        $scopedId = $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->json('data.id');

        // Manager's own request — must NOT show in their inbox.
        $sunday = $this->nextSunday()->addWeeks(2);
        $ownId = $this->as($this->managerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type, [
                'start_date' => $sunday->toDateString(),
                'end_date' => $sunday->copy()->addDays(2)->toDateString(),
            ]))
            ->json('data.id');

        // Outsider's request — no project link to the manager, so out of reach.
        $outsiderUser = $this->makeUser('user');
        $outsider = Employee::factory()->create(['user_id' => $outsiderUser->id]);
        $this->allocate($outsider, $type, 21);
        $sunday = $this->nextSunday()->addWeeks(4);
        $outsiderId = $this->as($outsiderUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type, [
                'start_date' => $sunday->toDateString(),
                'end_date' => $sunday->copy()->addDays(2)->toDateString(),
            ]))
            ->json('data.id');

        $ids = collect($this->as($this->managerUser)
            ->getJson('/api/v1/leave-requests/pending-review')
            ->assertStatus(200)
            ->json('data'))->pluck('id');

        $this->assertContains($scopedId, $ids);
        $this->assertNotContains($outsiderId, $ids);
        $this->assertNotContains($ownId, $ids);

        // Balance snapshot is attached for the reviewer column.
        $row = collect($this->as($this->managerUser)
            ->getJson('/api/v1/leave-requests/pending-review')
            ->json('data'))->firstWhere('id', $scopedId);
        $this->assertNotEmpty($row['balance_snapshot']);

        // Engineers are kept out by middleware.
        $this->as($this->engineerUser)
            ->getJson('/api/v1/leave-requests/pending-review')
            ->assertStatus(403);
    }
}
