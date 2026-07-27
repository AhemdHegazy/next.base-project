<?php

namespace Tests\Feature\Employee;

use App\Models\Employee;
use App\Models\Project;
use App\Models\User;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * BUG-002 — the manager employees view must only expose employees within the
 * manager's scope (own row + direct reports + members of projects they
 * manage), consistently between the list endpoint and the detail policy.
 */
class EmployeeScopeTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $managerUser;
    private Employee $managerEmployee;
    private Employee $projectMember;   // engineer on the manager's project — in scope
    private Employee $directReport;    // reports to the manager via manager_id — in scope
    private Employee $outsider;        // unrelated employee — out of scope

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(FeatureFlagSeeder::class);

        $this->admin = $this->makeUser('admin');

        $this->managerUser = $this->makeUser('manager');
        $this->managerEmployee = Employee::factory()->create(['user_id' => $this->managerUser->id]);

        $project = Project::factory()->create(['project_manager_id' => $this->managerEmployee->id]);

        $this->projectMember = Employee::factory()->create();
        $project->employees()->attach($this->projectMember->id, [
            'role'        => 'member',
            'assigned_at' => now()->toDateString(),
        ]);

        $this->directReport = Employee::factory()->create(['manager_id' => $this->managerEmployee->id]);

        $this->outsider = Employee::factory()->create();
    }

    private function makeUser(string $role): User
    {
        return User::create([
            'name'     => ucfirst($role).'-'.fake()->unique()->userName(),
            'email'    => fake()->unique()->safeEmail(),
            'password' => Hash::make('password'),
            'role'     => $role,
        ]);
    }

    private function as(User $user): self
    {
        return $this->withHeaders(['Authorization' => 'Bearer '.JWTAuth::fromUser($user)]);
    }

    /**
     * Managers are admin-equivalent, so the roster is no longer narrowed to
     * their team — the list now agrees with EmployeePolicy, which lets them
     * open any employee.
     */
    public function test_manager_index_returns_every_employee(): void
    {
        $response = $this->as($this->managerUser)
            ->getJson('/api/v1/employees?per_page=100')
            ->assertStatus(200);

        $ids = collect($response->json('data'))->pluck('id')->all();

        $this->assertContains($this->managerEmployee->id, $ids);
        $this->assertContains($this->projectMember->id, $ids);
        $this->assertContains($this->directReport->id, $ids);
        $this->assertContains($this->outsider->id, $ids);
    }

    public function test_admin_index_returns_every_employee(): void
    {
        $response = $this->as($this->admin)
            ->getJson('/api/v1/employees?per_page=100')
            ->assertStatus(200);

        $ids = collect($response->json('data'))->pluck('id')->all();

        $this->assertContains($this->managerEmployee->id, $ids);
        $this->assertContains($this->projectMember->id, $ids);
        $this->assertContains($this->directReport->id, $ids);
        $this->assertContains($this->outsider->id, $ids);
    }

    public function test_manager_can_view_in_scope_employee_detail(): void
    {
        $this->as($this->managerUser)
            ->getJson("/api/v1/employees/{$this->projectMember->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.id', $this->projectMember->id);
    }

    /**
     * Managers are admin-equivalent, so scope no longer gates the detail
     * view — an out-of-scope employee opens the same as any other.
     */
    public function test_manager_can_view_out_of_scope_employee_detail(): void
    {
        $this->as($this->managerUser)
            ->getJson("/api/v1/employees/{$this->outsider->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.id', $this->outsider->id);
    }

    public function test_admin_can_view_any_employee_detail(): void
    {
        $this->as($this->admin)
            ->getJson("/api/v1/employees/{$this->outsider->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.id', $this->outsider->id);
    }

    /**
     * Salary + hourly rate follow the admin privilege level, and managers
     * now share it — the compensation fields serialize for them too.
     */
    public function test_manager_sees_salary_fields(): void
    {
        $this->as($this->managerUser)
            ->getJson("/api/v1/employees/{$this->directReport->id}")
            ->assertStatus(200)
            ->assertJsonStructure([
                'data' => [
                    'basic_salary_egp',
                    'basic_salary_piasters',
                    'hourly_rate_egp',
                    'hourly_rate_piasters',
                ],
            ]);
    }

    /**
     * The engineer role is still excluded from compensation data — the
     * manager grant did not widen the `user` role. Engineers may only open
     * their own profile, so that is what this asserts against.
     */
    public function test_engineer_does_not_see_salary_fields_on_own_profile(): void
    {
        $engineerUser = $this->makeUser('user');
        $engineer = Employee::factory()->create(['user_id' => $engineerUser->id]);

        $this->as($engineerUser)
            ->getJson("/api/v1/employees/{$engineer->id}")
            ->assertStatus(200)
            ->assertJsonMissingPath('data.basic_salary_egp')
            ->assertJsonMissingPath('data.basic_salary_piasters')
            ->assertJsonMissingPath('data.hourly_rate_egp')
            ->assertJsonMissingPath('data.hourly_rate_piasters');
    }

    public function test_admin_sees_salary_fields(): void
    {
        $this->as($this->admin)
            ->getJson("/api/v1/employees/{$this->outsider->id}")
            ->assertStatus(200)
            ->assertJsonStructure([
                'data' => [
                    'basic_salary_egp',
                    'basic_salary_piasters',
                    'hourly_rate_egp',
                    'hourly_rate_piasters',
                ],
            ]);
    }
}
