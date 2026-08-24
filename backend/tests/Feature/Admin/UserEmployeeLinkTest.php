<?php

namespace Tests\Feature\Admin;

use App\Models\Employee;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Admin user management — the user↔employee linkage:
 *  - creating a user can also create a linked employee in one step
 *  - deleting a user unlinks (but preserves) its employee so the record
 *    survives and can be re-provisioned (the `user_id` unique key is freed)
 */
class UserEmployeeLinkTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::create([
            'name' => 'Admin',
            'email' => 'admin@regd.test',
            'password' => Hash::make('password'),
            'role' => 'admin',
        ]);
    }

    private function asAdmin(): self
    {
        return $this->withHeaders(['Authorization' => 'Bearer '.JWTAuth::fromUser($this->admin)]);
    }

    private function employeeBlock(array $overrides = []): array
    {
        $this->seed(\Database\Seeders\EmployeeTypeSeeder::class);
        $fullTime = \App\Models\EmployeeType::where('code', 'full_time')->firstOrFail();

        return array_merge([
            'full_name_en' => 'Ahmed Rigid',
            'full_name_ar' => 'أحمد رجد',
            'department' => 'Engineering',
            'employee_type_id' => $fullTime->id,
            'hire_date' => '2022-03-15',
            'basic_salary' => 1_800_000, // piasters
        ], $overrides);
    }

    // ---------------------------------------------------------------
    // Create user (+ employee)
    // ---------------------------------------------------------------

    public function test_creates_user_with_a_linked_employee(): void
    {
        $this->asAdmin()
            ->postJson('/api/v1/admin/users', [
                'name' => 'Ahmed Rigid',
                'email' => 'ahmed@regd.test',
                'password' => 'secret123',
                'role' => 'user',
                'employee' => $this->employeeBlock(),
            ])
            ->assertStatus(201);

        $user = User::where('email', 'ahmed@regd.test')->firstOrFail();
        $employee = Employee::where('user_id', $user->id)->firstOrFail();

        $this->assertSame('Ahmed Rigid', $employee->full_name_en);
        $this->assertSame('Engineering', $employee->department);
        $this->assertSame(1_800_000, $employee->basic_salary);
        $this->assertSame('active', $employee->status->value);
        $this->assertNotNull($employee->employee_code); // auto-generated
    }

    public function test_creates_a_plain_user_when_no_employee_block(): void
    {
        $this->asAdmin()
            ->postJson('/api/v1/admin/users', [
                'name' => 'Solo User',
                'email' => 'solo@regd.test',
                'password' => 'secret123',
                'role' => 'manager',
            ])
            ->assertStatus(201);

        $user = User::where('email', 'solo@regd.test')->firstOrFail();
        $this->assertNull($user->employee);
    }

    public function test_accountant_never_gets_an_employee_record(): void
    {
        // Even if the client sends an employee block, accountants have no
        // employee record by design — it's ignored.
        $this->asAdmin()
            ->postJson('/api/v1/admin/users', [
                'name' => 'Nadia Accountant',
                'email' => 'nadia@regd.test',
                'password' => 'secret123',
                'role' => 'accountant',
                'employee' => $this->employeeBlock(),
            ])
            ->assertStatus(201);

        $user = User::where('email', 'nadia@regd.test')->firstOrFail();
        $this->assertNull($user->employee);
    }

    public function test_employee_block_requires_its_essential_fields(): void
    {
        $response = $this->asAdmin()
            ->postJson('/api/v1/admin/users', [
                'name' => 'Half User',
                'email' => 'half@regd.test',
                'password' => 'secret123',
                'role' => 'user',
                'employee' => ['full_name_en' => 'Half'], // missing the rest
            ])
            ->assertStatus(422);

        // Nested rules surface as flat dotted keys in the error bag.
        $details = $response->json('error.details');
        $this->assertArrayHasKey('employee.full_name_ar', $details);
        $this->assertArrayHasKey('employee.department', $details);
    }

    public function test_failed_employee_create_rolls_back_the_user(): void
    {
        // A bad position_id makes employee creation fail validation, so the
        // user must NOT be created either (single transaction).
        $this->asAdmin()
            ->postJson('/api/v1/admin/users', [
                'name' => 'Rollback User',
                'email' => 'rollback@regd.test',
                'password' => 'secret123',
                'role' => 'user',
                'employee' => $this->employeeBlock([
                    'position_id' => '00000000-0000-0000-0000-000000000000',
                ]),
            ])
            ->assertStatus(422);

        $this->assertNull(User::where('email', 'rollback@regd.test')->first());
    }

    // ---------------------------------------------------------------
    // Delete user
    // ---------------------------------------------------------------

    public function test_deleting_a_user_unlinks_but_keeps_the_employee(): void
    {
        $user = User::create([
            'name' => 'Doomed',
            'email' => 'doomed@regd.test',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);
        $employee = Employee::factory()->create(['user_id' => $user->id]);

        $this->asAdmin()
            ->deleteJson("/api/v1/admin/users/{$user->id}")
            ->assertStatus(200);

        // User soft-deleted…
        $this->assertSoftDeleted('users', ['id' => $user->id]);
        // …employee still present, but detached (login freed for re-provision).
        $employee->refresh();
        $this->assertNull($employee->user_id);
        $this->assertNull($employee->deleted_at);
    }

    public function test_admin_cannot_delete_self(): void
    {
        // Blocked by UserPolicy::delete (self-guard) with a 403 before the
        // controller's explicit CANNOT_DELETE_SELF check is even reached —
        // what matters is that self-deletion is refused.
        $this->asAdmin()
            ->deleteJson("/api/v1/admin/users/{$this->admin->id}")
            ->assertStatus(403);

        $this->assertNull($this->admin->fresh()->deleted_at);
    }
}
