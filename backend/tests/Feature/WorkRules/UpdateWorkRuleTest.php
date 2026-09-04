<?php

namespace Tests\Feature\WorkRules;

use App\Models\User;
use App\Models\WorkRule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class UpdateWorkRuleTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $engineer;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::create([
            'name' => 'Admin', 'email' => 'admin@cyclecraft.test',
            'password' => Hash::make('password'), 'role' => 'admin',
        ]);

        $this->engineer = User::create([
            'name' => 'Engineer', 'email' => 'eng@cyclecraft.test',
            'password' => Hash::make('password'), 'role' => 'user',
        ]);
    }

    public function test_admin_can_update_weekend_days(): void
    {
        $response = $this->asAdmin()->putJson('/api/v1/admin/work-rules', [
            'weekend_days' => [0, 6],
        ]);

        $response->assertStatus(200);
        $response->assertJsonPath('data.weekend_days', [0, 6]);

        $this->assertSame([0, 6], WorkRule::query()->first()->weekend_days);
    }

    public function test_empty_weekend_days_is_allowed(): void
    {
        // A 7-day operation can declare no weekend.
        $response = $this->asAdmin()->putJson('/api/v1/admin/work-rules', [
            'weekend_days' => [],
        ]);

        $response->assertStatus(200);
        $response->assertJsonPath('data.weekend_days', []);
    }

    public function test_value_outside_zero_to_six_is_rejected(): void
    {
        $response = $this->asAdmin()->putJson('/api/v1/admin/work-rules', [
            'weekend_days' => [5, 7],
        ]);

        $response->assertStatus(422);
    }

    public function test_duplicate_values_are_rejected(): void
    {
        $response = $this->asAdmin()->putJson('/api/v1/admin/work-rules', [
            'weekend_days' => [5, 5],
        ]);

        $response->assertStatus(422);
    }

    public function test_engineer_cannot_update_work_rules(): void
    {
        $token = JWTAuth::fromUser($this->engineer);

        $response = $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->putJson('/api/v1/admin/work-rules', ['weekend_days' => [5, 6]]);

        $response->assertStatus(403);
    }

    public function test_engineer_can_read_work_rules(): void
    {
        // The timesheet grid reads work rules for weekend highlighting and
        // the per-cell OT preview, so reads are open to every authenticated
        // user (writes stay admin-only — see the test above).
        $token = JWTAuth::fromUser($this->engineer);

        $response = $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson('/api/v1/work-rules');

        $response->assertStatus(200);
        $response->assertJsonPath('data.weekend_days', WorkRule::DEFAULT_WEEKEND_DAYS);
    }

    public function test_reading_work_rules_requires_authentication(): void
    {
        $this->getJson('/api/v1/work-rules')->assertStatus(401);
    }

    public function test_resource_returns_default_when_column_is_null(): void
    {
        // Force a row with NULL weekend_days (simulates pre-migration backfill).
        WorkRule::query()->forceCreate([
            'id' => '00000000-0000-0000-0000-000000000001',
            'standard_hours_per_day' => 8,
            'standard_working_days_per_month' => 22,
            'overtime_multiplier' => 1.5,
            'weekend_days' => null,
        ]);

        $response = $this->asAdmin()->getJson('/api/v1/work-rules');

        $response->assertStatus(200);
        $response->assertJsonPath('data.weekend_days', WorkRule::DEFAULT_WEEKEND_DAYS);
    }

    private function asAdmin(): self
    {
        $token = JWTAuth::fromUser($this->admin);

        return $this->withHeaders(['Authorization' => "Bearer {$token}"]);
    }
}
