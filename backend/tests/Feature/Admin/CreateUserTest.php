<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class CreateUserTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;
    protected User $regularUser;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::create([
            'name' => 'Admin',
            'email' => 'admin@cyclecraft.test',
            'password' => Hash::make('password'),
            'role' => 'admin',
        ]);

        $this->regularUser = User::create([
            'name' => 'Engineer',
            'email' => 'eng@cyclecraft.test',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);
    }

    private function asAdmin(): array
    {
        return ['Authorization' => 'Bearer '.JWTAuth::fromUser($this->admin)];
    }

    public function test_admin_can_create_a_manager(): void
    {
        $response = $this->withHeaders($this->asAdmin())->postJson('/api/v1/admin/users', [
            'name' => 'Project Manager',
            'email' => 'pm@cyclecraft.test',
            'password' => 'password',
            'role' => 'manager',
        ]);

        $response->assertStatus(201);
        $this->assertDatabaseHas('users', [
            'email' => 'pm@cyclecraft.test',
            'role' => 'manager',
        ]);
    }

    public function test_admin_can_create_an_admin(): void
    {
        $response = $this->withHeaders($this->asAdmin())->postJson('/api/v1/admin/users', [
            'name' => 'Another Admin',
            'email' => 'admin2@cyclecraft.test',
            'password' => 'password',
            'role' => 'admin',
        ]);

        $response->assertStatus(201);
        $this->assertDatabaseHas('users', [
            'email' => 'admin2@cyclecraft.test',
            'role' => 'admin',
        ]);
    }

    public function test_admin_can_create_a_regular_user(): void
    {
        $response = $this->withHeaders($this->asAdmin())->postJson('/api/v1/admin/users', [
            'name' => 'New Engineer',
            'email' => 'eng2@cyclecraft.test',
            'password' => 'password',
            'role' => 'user',
        ]);

        $response->assertStatus(201);
        $this->assertDatabaseHas('users', [
            'email' => 'eng2@cyclecraft.test',
            'role' => 'user',
        ]);
    }

    public function test_assistant_role_is_rejected(): void
    {
        $response = $this->withHeaders($this->asAdmin())->postJson('/api/v1/admin/users', [
            'name' => 'Bad Role',
            'email' => 'bad@cyclecraft.test',
            'password' => 'password',
            'role' => 'assistant',
        ]);

        $response->assertStatus(422);
        $this->assertDatabaseMissing('users', ['email' => 'bad@cyclecraft.test']);
    }

    public function test_duplicate_email_is_rejected(): void
    {
        $response = $this->withHeaders($this->asAdmin())->postJson('/api/v1/admin/users', [
            'name' => 'Duplicate',
            'email' => $this->regularUser->email,
            'password' => 'password',
            'role' => 'user',
        ]);

        $response->assertStatus(422);
    }

    public function test_email_of_soft_deleted_user_can_be_reused(): void
    {
        $this->regularUser->delete();

        $response = $this->withHeaders($this->asAdmin())->postJson('/api/v1/admin/users', [
            'name' => 'Reborn Engineer',
            'email' => 'eng@cyclecraft.test',
            'password' => 'password',
            'role' => 'user',
        ]);

        $response->assertStatus(201);
        $this->assertDatabaseHas('users', [
            'email' => 'eng@cyclecraft.test',
            'name' => 'Reborn Engineer',
            'deleted_at' => null,
        ]);
    }

    public function test_non_admin_cannot_create_users(): void
    {
        $token = JWTAuth::fromUser($this->regularUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/v1/admin/users', [
            'name' => 'Should Fail',
            'email' => 'nope@cyclecraft.test',
            'password' => 'password',
            'role' => 'manager',
        ]);

        $response->assertStatus(403);
        $this->assertDatabaseMissing('users', ['email' => 'nope@cyclecraft.test']);
    }

    public function test_unauthenticated_request_is_rejected(): void
    {
        $response = $this->postJson('/api/v1/admin/users', [
            'name' => 'Anon',
            'email' => 'anon@cyclecraft.test',
            'password' => 'password',
            'role' => 'user',
        ]);

        $response->assertStatus(401);
    }
}
