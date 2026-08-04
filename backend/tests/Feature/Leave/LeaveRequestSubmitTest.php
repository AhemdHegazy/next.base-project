<?php

namespace Tests\Feature\Leave;

use App\Models\Employee;
use App\Models\FeatureFlag;
use App\Models\LeaveType;
use App\Models\Project;
use App\Models\PublicHoliday;
use App\Notifications\LeaveRequestSubmittedNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;

class LeaveRequestSubmitTest extends LeaveTestCase
{
    use RefreshDatabase;

    public function test_employee_submits_valid_request_and_pending_days_are_reserved(): void
    {
        Notification::fake();
        $type = $this->annualType();
        $balance = $this->allocate($this->engineer, $type, 21);

        $response = $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type));

        $response->assertStatus(201)
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.total_days', 5)
            ->assertJsonPath('data.employee_id', $this->engineer->id);

        $this->assertSame(5.0, $balance->fresh()->pending_days);
        $this->assertStringStartsWith('LR-', $response->json('data.request_number'));

        // History was written and the project lead was notified (the
        // shared fixture's manager is both the HR manager_id AND the PM
        // of the engineer's project — see the dedicated test below for
        // the case where those two differ).
        $this->assertDatabaseHas('leave_request_actions', [
            'leave_request_id' => $response->json('data.id'),
            'action' => 'submitted',
        ]);
        Notification::assertSentTo($this->managerUser, LeaveRequestSubmittedNotification::class);
    }

    /**
     * `LeaveRequestService::reviewersFor()` resolves reviewers through
     * `ManagerScopeService::reviewingManagersFor()` (the PMs of projects
     * the employee is staffed on), NOT `employees.manager_id`. Set up an
     * engineer whose HR manager_id and project PM are two different
     * people — only the PM can review (via `ManagerScopeService` reach),
     * so only the PM should be notified.
     */
    public function test_leave_request_notifies_the_project_lead_not_the_hr_manager(): void
    {
        Notification::fake();

        $hrManagerUser = $this->makeUser('manager');
        $hrManagerEmployee = Employee::factory()->create(['user_id' => $hrManagerUser->id]);

        $pmUser = $this->makeUser('manager');
        $pmEmployee = Employee::factory()->create(['user_id' => $pmUser->id]);

        $engineerUser = $this->makeUser('user');
        $engineer = Employee::factory()->create([
            'user_id' => $engineerUser->id,
            // HR reporting line — deliberately NOT the lead of any project
            // this engineer is staffed on, so it must NOT be notified.
            'manager_id' => $hrManagerEmployee->id,
        ]);

        $project = Project::factory()->create();
        $project->managers()->attach($pmEmployee->id);
        $project->employees()->attach($engineer->id, [
            'role' => 'member',
            'assigned_at' => now()->toDateString(),
        ]);

        $type = $this->annualType();
        $this->allocate($engineer, $type, 21);

        $this->as($engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->assertStatus(201);

        Notification::assertSentTo($pmUser, LeaveRequestSubmittedNotification::class);
        Notification::assertNotSentTo($hrManagerUser, LeaveRequestSubmittedNotification::class);
    }

    public function test_cannot_request_more_than_available_balance(): void
    {
        $type = $this->annualType();
        $this->allocate($this->engineer, $type, 3);

        $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'INSUFFICIENT_BALANCE');

        $this->assertDatabaseCount('leave_requests', 0);
    }

    public function test_two_pending_requests_cannot_jointly_overspend_the_balance(): void
    {
        $type = $this->annualType();
        $this->allocate($this->engineer, $type, 6);

        // First request holds 5 of the 6 days.
        $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->assertStatus(201);

        // Second (non-overlapping) 5-day request only has 1 day left.
        $sunday = $this->nextSunday()->addWeeks(2);
        $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type, [
                'start_date' => $sunday->toDateString(),
                'end_date' => $sunday->copy()->addDays(4)->toDateString(),
            ]))
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'INSUFFICIENT_BALANCE');
    }

    public function test_overlapping_active_request_is_rejected(): void
    {
        $type = $this->annualType();
        $this->allocate($this->engineer, $type, 21);

        $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->assertStatus(201);

        // Same window again → overlap.
        $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'OVERLAPPING_REQUEST');
    }

    public function test_cancelled_requests_do_not_block_a_new_overlapping_request(): void
    {
        $type = $this->annualType();
        $this->allocate($this->engineer, $type, 21);

        $first = $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->assertStatus(201)
            ->json('data.id');

        $this->as($this->engineerUser)
            ->postJson("/api/v1/leave-requests/{$first}/cancel")
            ->assertStatus(200);

        $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->assertStatus(201);
    }

    public function test_required_attachment_is_enforced(): void
    {
        $type = $this->annualType(['requires_attachment' => true, 'name_en' => 'Sick Leave']);
        $this->allocate($this->engineer, $type, 7);

        $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type, ['reason' => 'Flu.']))
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'ATTACHMENT_REQUIRED');

        Storage::fake('local');
        $this->as($this->engineerUser)
            ->post('/api/v1/leave-requests', $this->submitPayload($type, [
                'reason' => 'Flu.',
                'attachment' => UploadedFile::fake()->create('report.pdf', 100, 'application/pdf'),
            ]), ['Accept' => 'application/json'])
            ->assertStatus(201);

        $path = \App\Models\LeaveRequest::first()->attachment_path;
        Storage::disk('local')->assertExists($path);
    }

    public function test_half_day_produces_decimal_duration(): void
    {
        $type = $this->annualType(['allow_half_day' => true]);
        $this->allocate($this->engineer, $type, 21);

        $response = $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type, [
                'start_half_day' => true,
                'end_half_day' => true,
            ]));

        // 5 working days − 0.5 at each end.
        $response->assertStatus(201)->assertJsonPath('data.total_days', 4);
    }

    public function test_single_day_half_day_counts_half(): void
    {
        $type = $this->annualType(['allow_half_day' => true]);
        $this->allocate($this->engineer, $type, 21);

        $sunday = $this->nextSunday();
        $response = $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type, [
                'start_date' => $sunday->toDateString(),
                'end_date' => $sunday->toDateString(),
                'start_half_day' => true,
            ]));

        $response->assertStatus(201)->assertJsonPath('data.total_days', 0.5);
    }

    public function test_half_day_rejected_when_type_disallows_it(): void
    {
        $type = $this->annualType(['allow_half_day' => false]);
        $this->allocate($this->engineer, $type, 21);

        $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type, ['start_half_day' => true]))
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'HALF_DAY_NOT_ALLOWED');
    }

    public function test_weekends_are_excluded_from_duration(): void
    {
        $type = $this->annualType();
        $this->allocate($this->engineer, $type, 21);

        // Sunday → next Sunday: 8 calendar days including Fri+Sat = 6 working.
        $sunday = $this->nextSunday();
        $response = $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type, [
                'start_date' => $sunday->toDateString(),
                'end_date' => $sunday->copy()->addDays(7)->toDateString(),
            ]));

        $response->assertStatus(201)->assertJsonPath('data.total_days', 6);
    }

    public function test_public_holidays_are_excluded_from_duration(): void
    {
        $type = $this->annualType();
        $this->allocate($this->engineer, $type, 21);

        // Monday inside the week is a holiday → 4 working days.
        PublicHoliday::create([
            'name' => 'Test Holiday',
            'date' => $this->nextSunday()->addDay()->toDateString(),
        ]);

        $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->assertStatus(201)
            ->assertJsonPath('data.total_days', 4);
    }

    public function test_range_of_only_weekends_is_rejected(): void
    {
        $type = $this->annualType();
        $this->allocate($this->engineer, $type, 21);

        // Friday → Saturday with the default Fri+Sat weekend.
        $friday = $this->nextSunday()->addDays(5);
        $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type, [
                'start_date' => $friday->toDateString(),
                'end_date' => $friday->copy()->addDay()->toDateString(),
            ]))
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'NO_WORKING_DAYS');
    }

    public function test_request_spanning_two_years_reserves_both_years_balances(): void
    {
        $type = $this->annualType();
        $year = now()->year;
        $balanceThisYear = $this->allocate($this->engineer, $type, 21, $year);
        $balanceNextYear = $this->allocate($this->engineer, $type, 21, $year + 1);

        $response = $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type, [
                'start_date' => sprintf('%d-12-27', $year),
                'end_date' => sprintf('%d-01-07', $year + 1),
            ]));

        $response->assertStatus(201);
        $byYear = $response->json('data.days_by_year');

        $this->assertArrayHasKey((string) $year, $byYear);
        $this->assertArrayHasKey((string) ($year + 1), $byYear);
        $this->assertEqualsWithDelta(
            $response->json('data.total_days'),
            array_sum($byYear),
            0.001
        );
        $this->assertSame((float) $byYear[(string) $year], $balanceThisYear->fresh()->pending_days);
        $this->assertSame((float) $byYear[(string) ($year + 1)], $balanceNextYear->fresh()->pending_days);
    }

    public function test_non_deducting_type_skips_balance_entirely(): void
    {
        $type = LeaveType::factory()->nonDeducting()->create();

        // No balance row at all — still allowed.
        $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->assertStatus(201);

        $this->assertDatabaseCount('employee_leave_balances', 0);
    }

    public function test_negative_balance_type_allows_overspending(): void
    {
        $type = LeaveType::factory()->allowsNegative()->create();
        $balance = $this->allocate($this->engineer, $type, 1);

        $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->assertStatus(201);

        $this->assertSame(5.0, $balance->fresh()->pending_days);
    }

    public function test_inactive_leave_type_cannot_be_selected(): void
    {
        $type = LeaveType::factory()->inactive()->create();
        $this->allocate($this->engineer, $type, 21);

        $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'LEAVE_TYPE_INACTIVE');
    }

    public function test_inactive_employee_cannot_request_leave(): void
    {
        $type = $this->annualType();
        $this->allocate($this->engineer, $type, 21);
        $this->engineer->update(['status' => 'inactive']);

        $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'EMPLOYEE_INACTIVE');
    }

    public function test_user_without_employee_record_cannot_request_leave(): void
    {
        $accountant = $this->makeUser('accountant');
        $type = $this->annualType();

        $this->as($accountant)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->assertStatus(403);
    }

    public function test_validation_rejects_end_before_start(): void
    {
        $type = $this->annualType();
        $this->allocate($this->engineer, $type, 21);
        $sunday = $this->nextSunday();

        $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type, [
                'start_date' => $sunday->copy()->addDays(4)->toDateString(),
                'end_date' => $sunday->toDateString(),
            ]))
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'VALIDATION_ERROR');
    }

    public function test_unauthenticated_requests_are_rejected(): void
    {
        $this->postJson('/api/v1/leave-requests', [])->assertStatus(401);
    }

    public function test_disabled_leave_flag_returns_503(): void
    {
        FeatureFlag::where('key', 'leave')->update(['is_enabled' => false]);

        $this->as($this->engineerUser)
            ->getJson('/api/v1/leave-requests')
            ->assertStatus(503)
            ->assertJsonPath('error.code', 'FEATURE_DISABLED');
    }

    public function test_server_computes_total_days_ignoring_client_value(): void
    {
        $type = $this->annualType();
        $this->allocate($this->engineer, $type, 21);

        $response = $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type, [
                'total_days' => 1, // must be ignored
            ]));

        $response->assertStatus(201)->assertJsonPath('data.total_days', 5);
    }
}
