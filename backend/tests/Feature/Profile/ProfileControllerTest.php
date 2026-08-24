<?php

namespace Tests\Feature\Profile;

use App\Models\Employee;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Self-service profile — every authenticated role edits their OWN account
 * via /auth/profile, /auth/profile/avatar and /auth/change-password.
 *
 * Covers: the two-table split (user-only vs employee-linked), the
 * personal-fields whitelist (role/salary must never be self-editable),
 * avatar replace/delete file lifecycle, and the current-password gate on
 * password changes — plus auth denial and validation failure per endpoint.
 */
class ProfileControllerTest extends TestCase
{
    use RefreshDatabase;

    private function makeUser(string $role = 'user', array $attributes = []): User
    {
        return User::create(array_merge([
            'name' => ucfirst($role).'-'.uniqid(),
            'email' => $role.'-'.uniqid().'@regd.test',
            'password' => Hash::make('password'),
            'role' => $role,
        ], $attributes));
    }

    private function as(User $user): self
    {
        return $this->withHeaders(['Authorization' => 'Bearer '.JWTAuth::fromUser($user)]);
    }

    // ---------------------------------------------------------------
    // Profile update
    // ---------------------------------------------------------------

    public function test_user_without_employee_updates_name_and_phone(): void
    {
        $user = $this->makeUser('accountant');

        $this->as($user)
            ->patchJson('/api/v1/auth/profile', [
                'name' => 'Nada Accountant',
                'phone' => '+201234567890',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.user.name', 'Nada Accountant')
            ->assertJsonPath('data.user.phone', '+201234567890');

        $this->assertSame('Nada Accountant', $user->fresh()->name);
    }

    public function test_employee_updates_names_and_address_and_syncs_user_name(): void
    {
        $user = $this->makeUser('user');
        $employee = Employee::factory()->create(['user_id' => $user->id]);

        $this->as($user)
            ->patchJson('/api/v1/auth/profile', [
                'full_name_en' => 'Ahmed Rigid',
                'full_name_ar' => 'أحمد رجد',
                'address' => '12 Nile St, Cairo',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.user.employee.display_name', fn ($v) => $v !== null);

        $employee->refresh();
        $this->assertSame('Ahmed Rigid', $employee->full_name_en);
        $this->assertSame('أحمد رجد', $employee->full_name_ar);
        $this->assertSame('12 Nile St, Cairo', $employee->address);
        // The login/display name follows the employee's English name.
        $this->assertSame('Ahmed Rigid', $user->fresh()->name);
    }

    public function test_role_and_salary_are_never_self_editable(): void
    {
        $user = $this->makeUser('user');
        $employee = Employee::factory()->create([
            'user_id' => $user->id,
            'basic_salary' => 1_800_000,
        ]);

        $this->as($user)
            ->patchJson('/api/v1/auth/profile', [
                'name' => 'Still Me',
                'role' => 'admin',            // must be ignored
                'basic_salary' => 9_900_000,  // must be ignored
                'status' => 'terminated',     // must be ignored
            ])
            ->assertStatus(200);

        $this->assertSame('user', $user->fresh()->role);
        $this->assertSame(1_800_000, $employee->fresh()->basic_salary);
        $this->assertSame('active', $employee->fresh()->status->value);
    }

    public function test_email_must_be_unique(): void
    {
        $taken = $this->makeUser('user', ['email' => 'taken@regd.test']);
        $user = $this->makeUser('user');

        // BaseFormRequest emits the project envelope: errors live under
        // `error.details.<field>`, not Laravel's default `errors` key.
        $this->as($user)
            ->patchJson('/api/v1/auth/profile', ['email' => 'taken@regd.test'])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'VALIDATION_ERROR')
            ->assertJsonPath('error.details.email', fn ($m) => is_array($m) && $m !== []);
    }

    public function test_user_can_keep_own_email(): void
    {
        $user = $this->makeUser('user', ['email' => 'mine@regd.test']);

        // Re-submitting your own email must not trip the unique rule.
        $this->as($user)
            ->patchJson('/api/v1/auth/profile', ['email' => 'mine@regd.test'])
            ->assertStatus(200)
            ->assertJsonPath('data.user.email', 'mine@regd.test');
    }

    public function test_phone_must_be_international_format(): void
    {
        $user = $this->makeUser('user');

        $this->as($user)
            ->patchJson('/api/v1/auth/profile', ['phone' => '01000000000'])
            ->assertStatus(422)
            ->assertJsonPath('error.details.phone', fn ($m) => is_array($m) && $m !== []);
    }

    public function test_profile_update_requires_authentication(): void
    {
        $this->patchJson('/api/v1/auth/profile', ['name' => 'x'])->assertStatus(401);
    }

    // ---------------------------------------------------------------
    // Avatar
    // ---------------------------------------------------------------

    public function test_avatar_upload_sets_user_url_and_employee_path(): void
    {
        Storage::fake('public');
        $user = $this->makeUser('user');
        $employee = Employee::factory()->create(['user_id' => $user->id]);

        $this->as($user)
            ->postJson('/api/v1/auth/profile/avatar', [
                'image' => UploadedFile::fake()->image('me.jpg'),
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.user.avatar_url', fn ($v) => is_string($v) && $v !== '');

        $path = $employee->fresh()->avatar_path;
        $this->assertNotNull($path);
        Storage::disk('public')->assertExists($path);
        $this->assertStringContainsString($path, $user->fresh()->avatar_url);
    }

    public function test_avatar_replace_deletes_the_old_file(): void
    {
        Storage::fake('public');
        $user = $this->makeUser('user');
        Employee::factory()->create(['user_id' => $user->id]);

        $this->as($user)->postJson('/api/v1/auth/profile/avatar', [
            'image' => UploadedFile::fake()->image('one.jpg'),
        ])->assertStatus(200);
        $first = $user->fresh()->employee->avatar_path;

        $this->as($user)->postJson('/api/v1/auth/profile/avatar', [
            'image' => UploadedFile::fake()->image('two.png'),
        ])->assertStatus(200);

        Storage::disk('public')->assertMissing($first);
        Storage::disk('public')->assertExists($user->fresh()->employee->avatar_path);
    }

    public function test_avatar_delete_clears_url_and_file(): void
    {
        Storage::fake('public');
        $user = $this->makeUser('user');
        Employee::factory()->create(['user_id' => $user->id]);

        $this->as($user)->postJson('/api/v1/auth/profile/avatar', [
            'image' => UploadedFile::fake()->image('me.jpg'),
        ])->assertStatus(200);
        $path = $user->fresh()->employee->avatar_path;

        $this->as($user)
            ->deleteJson('/api/v1/auth/profile/avatar')
            ->assertStatus(200)
            ->assertJsonPath('data.user.avatar_url', null);

        Storage::disk('public')->assertMissing($path);
        $this->assertNull($user->fresh()->employee->avatar_path);
    }

    public function test_avatar_rejects_non_image(): void
    {
        Storage::fake('public');
        $user = $this->makeUser('user');

        $this->as($user)
            ->postJson('/api/v1/auth/profile/avatar', [
                'image' => UploadedFile::fake()->create('doc.pdf', 100, 'application/pdf'),
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('image');
    }

    // ---------------------------------------------------------------
    // National-ID images (self-service)
    // ---------------------------------------------------------------

    public function test_employee_uploads_id_front_via_profile(): void
    {
        Storage::fake('public');
        $user = $this->makeUser('user');
        $employee = Employee::factory()->create(['user_id' => $user->id]);

        $this->as($user)
            ->postJson('/api/v1/auth/profile/id-image', [
                'side' => 'front',
                'image' => UploadedFile::fake()->image('front.jpg'),
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.employee.id_front_path', fn ($p) => $p !== null);

        Storage::disk('public')->assertExists($employee->fresh()->id_front_path);
    }

    public function test_id_back_is_independent_of_front_via_profile(): void
    {
        Storage::fake('public');
        $user = $this->makeUser('user');
        Employee::factory()->create(['user_id' => $user->id]);

        $this->as($user)
            ->postJson('/api/v1/auth/profile/id-image', [
                'side' => 'back',
                'image' => UploadedFile::fake()->image('back.jpg'),
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.employee.id_back_path', fn ($p) => $p !== null)
            ->assertJsonPath('data.employee.id_front_path', null);
    }

    public function test_id_image_delete_via_profile_clears_file(): void
    {
        Storage::fake('public');
        $user = $this->makeUser('user');
        Employee::factory()->create(['user_id' => $user->id]);

        $this->as($user)->postJson('/api/v1/auth/profile/id-image', [
            'side' => 'front',
            'image' => UploadedFile::fake()->image('front.jpg'),
        ])->assertStatus(200);

        $path = $user->fresh()->employee->id_front_path;

        $this->as($user)
            ->deleteJson('/api/v1/auth/profile/id-image?side=front')
            ->assertStatus(200)
            ->assertJsonPath('data.employee.id_front_path', null);

        Storage::disk('public')->assertMissing($path);
    }

    public function test_id_image_upload_requires_employee_record(): void
    {
        Storage::fake('public');
        $user = $this->makeUser('accountant');

        $this->as($user)
            ->postJson('/api/v1/auth/profile/id-image', [
                'side' => 'front',
                'image' => UploadedFile::fake()->image('front.jpg'),
            ])
            ->assertStatus(404)
            ->assertJsonPath('error.code', 'EMPLOYEE_NOT_PROVISIONED');
    }

    // ---------------------------------------------------------------
    // Change password
    // ---------------------------------------------------------------

    public function test_change_password_succeeds_with_correct_current(): void
    {
        $user = $this->makeUser('user');

        $this->as($user)
            ->postJson('/api/v1/auth/change-password', [
                'current_password' => 'password',
                'password' => 'new-secret-123',
                'password_confirmation' => 'new-secret-123',
            ])
            ->assertStatus(200);

        $this->assertTrue(Hash::check('new-secret-123', $user->fresh()->password));
    }

    public function test_change_password_rejects_wrong_current(): void
    {
        $user = $this->makeUser('user');

        $this->as($user)
            ->postJson('/api/v1/auth/change-password', [
                'current_password' => 'wrong-password',
                'password' => 'new-secret-123',
                'password_confirmation' => 'new-secret-123',
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'INVALID_CURRENT_PASSWORD');

        // Password unchanged.
        $this->assertTrue(Hash::check('password', $user->fresh()->password));
    }

    public function test_change_password_requires_matching_confirmation(): void
    {
        $user = $this->makeUser('user');

        $this->as($user)
            ->postJson('/api/v1/auth/change-password', [
                'current_password' => 'password',
                'password' => 'new-secret-123',
                'password_confirmation' => 'different-456',
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.details.password', fn ($m) => is_array($m) && $m !== []);
    }

    public function test_change_password_requires_authentication(): void
    {
        $this->postJson('/api/v1/auth/change-password', [
            'current_password' => 'password',
            'password' => 'new-secret-123',
            'password_confirmation' => 'new-secret-123',
        ])->assertStatus(401);
    }
}
