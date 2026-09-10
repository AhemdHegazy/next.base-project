<?php

namespace Tests\Feature\Leave;

use App\Models\Employee;
use App\Models\EmployeeLeaveBalance;
use App\Notifications\LeaveBalanceAdjustedNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;

class LeaveBalanceTest extends LeaveTestCase
{
    use RefreshDatabase;

    public function test_employee_views_own_balances_with_placeholders_for_unallocated_types(): void
    {
        $allocated = $this->annualType();
        $unallocated = $this->annualType(['name_en' => 'Casual Leave']);
        $this->allocate($this->engineer, $allocated, 21);

        $response = $this->as($this->engineerUser)
            ->getJson('/api/v1/my-leave-balances')
            ->assertStatus(200);

        $rows = collect($response->json('data'));
        $this->assertCount(2, $rows);

        $allocatedRow = $rows->firstWhere('leave_type_id', $allocated->id);
        $this->assertSame(21.0, (float) $allocatedRow['available_days']);

        $placeholderRow = $rows->firstWhere('leave_type_id', $unallocated->id);
        $this->assertNull($placeholderRow['id']);
        $this->assertSame(0.0, (float) $placeholderRow['available_days']);
    }

    public function test_user_without_employee_record_gets_404_on_balances(): void
    {
        $accountant = $this->makeUser('accountant');

        $this->as($accountant)
            ->getJson('/api/v1/my-leave-balances')
            ->assertStatus(404)
            ->assertJsonPath('error.code', 'EMPLOYEE_NOT_PROVISIONED');
    }

    public function test_my_summary_returns_balances_upcoming_and_recent(): void
    {
        $type = $this->annualType();
        $this->allocate($this->engineer, $type, 21);

        $id = $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-requests', $this->submitPayload($type))
            ->json('data.id');
        $this->as($this->managerUser)->postJson("/api/v1/leave-requests/{$id}/approve")->assertStatus(200);

        $response = $this->as($this->engineerUser)
            ->getJson('/api/v1/my-leave-summary')
            ->assertStatus(200);

        $this->assertNotEmpty($response->json('data.balances'));
        $this->assertCount(1, $response->json('data.upcoming'));
        $this->assertCount(1, $response->json('data.recent'));
    }

    public function test_admin_adjusts_balance_with_audit_trail_and_notification(): void
    {
        Notification::fake();
        $type = $this->annualType();
        $balance = $this->allocate($this->engineer, $type, 21);

        // Reason is mandatory.
        $this->as($this->admin)
            ->putJson("/api/v1/admin/leave-balances/{$balance->id}", ['adjustment_days' => 3])
            ->assertStatus(422);

        $this->as($this->admin)
            ->putJson("/api/v1/admin/leave-balances/{$balance->id}", [
                'adjustment_days' => 3,
                'carried_forward_days' => 2,
                'reason' => 'Overtime compensation carry-over.',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.adjustment_days', 3)
            ->assertJsonPath('data.available_days', 26);

        $this->assertDatabaseHas('leave_balance_adjustments', [
            'balance_id' => $balance->id,
            'actor_id' => $this->admin->id,
        ]);

        // Audit stores old + new values of only the changed fields.
        $log = $balance->adjustments()->first();
        $this->assertSame(['adjustment_days' => 3.0, 'carried_forward_days' => 2.0], [
            'adjustment_days' => (float) $log->new_values['adjustment_days'],
            'carried_forward_days' => (float) $log->new_values['carried_forward_days'],
        ]);

        Notification::assertSentTo($this->engineerUser, LeaveBalanceAdjustedNotification::class);

        // Admin can read the audit list.
        $this->as($this->admin)
            ->getJson("/api/v1/admin/leave-balances/{$balance->id}/adjustments")
            ->assertStatus(200)
            ->assertJsonPath('meta.total', 1);
    }

    public function test_engineer_cannot_touch_admin_balance_endpoints(): void
    {
        $type = $this->annualType();
        $balance = $this->allocate($this->engineer, $type, 21);

        $this->as($this->engineerUser)
            ->getJson('/api/v1/admin/leave-balances')
            ->assertStatus(403);

        $this->as($this->engineerUser)
            ->putJson("/api/v1/admin/leave-balances/{$balance->id}", [
                'adjustment_days' => 30,
                'reason' => 'nope',
            ])
            ->assertStatus(403);
    }

    /**
     * Manager admin-equivalence is revoked: `EmployeeLeaveBalancePolicy`'s
     * viewAny()/manage() abilities have no manager branch — the
     * `admin/leave-balances` routes sit behind the literal `role:admin`
     * group (routes/api.php:362), not `role:admin,manager`, and the
     * controller's own docblock says so. Both the listing and the
     * adjustment now 403 for a manager, same as an engineer.
     */
    public function test_manager_cannot_touch_admin_balance_endpoints(): void
    {
        $type = $this->annualType();
        $balance = $this->allocate($this->engineer, $type, 21);

        $this->as($this->managerUser)
            ->getJson('/api/v1/admin/leave-balances')
            ->assertStatus(403);

        $this->as($this->managerUser)
            ->putJson("/api/v1/admin/leave-balances/{$balance->id}", [
                'adjustment_days' => 30,
                'reason' => 'manager adjustment',
            ])
            ->assertStatus(403);
    }

    public function test_admin_allocates_single_balance_and_duplicate_is_rejected(): void
    {
        $type = $this->annualType();

        $this->as($this->admin)
            ->postJson("/api/v1/admin/employees/{$this->engineer->id}/leave-balances", [
                'leave_type_id' => $type->id,
                'year' => now()->year,
                'allocated_days' => 15,
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.allocated_days', 15);

        $this->as($this->admin)
            ->postJson("/api/v1/admin/employees/{$this->engineer->id}/leave-balances", [
                'leave_type_id' => $type->id,
                'year' => now()->year,
                'allocated_days' => 10,
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'BALANCE_EXISTS');
    }

    public function test_bulk_allocate_creates_missing_rows_only_and_is_idempotent(): void
    {
        $type = $this->annualType(['default_days_per_year' => 21]);
        // Engineer already has a hand-tuned row — must not be overwritten.
        $existing = $this->allocate($this->engineer, $type, 10);
        // Inactive employees are skipped.
        Employee::factory()->inactive()->create();
        $freshEmployee = Employee::factory()->create();

        $first = $this->as($this->admin)
            ->postJson('/api/v1/admin/leave-balances/bulk-allocate', ['year' => now()->year])
            ->assertStatus(200)
            ->json('data.created');

        // manager + freshEmployee got rows; engineer kept theirs.
        $this->assertSame(2, $first);
        $this->assertSame(10.0, $existing->fresh()->allocated_days);
        $this->assertSame(
            21.0,
            EmployeeLeaveBalance::where('employee_id', $freshEmployee->id)->first()->allocated_days
        );

        // Second run: nothing new.
        $second = $this->as($this->admin)
            ->postJson('/api/v1/admin/leave-balances/bulk-allocate', ['year' => now()->year])
            ->json('data.created');
        $this->assertSame(0, $second);
    }

    public function test_bulk_allocate_roles_user_creates_engineer_rows_only(): void
    {
        $type = $this->annualType(['default_days_per_year' => 21]);

        $created = $this->as($this->admin)
            ->postJson('/api/v1/admin/leave-balances/bulk-allocate', [
                'year' => now()->year,
                'roles' => ['user'],
            ])
            ->assertStatus(200)
            ->json('data.created');

        $this->assertSame(1, $created);
        $this->assertTrue(
            EmployeeLeaveBalance::query()
                ->where('employee_id', $this->engineer->id)
                ->where('leave_type_id', $type->id)
                ->exists()
        );
        $this->assertFalse(
            EmployeeLeaveBalance::query()
                ->where('employee_id', $this->managerEmployee->id)
                ->where('leave_type_id', $type->id)
                ->exists()
        );
    }

    public function test_bulk_allocate_day_overrides_land_on_new_rows_only(): void
    {
        $type = $this->annualType(['default_days_per_year' => 21]);
        $existing = $this->allocate($this->engineer, $type, 10);

        $this->as($this->admin)
            ->postJson('/api/v1/admin/leave-balances/bulk-allocate', [
                'year' => now()->year,
                'leave_type_id' => $type->id,
                'allocated_days' => 18,
                'carried_forward_days' => 2,
                'adjustment_days' => -1,
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.created', 1);

        $this->assertSame(10.0, $existing->fresh()->allocated_days);
        $this->assertSame(0.0, (float) $existing->fresh()->carried_forward_days);

        $managerRow = EmployeeLeaveBalance::query()
            ->where('employee_id', $this->managerEmployee->id)
            ->where('leave_type_id', $type->id)
            ->first();
        $this->assertNotNull($managerRow);
        $this->assertSame(18.0, (float) $managerRow->allocated_days);
        $this->assertSame(2.0, (float) $managerRow->carried_forward_days);
        $this->assertSame(-1.0, (float) $managerRow->adjustment_days);

        $log = $managerRow->adjustments()->first();
        $this->assertSame(18.0, (float) $log->new_values['allocated_days']);
        $this->assertSame(2.0, (float) $log->new_values['carried_forward_days']);
        $this->assertSame(-1.0, (float) $log->new_values['adjustment_days']);
    }

    public function test_bulk_allocate_employee_ids_creates_only_those_rows(): void
    {
        $type = $this->annualType(['default_days_per_year' => 21]);

        $created = $this->as($this->admin)
            ->postJson('/api/v1/admin/leave-balances/bulk-allocate', [
                'year' => now()->year,
                'employee_ids' => [$this->engineer->id],
            ])
            ->assertStatus(200)
            ->json('data.created');

        $this->assertSame(1, $created);
        $this->assertTrue(
            EmployeeLeaveBalance::query()
                ->where('employee_id', $this->engineer->id)
                ->where('leave_type_id', $type->id)
                ->exists()
        );
        $this->assertFalse(
            EmployeeLeaveBalance::query()
                ->where('employee_id', $this->managerEmployee->id)
                ->where('leave_type_id', $type->id)
                ->exists()
        );
    }

    public function test_bulk_allocate_roles_accountant_creates_accountant_rows_only(): void
    {
        $type = $this->annualType(['default_days_per_year' => 21]);
        $accountantUser = $this->makeUser('accountant');
        $accountant = Employee::factory()->create(['user_id' => $accountantUser->id]);

        $created = $this->as($this->admin)
            ->postJson('/api/v1/admin/leave-balances/bulk-allocate', [
                'year' => now()->year,
                'roles' => ['accountant'],
            ])
            ->assertStatus(200)
            ->json('data.created');

        $this->assertSame(1, $created);
        $this->assertTrue(
            EmployeeLeaveBalance::query()
                ->where('employee_id', $accountant->id)
                ->where('leave_type_id', $type->id)
                ->exists()
        );
        $this->assertFalse(
            EmployeeLeaveBalance::query()
                ->where('employee_id', $this->engineer->id)
                ->where('leave_type_id', $type->id)
                ->exists()
        );
    }

    public function test_bulk_allocate_user_ids_creates_those_rows(): void
    {
        $type = $this->annualType(['default_days_per_year' => 21]);

        $created = $this->as($this->admin)
            ->postJson('/api/v1/admin/leave-balances/bulk-allocate', [
                'year' => now()->year,
                'user_ids' => [$this->engineerUser->id],
            ])
            ->assertStatus(200)
            ->json('data.created');

        $this->assertSame(1, $created);
        $this->assertTrue(
            EmployeeLeaveBalance::query()
                ->where('employee_id', $this->engineer->id)
                ->where('leave_type_id', $type->id)
                ->exists()
        );
        $this->assertFalse(
            EmployeeLeaveBalance::query()
                ->where('employee_id', $this->managerEmployee->id)
                ->where('leave_type_id', $type->id)
                ->exists()
        );
    }

    public function test_bulk_allocate_user_ids_provisions_accountant_without_employee(): void
    {
        $type = $this->annualType(['default_days_per_year' => 21]);
        $accountant = $this->makeUser('accountant');
        $this->assertNull($accountant->employee);

        $created = $this->as($this->admin)
            ->postJson('/api/v1/admin/leave-balances/bulk-allocate', [
                'year' => now()->year,
                'user_ids' => [$accountant->id],
            ])
            ->assertStatus(200)
            ->json('data.created');

        $this->assertSame(1, $created);
        $accountant->refresh();
        $this->assertNotNull($accountant->employee);
        $this->assertTrue(
            EmployeeLeaveBalance::query()
                ->where('employee_id', $accountant->employee->id)
                ->where('leave_type_id', $type->id)
                ->exists()
        );
    }

    public function test_allocate_for_user_creates_balance_for_accountant_login(): void
    {
        $type = $this->annualType();
        $accountant = $this->makeUser('accountant');

        $this->as($this->admin)
            ->postJson("/api/v1/admin/leave-balances/for-user/{$accountant->id}", [
                'leave_type_id' => $type->id,
                'year' => now()->year,
                'allocated_days' => 15,
            ])
            ->assertStatus(201);

        $accountant->refresh();
        $this->assertNotNull($accountant->employee);
        $this->assertTrue(
            EmployeeLeaveBalance::query()
                ->where('employee_id', $accountant->employee->id)
                ->where('leave_type_id', $type->id)
                ->where('year', now()->year)
                ->exists()
        );
    }

    public function test_bulk_allocate_rejects_invalid_role(): void
    {
        $this->as($this->admin)
            ->postJson('/api/v1/admin/leave-balances/bulk-allocate', [
                'year' => now()->year,
                'roles' => ['superuser'],
            ])
            ->assertStatus(422);
    }

    public function test_admin_balance_index_filters_by_year_and_search(): void
    {
        $type = $this->annualType();
        $this->allocate($this->engineer, $type, 21, now()->year);
        $this->allocate($this->engineer, $type, 18, now()->year - 1);

        $this->as($this->admin)
            ->getJson('/api/v1/admin/leave-balances?year='.now()->year)
            ->assertStatus(200)
            ->assertJsonPath('meta.total', 1);

        $this->as($this->admin)
            ->getJson('/api/v1/admin/leave-balances?year='.(now()->year - 1).'&search='.urlencode($this->engineer->employee_code))
            ->assertStatus(200)
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.allocated_days', 18);
    }
}
