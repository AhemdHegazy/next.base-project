<?php

namespace Tests\Feature\Leave;

use App\Models\LeaveType;
use Database\Seeders\LeaveTypeSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;

class LeaveTypeTest extends LeaveTestCase
{
    use RefreshDatabase;

    public function test_seeder_is_idempotent_and_ships_four_default_types(): void
    {
        $this->seed(LeaveTypeSeeder::class);
        $this->seed(LeaveTypeSeeder::class);

        $this->assertSame(4, LeaveType::count());
        $this->assertDatabaseHas('leave_types', ['code' => 'annual', 'is_paid' => true]);
        $this->assertDatabaseHas('leave_types', ['code' => 'sick', 'requires_attachment' => true]);
        $this->assertDatabaseHas('leave_types', ['code' => 'emergency', 'allow_negative_balance' => true]);
        $this->assertDatabaseHas('leave_types', ['code' => 'unpaid', 'deduct_from_balance' => false]);
    }

    public function test_admin_creates_and_updates_a_leave_type(): void
    {
        $created = $this->as($this->admin)
            ->postJson('/api/v1/leave-types', [
                'code' => 'study',
                'name_en' => 'Study Leave',
                'is_paid' => false,
                'default_days_per_year' => 10,
                'color' => '#16a34a',
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.code', 'study')
            ->json('data.id');

        $this->as($this->admin)
            ->putJson("/api/v1/leave-types/{$created}", ['is_active' => false, 'name_en' => 'Education Leave'])
            ->assertStatus(200)
            ->assertJsonPath('data.is_active', false)
            ->assertJsonPath('data.name_en', 'Education Leave');
    }

    public function test_duplicate_code_fails_validation(): void
    {
        LeaveType::factory()->create(['code' => 'annual']);

        $this->as($this->admin)
            ->postJson('/api/v1/leave-types', ['code' => 'annual', 'name_en' => 'Dup'])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'VALIDATION_ERROR');
    }

    public function test_engineer_cannot_mutate_leave_types(): void
    {
        $type = LeaveType::factory()->create();

        $this->as($this->engineerUser)
            ->postJson('/api/v1/leave-types', ['code' => 'x', 'name_en' => 'X'])
            ->assertStatus(403);

        $this->as($this->engineerUser)
            ->putJson("/api/v1/leave-types/{$type->id}", ['name_en' => 'Y'])
            ->assertStatus(403);

        $this->as($this->engineerUser)
            ->deleteJson("/api/v1/leave-types/{$type->id}")
            ->assertStatus(403);
    }

    /**
     * Leave types are a reference-data catalog — mutation is literal-admin
     * only, same as departments/positions/currencies. Managers read the
     * active catalog like every other role but cannot mutate it.
     */
    public function test_manager_cannot_mutate_leave_types(): void
    {
        $type = LeaveType::factory()->create();

        $this->as($this->managerUser)
            ->putJson("/api/v1/leave-types/{$type->id}", ['name_en' => 'Y'])
            ->assertStatus(403);

        $this->as($this->managerUser)
            ->deleteJson("/api/v1/leave-types/{$type->id}")
            ->assertStatus(403);
    }

    public function test_non_admins_only_see_active_types(): void
    {
        LeaveType::factory()->create(['name_en' => 'Visible']);
        LeaveType::factory()->inactive()->create(['name_en' => 'Hidden']);

        $names = collect($this->as($this->engineerUser)->getJson('/api/v1/leave-types')->json('data'))
            ->pluck('name_en');
        $this->assertContains('Visible', $names);
        $this->assertNotContains('Hidden', $names);

        $adminNames = collect($this->as($this->admin)->getJson('/api/v1/leave-types')->json('data'))
            ->pluck('name_en');
        $this->assertContains('Hidden', $adminNames);
    }

    public function test_referenced_type_cannot_be_deleted_but_unused_can(): void
    {
        $used = $this->annualType();
        $this->allocate($this->engineer, $used, 21);

        $this->as($this->admin)
            ->deleteJson("/api/v1/leave-types/{$used->id}")
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'LEAVE_TYPE_IN_USE');

        $unused = LeaveType::factory()->create();
        $this->as($this->admin)
            ->deleteJson("/api/v1/leave-types/{$unused->id}")
            ->assertStatus(200);
        $this->assertSoftDeleted('leave_types', ['id' => $unused->id]);
    }

    public function test_admin_manages_public_holidays_and_duplicates_are_rejected(): void
    {
        $date = $this->nextSunday()->toDateString();

        $created = $this->as($this->admin)
            ->postJson('/api/v1/public-holidays', ['name' => 'Revolution Day', 'date' => $date])
            ->assertStatus(201)
            ->json('data.id');

        // Duplicate date → validation error.
        $this->as($this->admin)
            ->postJson('/api/v1/public-holidays', ['name' => 'Clone Day', 'date' => $date])
            ->assertStatus(422);

        // Everyone can read the calendar…
        $this->as($this->engineerUser)
            ->getJson('/api/v1/public-holidays?year='.$this->nextSunday()->year)
            ->assertStatus(200)
            ->assertJsonPath('meta.total', 1);

        // …but only admins mutate.
        $this->as($this->engineerUser)
            ->postJson('/api/v1/public-holidays', ['name' => 'Nope', 'date' => '2030-01-01'])
            ->assertStatus(403);

        $this->as($this->admin)
            ->deleteJson("/api/v1/public-holidays/{$created}")
            ->assertStatus(200);
        $this->assertDatabaseCount('public_holidays', 0);
    }

    public function test_duration_preview_matches_persisted_computation(): void
    {
        $this->annualType();
        $week = $this->workingWeek();

        $this->as($this->engineerUser)
            ->getJson('/api/v1/leave-requests/preview-duration?start_date='.$week['start_date'].'&end_date='.$week['end_date'].'&start_half_day=1')
            ->assertStatus(200)
            ->assertJsonPath('data.total', 4.5);
    }
}
