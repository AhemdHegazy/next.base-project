<?php

namespace Tests\Feature\EmployeeType;

use App\Models\EmployeeType;
use App\Models\User;
use Database\Seeders\EmployeeTypeSeeder;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class EmployeeTypeControllerTest extends TestCase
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

        $this->seed(FeatureFlagSeeder::class);
        $this->seed(EmployeeTypeSeeder::class);
    }

    private function asAdmin(): self
    {
        return $this->withHeaders(['Authorization' => 'Bearer '.JWTAuth::fromUser($this->admin)]);
    }

    public function test_admin_can_list_employee_types(): void
    {
        $this->asAdmin()
            ->getJson('/api/v1/employee-types')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonStructure([
                'data' => [['id', 'code', 'name', 'pay_scheme']],
                'meta' => ['page', 'per_page', 'total'],
            ]);
    }

    public function test_create_requires_pay_scheme(): void
    {
        $this->asAdmin()
            ->postJson('/api/v1/employee-types', [
                'code' => 'consultant',
                'name' => 'Consultant',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['pay_scheme']);
    }

    public function test_admin_can_create_employee_type_with_pay_scheme(): void
    {
        $this->asAdmin()
            ->postJson('/api/v1/employee-types', [
                'code' => 'consultant',
                'name' => 'Consultant',
                'pay_scheme' => 'freelance',
            ])
            ->assertCreated()
            ->assertJsonPath('data.pay_scheme', 'freelance');

        $this->assertDatabaseHas('employee_types', [
            'code' => 'consultant',
            'pay_scheme' => 'freelance',
        ]);
    }

    public function test_manager_cannot_create_employee_type(): void
    {
        $manager = User::create([
            'name' => 'Manager',
            'email' => 'mgr@regd.test',
            'password' => Hash::make('password'),
            'role' => 'manager',
        ]);

        $this->withHeaders(['Authorization' => 'Bearer '.JWTAuth::fromUser($manager)])
            ->postJson('/api/v1/employee-types', [
                'code' => 'consultant',
                'name' => 'Consultant',
                'pay_scheme' => 'freelance',
            ])
            ->assertForbidden();
    }

    public function test_seeded_contract_type_maps_to_freelance_scheme(): void
    {
        $contract = EmployeeType::where('code', 'contract')->firstOrFail();

        $this->assertSame('freelance', $contract->pay_scheme->value ?? $contract->pay_scheme);
    }
}
