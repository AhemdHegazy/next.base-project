<?php

namespace Tests\Feature\Leave;

use App\Models\Employee;
use App\Models\PublicHoliday;
use Illuminate\Foundation\Testing\RefreshDatabase;

class LeaveCalendarTest extends LeaveTestCase
{
    use RefreshDatabase;

    private function approvedRequestFor(Employee $employee, \App\Models\User $owner, int $weeksOut = 1): string
    {
        $type = $this->annualType();
        $this->allocate($employee, $type, 21);

        $sunday = $this->nextSunday()->addWeeks($weeksOut);
        $id = $this->as($owner)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type, [
                'start_date' => $sunday->toDateString(),
                'end_date' => $sunday->copy()->addDays(2)->toDateString(),
            ]))
            ->assertStatus(201)
            ->json('data.id');

        $this->as($this->admin)
            ->postJson("/api/v1/leave-requests/{$id}/approve")
            ->assertStatus(200);

        return $id;
    }

    private function calendarWindow(): string
    {
        return sprintf(
            'start=%s&end=%s',
            now()->toDateString(),
            now()->addDays(60)->toDateString(),
        );
    }

    public function test_engineer_sees_own_leave_and_department_approved_only_with_no_private_fields(): void
    {
        // Same-department colleague with approved leave.
        $colleagueUser = $this->makeUser('user');
        $colleague = Employee::factory()->create([
            'user_id' => $colleagueUser->id,
            'department' => $this->engineer->department,
        ]);
        $colleagueId = $this->approvedRequestFor($colleague, $colleagueUser, 1);

        // Different-department employee — must stay invisible.
        $otherUser = $this->makeUser('user');
        $otherDepartment = $this->engineer->department === 'Engineering' ? 'Accounting' : 'Engineering';
        $other = Employee::factory()->create([
            'user_id' => $otherUser->id,
            'department' => $otherDepartment,
        ]);
        $otherId = $this->approvedRequestFor($other, $otherUser, 2);

        // The engineer's own PENDING request is visible to them.
        $type = $this->annualType();
        $this->allocate($this->engineer, $type, 21);
        $sunday = $this->nextSunday()->addWeeks(3);
        $ownId = $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type, [
                'start_date' => $sunday->toDateString(),
                'end_date' => $sunday->copy()->addDays(1)->toDateString(),
            ]))
            ->json('data.id');

        $response = $this->as($this->engineerUser)
            ->getJson('/api/v1/leave-calendar?'.$this->calendarWindow())
            ->assertStatus(200);

        $entries = collect($response->json('data.entries'));
        $ids = $entries->pluck('id');

        $this->assertContains($colleagueId, $ids);
        $this->assertContains($ownId, $ids);
        $this->assertNotContains($otherId, $ids);

        // Privacy: no reason / attachment / messages in any entry.
        foreach ($entries as $entry) {
            $this->assertArrayNotHasKey('reason', $entry);
            $this->assertArrayNotHasKey('attachment', $entry);
            $this->assertArrayNotHasKey('rejection_reason', $entry);
            $this->assertArrayNotHasKey('modification_message', $entry);
        }
    }

    /**
     * Managers are admin-equivalent, so the calendar is company-wide for
     * them — pending requests in their own team plus everyone else's.
     */
    public function test_manager_sees_pending_and_outsiders_like_an_admin(): void
    {
        // Engineer (direct report) submits a pending request.
        $type = $this->annualType();
        $this->allocate($this->engineer, $type, 21);
        $pendingId = $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->json('data.id');

        // Outsider approved request.
        $outsiderUser = $this->makeUser('user');
        $outsider = Employee::factory()->create(['user_id' => $outsiderUser->id]);
        $outsiderId = $this->approvedRequestFor($outsider, $outsiderUser, 2);

        $ids = collect($this->as($this->managerUser)
            ->getJson('/api/v1/leave-calendar?'.$this->calendarWindow())
            ->assertStatus(200)
            ->json('data.entries'))->pluck('id');

        $this->assertContains($pendingId, $ids);
        $this->assertContains($outsiderId, $ids);

        // Admin sees both.
        $adminIds = collect($this->as($this->admin)
            ->getJson('/api/v1/leave-calendar?'.$this->calendarWindow())
            ->json('data.entries'))->pluck('id');
        $this->assertContains($pendingId, $adminIds);
        $this->assertContains($outsiderId, $adminIds);
    }

    public function test_calendar_includes_public_holidays_and_rejects_wide_ranges(): void
    {
        PublicHoliday::create(['name' => 'Sham El-Nessim', 'date' => now()->addDays(10)->toDateString()]);

        $this->as($this->engineerUser)
            ->getJson('/api/v1/leave-calendar?'.$this->calendarWindow())
            ->assertStatus(200)
            ->assertJsonPath('data.holidays.0.name', 'Sham El-Nessim');

        $this->as($this->engineerUser)
            ->getJson(sprintf(
                '/api/v1/leave-calendar?start=%s&end=%s',
                now()->toDateString(),
                now()->addDays(365)->toDateString(),
            ))
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'RANGE_TOO_WIDE');
    }

    public function test_calendar_requires_the_date_window(): void
    {
        $this->as($this->engineerUser)
            ->getJson('/api/v1/leave-calendar')
            ->assertStatus(422);
    }

    public function test_index_scoping_engineer_sees_own_manager_sees_everything(): void
    {
        $type = $this->annualType();
        $this->allocate($this->engineer, $type, 21);
        $ownId = $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->json('data.id');

        $outsiderUser = $this->makeUser('user');
        $outsider = Employee::factory()->create(['user_id' => $outsiderUser->id]);
        $this->allocate($outsider, $type, 21);
        $sunday = $this->nextSunday()->addWeeks(2);
        $outsiderId = $this->as($outsiderUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type, [
                'start_date' => $sunday->toDateString(),
                'end_date' => $sunday->copy()->addDays(1)->toDateString(),
            ]))
            ->json('data.id');

        // Engineer list: own only.
        $ids = collect($this->as($this->engineerUser)->getJson('/api/v1/leave-requests')->json('data'))->pluck('id');
        $this->assertContains($ownId, $ids);
        $this->assertNotContains($outsiderId, $ids);

        // Manager list: still company-wide — LeaveRequestController::index()
        // has its own dormant `isAdmin()`-first scoping guard (mirrors
        // LeaveRequestPolicy's pre-change shape) that is OUT OF SCOPE for
        // this policy change and stays inert until a later task activates
        // it. This is a known, temporary list/detail mismatch (the same
        // class of issue Task 4a flagged for Project/Task lists).
        $ids = collect($this->as($this->managerUser)->getJson('/api/v1/leave-requests')->json('data'))->pluck('id');
        $this->assertContains($ownId, $ids);
        $this->assertContains($outsiderId, $ids);

        // ...but LeaveRequestPolicy::view() IS scoped now: the outsider has
        // no project link to the manager, so opening their detail 403s even
        // though the list above still surfaced the row.
        $this->as($this->managerUser)
            ->getJson("/api/v1/leave-requests/{$outsiderId}")
            ->assertStatus(403);

        // Owner detail carries allowed_actions + history.
        $detail = $this->as($this->engineerUser)
            ->getJson("/api/v1/leave-requests/{$ownId}")
            ->assertStatus(200)
            ->json('data');
        $this->assertTrue($detail['allowed_actions']['can_cancel']);
        $this->assertFalse($detail['allowed_actions']['can_review']);
        $this->assertNotEmpty($detail['history']);
    }
}
