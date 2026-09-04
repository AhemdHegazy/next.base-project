<?php

namespace Tests\Feature\ManagerScope;

use App\Models\Employee;
use App\Models\User;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Managers are no longer admin-equivalent. `hasRole('admin')` is literal,
 * so `role:admin` route groups exclude them.
 */
class AdminEquivalenceRevokedTest extends TestCase
{
    use RefreshDatabase;

    public function test_manager_does_not_satisfy_the_admin_role_check(): void
    {
        $manager = User::create([
            'name' => 'PM', 'email' => 'pm@cyclecraft.test',
            'password' => Hash::make('password'), 'role' => 'manager',
        ]);

        $this->assertFalse($manager->hasRole('admin'));
        $this->assertFalse($manager->isAdmin());
        $this->assertTrue($manager->isManager());
    }

    public function test_manager_is_blocked_from_an_admin_only_route_group(): void
    {
        $managerUser = User::create([
            'name' => 'PM', 'email' => 'pm2@cyclecraft.test',
            'password' => Hash::make('password'), 'role' => 'manager',
        ]);
        Employee::factory()->create(['user_id' => $managerUser->id]);
        $this->seed(FeatureFlagSeeder::class);

        $token = JWTAuth::fromUser($managerUser);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson('/api/v1/admin/payroll/preview?month=2026-04')
            ->assertStatus(403);
    }
}
