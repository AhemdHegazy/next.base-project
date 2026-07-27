<?php

namespace Tests\Feature;

use App\Models\AdminAuditLog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class AdminUserTest extends TestCase
{
    use RefreshDatabase;

    protected User $adminUser;
    protected User $regularUser;
    protected User $providerUser;
    protected User $suspendedUser;

    protected function setUp(): void
    {
        parent::setUp();

        // Create admin user
        $this->adminUser = User::create([
            'name' => 'Admin User',
            'email' => 'admin@example.com',
            'password' => Hash::make('password'),
            'role' => 'admin',
        ]);

        // Create regular user
        $this->regularUser = User::create([
            'name' => 'Regular User',
            'email' => 'user@example.com',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);

        // Create provider user
        $this->providerUser = User::create([
            'name' => 'Provider User',
            'email' => 'provider@example.com',
            'password' => Hash::make('password'),
            'role' => 'provider',
        ]);

        // Create suspended user
        $this->suspendedUser = User::create([
            'name' => 'Suspended User',
            'email' => 'suspended@example.com',
            'password' => Hash::make('password'),
            'role' => 'user',
            'suspended_at' => now(),
        ]);
    }

    /**
     * Test: Admin can list users with pagination.
     */
    public function test_admin_can_list_users(): void
    {
        $token = JWTAuth::fromUser($this->adminUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/v1/admin/users');

        $response->assertStatus(200);
        $response->assertJson([
            'success' => true,
            'message' => 'Users retrieved successfully',
        ]);
        $response->assertJsonStructure([
            'data' => [
                '*' => ['id', 'name', 'email', 'role', 'suspended_at', 'created_at'],
            ],
            'meta' => [
                'current_page',
                'per_page',
                'total',
                'last_page',
            ],
        ]);
    }

    /**
     * Test: Admin can filter users by role.
     */
    public function test_admin_can_filter_users_by_role(): void
    {
        $token = JWTAuth::fromUser($this->adminUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/v1/admin/users?role=user');

        $response->assertStatus(200);
        $data = $response->json('data');
        
        foreach ($data as $user) {
            $this->assertEquals('user', $user['role']);
        }
    }

    /**
     * Test: Admin can filter users by status (active/suspended).
     */
    public function test_admin_can_filter_users_by_status(): void
    {
        $token = JWTAuth::fromUser($this->adminUser);

        // Filter suspended users
        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/v1/admin/users?status=suspended');

        $response->assertStatus(200);
        $data = $response->json('data');
        
        foreach ($data as $user) {
            $this->assertNotNull($user['suspended_at']);
        }

        // Filter active users
        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/v1/admin/users?status=active');

        $response->assertStatus(200);
        $data = $response->json('data');
        
        foreach ($data as $user) {
            $this->assertNull($user['suspended_at']);
        }
    }

    /**
     * Test: Admin can filter users by created_at range.
     */
    public function test_admin_can_filter_users_by_created_at_range(): void
    {
        $token = JWTAuth::fromUser($this->adminUser);
        $fromDate = now()->subDays(1)->toDateString();
        $toDate = now()->addDays(1)->toDateString();

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson("/api/v1/admin/users?created_at_from={$fromDate}&created_at_to={$toDate}");

        $response->assertStatus(200);
        $data = $response->json('data');
        
        foreach ($data as $user) {
            $createdAt = \Carbon\Carbon::parse($user['created_at']);
            $this->assertTrue($createdAt->gte($fromDate));
            $this->assertTrue($createdAt->lte($toDate));
        }
    }

    /**
     * Test: Admin can search users by name or email.
     */
    public function test_admin_can_search_users(): void
    {
        $token = JWTAuth::fromUser($this->adminUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/v1/admin/users?search=Regular');

        $response->assertStatus(200);
        $data = $response->json('data');
        
        $this->assertGreaterThan(0, count($data));
        $found = false;
        foreach ($data as $user) {
            if (stripos($user['name'], 'Regular') !== false || stripos($user['email'], 'Regular') !== false) {
                $found = true;
                break;
            }
        }
        $this->assertTrue($found);
    }

    /**
     * Test: Admin can view a specific user.
     */
    public function test_admin_can_view_user(): void
    {
        $token = JWTAuth::fromUser($this->adminUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson("/api/v1/admin/users/{$this->regularUser->id}");

        $response->assertStatus(200);
        $response->assertJson([
            'success' => true,
            'message' => 'User retrieved successfully',
        ]);
        $response->assertJsonPath('data.user.id', $this->regularUser->id);
        $response->assertJsonPath('data.user.name', $this->regularUser->name);
        $response->assertJsonPath('data.user.email', $this->regularUser->email);
    }

    /**
     * Test: Admin can suspend a user.
     */
    public function test_admin_can_suspend_user(): void
    {
        $token = JWTAuth::fromUser($this->adminUser);
        $reason = 'Violation of terms of service';

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/users/{$this->regularUser->id}/suspend", [
            'reason' => $reason,
        ]);

        $response->assertStatus(200);
        $response->assertJson([
            'success' => true,
            'message' => 'User suspended successfully',
        ]);

        // Assert database state
        $this->regularUser->refresh();
        $this->assertNotNull($this->regularUser->suspended_at);
        $this->assertTrue($this->regularUser->isSuspended());

        // Assert audit log was created
        $this->assertDatabaseHas('admin_audit_logs', [
            'admin_id' => $this->adminUser->id,
            'action' => 'user.suspend',
            'resource_type' => 'User',
            'resource_id' => $this->regularUser->id,
        ]);

        $auditLog = AdminAuditLog::where('action', 'user.suspend')
            ->where('resource_id', $this->regularUser->id)
            ->first();

        $this->assertNotNull($auditLog);
        $this->assertNull($auditLog->old_values['suspended_at']);
        $this->assertNotNull($auditLog->new_values['suspended_at']);
        $this->assertEquals($reason, $auditLog->new_values['reason']);
        $this->assertStringContainsString($reason, $auditLog->description);
    }

    /**
     * Test: Admin cannot suspend themselves.
     */
    public function test_admin_cannot_suspend_self(): void
    {
        $token = JWTAuth::fromUser($this->adminUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/users/{$this->adminUser->id}/suspend", [
            'reason' => 'Test',
        ]);

        $response->assertStatus(403);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'CANNOT_SUSPEND_SELF',
            ],
        ]);
    }

    /**
     * Test: Admin cannot suspend already suspended user.
     */
    public function test_admin_cannot_suspend_already_suspended_user(): void
    {
        $token = JWTAuth::fromUser($this->adminUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/users/{$this->suspendedUser->id}/suspend", [
            'reason' => 'Test',
        ]);

        $response->assertStatus(400);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'ALREADY_SUSPENDED',
            ],
        ]);
    }

    /**
     * Test: Admin can unsuspend a user.
     */
    public function test_admin_can_unsuspend_user(): void
    {
        $token = JWTAuth::fromUser($this->adminUser);
        $oldSuspendedAt = $this->suspendedUser->suspended_at;

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/users/{$this->suspendedUser->id}/unsuspend");

        $response->assertStatus(200);
        $response->assertJson([
            'success' => true,
            'message' => 'User reactivated successfully',
        ]);

        // Assert database state
        $this->suspendedUser->refresh();
        $this->assertNull($this->suspendedUser->suspended_at);
        $this->assertFalse($this->suspendedUser->isSuspended());

        // Assert audit log was created
        $this->assertDatabaseHas('admin_audit_logs', [
            'admin_id' => $this->adminUser->id,
            'action' => 'user.unsuspend',
            'resource_type' => 'User',
            'resource_id' => $this->suspendedUser->id,
        ]);

        $auditLog = AdminAuditLog::where('action', 'user.unsuspend')
            ->where('resource_id', $this->suspendedUser->id)
            ->first();

        $this->assertNotNull($auditLog);
        $this->assertNotNull($auditLog->old_values['suspended_at']);
        $this->assertNull($auditLog->new_values['suspended_at']);
    }

    /**
     * Test: Admin cannot unsuspend themselves.
     */
    public function test_admin_cannot_unsuspend_self(): void
    {
        // Suspend admin first (manually)
        $this->adminUser->update(['suspended_at' => now()]);

        $token = JWTAuth::fromUser($this->adminUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/users/{$this->adminUser->id}/unsuspend");

        $response->assertStatus(403);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'CANNOT_UNSUSPEND_SELF',
            ],
        ]);
    }

    /**
     * Test: Admin cannot unsuspend non-suspended user.
     */
    public function test_admin_cannot_unsuspend_non_suspended_user(): void
    {
        $token = JWTAuth::fromUser($this->adminUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/users/{$this->regularUser->id}/unsuspend");

        $response->assertStatus(400);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'NOT_SUSPENDED',
            ],
        ]);
    }

    /**
     * Test: Admin can reset user password.
     */
    public function test_admin_can_reset_user_password(): void
    {
        Mail::fake();

        $token = JWTAuth::fromUser($this->adminUser);
        $oldPassword = $this->regularUser->password;

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/users/{$this->regularUser->id}/reset-password");

        $response->assertStatus(200);
        $response->assertJson([
            'success' => true,
            'message' => 'Password reset successfully. Share the temporary password with the user via a secure channel.',
        ]);
        $response->assertJsonStructure([
            'data' => [
                'user' => ['id', 'name', 'email'],
                'temporary_password',
            ],
        ]);

        // Assert password was changed
        $this->regularUser->refresh();
        $this->assertNotEquals($oldPassword, $this->regularUser->password);

        // Assert temporary password is returned
        $temporaryPassword = $response->json('data.temporary_password');
        $this->assertNotNull($temporaryPassword);
        $this->assertEquals(14, strlen($temporaryPassword));
        $this->assertMatchesRegularExpression('/[A-Z]/', $temporaryPassword);
        $this->assertMatchesRegularExpression('/[a-z]/', $temporaryPassword);
        $this->assertMatchesRegularExpression('/[0-9]/', $temporaryPassword);
        $this->assertMatchesRegularExpression('/[!@#$%^&*]/', $temporaryPassword);
        $this->assertTrue(Hash::check($temporaryPassword, $this->regularUser->password));
        $this->assertFalse(Hash::check('password', $this->regularUser->password));
        $this->assertArrayNotHasKey('password', $response->json('data.user'));

        // Assert audit log was created
        $this->assertDatabaseHas('admin_audit_logs', [
            'admin_id' => $this->adminUser->id,
            'action' => 'user.reset_password',
            'resource_type' => 'User',
            'resource_id' => $this->regularUser->id,
        ]);

        $auditLog = AdminAuditLog::where('action', 'user.reset_password')
            ->where('resource_id', $this->regularUser->id)
            ->first();

        $this->assertNotNull($auditLog);
        $this->assertTrue($auditLog->new_values['password_reset']);
        $this->assertNotNull($auditLog->new_values['reset_at']);
        $this->assertStringNotContainsString($temporaryPassword, json_encode($auditLog->old_values));
        $this->assertStringNotContainsString($temporaryPassword, json_encode($auditLog->new_values));
    }

    /**
     * Test: Admin reset password endpoint does not use public OTP reset validation.
     */
    public function test_admin_reset_password_accepts_empty_body_without_public_reset_fields(): void
    {
        Mail::fake();

        $token = JWTAuth::fromUser($this->adminUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/users/{$this->regularUser->id}/reset-password", []);

        $response->assertStatus(200);
        $response->assertJsonMissingValidationErrors([
            'email',
            'otp',
            'password',
            'password_confirmation',
        ]);
        $response->assertJsonPath('data.user.id', $this->regularUser->id);
        $response->assertJsonStructure([
            'data' => [
                'temporary_password',
            ],
        ]);
    }

    /**
     * Test: Public OTP password reset validation remains unchanged.
     */
    public function test_public_password_reset_still_requires_otp_payload(): void
    {
        $response = $this->postJson('/api/v1/auth/reset-password', []);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors([
            'email',
            'otp',
            'password',
            'password_confirmation',
        ], 'error.details');
    }

    /**
     * Test: Admin cannot reset their own password.
     */
    public function test_admin_cannot_reset_own_password(): void
    {
        $token = JWTAuth::fromUser($this->adminUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/users/{$this->adminUser->id}/reset-password");

        $response->assertStatus(403);
    }

    /**
     * Test: Suspended users cannot login.
     */
    public function test_suspended_users_cannot_login(): void
    {
        $response = $this->postJson('/api/v1/auth/login', [
            'email' => $this->suspendedUser->email,
            'password' => 'password',
        ]);

        $response->assertStatus(403);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'ACCOUNT_SUSPENDED',
            ],
        ]);
    }

    /**
     * Test: Non-admin cannot access admin user routes.
     */
    public function test_non_admin_cannot_access_admin_user_routes(): void
    {
        $token = JWTAuth::fromUser($this->regularUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/v1/admin/users');

        $response->assertStatus(403);
        $response->assertJson([
            'success' => false,
            'error' => [
                'code' => 'UNAUTHORIZED',
            ],
        ]);
    }

    /**
     * Test: Unauthenticated user cannot access admin user routes.
     */
    public function test_unauthenticated_user_cannot_access_admin_user_routes(): void
    {
        $response = $this->getJson('/api/v1/admin/users');

        $response->assertStatus(401);
    }

    /**
     * Test: Audit logs created for all user management actions.
     */
    public function test_audit_logs_created_for_all_actions(): void
    {
        $token = JWTAuth::fromUser($this->adminUser);
        $initialAuditLogCount = AdminAuditLog::count();

        // Suspend user
        $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/users/{$this->regularUser->id}/suspend", [
            'reason' => 'Test suspension',
        ]);

        $this->assertEquals($initialAuditLogCount + 1, AdminAuditLog::count());
        $this->assertDatabaseHas('admin_audit_logs', [
            'admin_id' => $this->adminUser->id,
            'action' => 'user.suspend',
            'resource_type' => 'User',
            'resource_id' => $this->regularUser->id,
        ]);

        // Unsuspend user
        $this->regularUser->update(['suspended_at' => now()]);
        $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/users/{$this->regularUser->id}/unsuspend");

        $this->assertEquals($initialAuditLogCount + 2, AdminAuditLog::count());
        $this->assertDatabaseHas('admin_audit_logs', [
            'admin_id' => $this->adminUser->id,
            'action' => 'user.unsuspend',
            'resource_type' => 'User',
            'resource_id' => $this->regularUser->id,
        ]);

        // Reset password
        $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson("/api/v1/admin/users/{$this->providerUser->id}/reset-password");

        $this->assertEquals($initialAuditLogCount + 3, AdminAuditLog::count());
        $this->assertDatabaseHas('admin_audit_logs', [
            'admin_id' => $this->adminUser->id,
            'action' => 'user.reset_password',
            'resource_type' => 'User',
            'resource_id' => $this->providerUser->id,
        ]);
    }

    /**
     * Test: Pagination works correctly.
     */
    public function test_pagination_works_correctly(): void
    {
        // Create more users for pagination test
        for ($i = 0; $i < 25; $i++) {
            User::create([
                'name' => "User {$i}",
                'email' => "user{$i}@example.com",
                'password' => Hash::make('password'),
                'role' => 'user',
            ]);
        }

        $token = JWTAuth::fromUser($this->adminUser);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/v1/admin/users?per_page=10');

        $response->assertStatus(200);
        $meta = $response->json('meta');
        
        $this->assertEquals(10, $meta['per_page']);
        $this->assertGreaterThan(1, $meta['last_page']);
        $this->assertGreaterThan(25, $meta['total']);
    }
}
