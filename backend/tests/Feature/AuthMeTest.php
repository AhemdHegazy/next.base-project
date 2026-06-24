<?php

namespace Tests\Feature;

use App\Models\Employee;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * /auth/me must expose the linked employee so the frontend can answer
 * "is this task/timesheet mine?" — e.g. to flag RACI tasks a manager owns.
 */
class AuthMeTest extends TestCase
{
    use RefreshDatabase;

    private function makeUser(string $role): User
    {
        return User::create([
            'name'     => ucfirst($role).' User',
            'email'    => $role.'-'.uniqid().'@example.com',
            'password' => Hash::make('password'),
            'role'     => $role,
        ]);
    }

    private function meAs(User $user)
    {
        $token = JWTAuth::fromUser($user);

        return $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson('/api/v1/auth/me');
    }

    public function test_me_includes_employee_for_a_provisioned_manager(): void
    {
        $manager  = $this->makeUser('manager');
        $employee = Employee::factory()->create(['user_id' => $manager->id]);

        $response = $this->meAs($manager)->assertStatus(200);

        $response->assertJsonPath('data.user.role', 'manager');
        $response->assertJsonPath('data.user.employee_id', $employee->id);
        $response->assertJsonPath('data.user.employee.id', $employee->id);
        $response->assertJsonPath('data.user.employee.employee_code', $employee->employee_code);
        $response->assertJsonPath('data.user.employee.display_name', $employee->display_name);
    }

    public function test_me_returns_null_employee_when_user_has_none(): void
    {
        $user = $this->makeUser('admin');

        $this->meAs($user)
            ->assertStatus(200)
            ->assertJsonPath('data.user.employee', null)
            ->assertJsonPath('data.user.employee_id', null);
    }

    public function test_me_requires_authentication(): void
    {
        $this->getJson('/api/v1/auth/me')->assertStatus(401);
    }
}
