<?php

namespace Tests\Feature\Employee;

use App\Models\Employee;
use App\Models\User;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * `GET /api/v1/employees/options` — the project form's picker source.
 *
 * Unlike `/employees`, this is deliberately NOT narrowed to a manager's
 * own scope: a PM staffs a project from the whole firm, and the scoped
 * list left them with an empty engineer dropdown. The trade is that the
 * response carries name + code only, and engineers can't reach it at all.
 */
class EmployeeOptionsTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $managerUser;
    private Employee $managerEmployee;
    private Employee $engineerInScope;
    private Employee $engineerOutOfScope;
    private Employee $engineerWithoutLogin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(FeatureFlagSeeder::class);

        $this->admin = $this->makeUser('admin');

        $this->managerUser = $this->makeUser('manager');
        $this->managerEmployee = Employee::factory()->create(['user_id' => $this->managerUser->id]);

        // Reports to the manager — visible to them through `/employees` too.
        $this->engineerInScope = Employee::factory()->create([
            'user_id' => $this->makeUser('user')->id,
            'manager_id' => $this->managerEmployee->id,
        ]);

        // Unrelated engineer — invisible on `/employees`, but must appear
        // here so the manager can put them on a project.
        $this->engineerOutOfScope = Employee::factory()->create([
            'user_id' => $this->makeUser('user')->id,
        ]);

        // No login at all — can't be assigned work, so never an option.
        $this->engineerWithoutLogin = Employee::factory()->create(['user_id' => null]);
    }

    private function makeUser(string $role): User
    {
        return User::create([
            'name' => ucfirst($role).'-'.fake()->unique()->userName(),
            'email' => fake()->unique()->safeEmail(),
            'password' => Hash::make('password'),
            'role' => $role,
        ]);
    }

    private function as(User $user): self
    {
        return $this->withHeaders(['Authorization' => 'Bearer '.JWTAuth::fromUser($user)]);
    }

    public function test_manager_sees_every_engineer_not_just_their_own_scope(): void
    {
        $response = $this->as($this->managerUser)
            ->getJson('/api/v1/employees/options?role=user&status=active')
            ->assertStatus(200);

        $ids = collect($response->json('data'))->pluck('id')->all();

        $this->assertContains($this->engineerInScope->id, $ids);
        $this->assertContains($this->engineerOutOfScope->id, $ids);
    }

    public function test_admin_and_manager_get_the_same_engineers(): void
    {
        $adminIds = collect(
            $this->as($this->admin)
                ->getJson('/api/v1/employees/options?role=user&status=active')
                ->assertStatus(200)
                ->json('data')
        )->pluck('id')->sort()->values()->all();

        $managerIds = collect(
            $this->as($this->managerUser)
                ->getJson('/api/v1/employees/options?role=user&status=active')
                ->assertStatus(200)
                ->json('data')
        )->pluck('id')->sort()->values()->all();

        $this->assertSame($adminIds, $managerIds);
    }

    public function test_employees_without_a_login_are_never_offered(): void
    {
        $response = $this->as($this->admin)
            ->getJson('/api/v1/employees/options?role=user')
            ->assertStatus(200);

        $this->assertNotContains(
            $this->engineerWithoutLogin->id,
            collect($response->json('data'))->pluck('id')->all(),
        );
    }

    public function test_role_filter_selects_managers(): void
    {
        $response = $this->as($this->admin)
            ->getJson('/api/v1/employees/options?role=manager')
            ->assertStatus(200);

        $ids = collect($response->json('data'))->pluck('id')->all();

        $this->assertContains($this->managerEmployee->id, $ids);
        $this->assertNotContains($this->engineerInScope->id, $ids);
    }

    /**
     * The whole reason this endpoint can be unscoped: it never carries
     * personal or compensation data, so widening who may read it does not
     * widen what they learn about an employee.
     */
    public function test_response_omits_personal_and_salary_fields(): void
    {
        $row = $this->as($this->managerUser)
            ->getJson('/api/v1/employees/options?role=user')
            ->assertStatus(200)
            ->json('data.0');

        $this->assertArrayHasKey('display_name', $row);
        $this->assertArrayHasKey('employee_code', $row);

        foreach ([
            'phone', 'address', 'national_id',
            'id_front_url', 'id_back_url', 'avatar_url',
            'basic_salary_piasters', 'basic_salary_egp',
            'hourly_rate_piasters', 'hourly_rate_egp',
        ] as $forbidden) {
            $this->assertArrayNotHasKey($forbidden, $row);
        }
    }

    public function test_engineers_are_denied(): void
    {
        $engineer = $this->makeUser('user');
        Employee::factory()->create(['user_id' => $engineer->id]);

        $this->as($engineer)
            ->getJson('/api/v1/employees/options?role=user')
            ->assertStatus(403);
    }

    public function test_guests_are_denied(): void
    {
        $this->getJson('/api/v1/employees/options?role=user')
            ->assertStatus(401);
    }

    public function test_invalid_role_filter_is_rejected(): void
    {
        $this->as($this->admin)
            ->getJson('/api/v1/employees/options?role=superuser')
            ->assertStatus(422);
    }

    public function test_status_filter_excludes_inactive_employees(): void
    {
        $inactive = Employee::factory()->create([
            'user_id' => $this->makeUser('user')->id,
            'status' => 'inactive',
        ]);

        $ids = collect(
            $this->as($this->admin)
                ->getJson('/api/v1/employees/options?role=user&status=active')
                ->assertStatus(200)
                ->json('data')
        )->pluck('id')->all();

        $this->assertNotContains($inactive->id, $ids);
    }

    /**
     * The project roster picker asks for engineers and managers in one
     * call. Admins and accountants must stay out of that list.
     */
    public function test_roles_array_selects_engineers_and_managers(): void
    {
        $adminEmployee = Employee::factory()->create([
            'user_id' => $this->makeUser('admin')->id,
        ]);
        $accountantEmployee = Employee::factory()->create([
            'user_id' => $this->makeUser('accountant')->id,
        ]);

        $ids = collect(
            $this->as($this->admin)
                ->getJson('/api/v1/employees/options?roles[]=user&roles[]=manager&status=active')
                ->assertStatus(200)
                ->json('data')
        )->pluck('id')->all();

        $this->assertContains($this->engineerInScope->id, $ids);
        $this->assertContains($this->engineerOutOfScope->id, $ids);
        $this->assertContains($this->managerEmployee->id, $ids);

        $this->assertNotContains($adminEmployee->id, $ids);
        $this->assertNotContains($accountantEmployee->id, $ids);
        $this->assertNotContains($this->engineerWithoutLogin->id, $ids);
    }

    /**
     * A manager staffs their project from the whole firm, so the
     * multi-role list must be as wide for them as it is for an admin.
     */
    public function test_roles_array_is_unscoped_for_a_manager(): void
    {
        $ids = collect(
            $this->as($this->managerUser)
                ->getJson('/api/v1/employees/options?roles[]=user&roles[]=manager&status=active')
                ->assertStatus(200)
                ->json('data')
        )->pluck('id')->all();

        $this->assertContains($this->engineerOutOfScope->id, $ids);
        $this->assertContains($this->managerEmployee->id, $ids);
    }

    /**
     * The frontend renders an Engineer/Manager badge per row, so each row
     * has to say which role it is.
     */
    public function test_roles_array_rows_carry_their_role(): void
    {
        $rows = collect(
            $this->as($this->admin)
                ->getJson('/api/v1/employees/options?roles[]=user&roles[]=manager&status=active')
                ->assertStatus(200)
                ->json('data')
        )->keyBy('id');

        $this->assertSame('manager', $rows[$this->managerEmployee->id]['role']);
        $this->assertSame('user', $rows[$this->engineerInScope->id]['role']);
    }

    public function test_invalid_role_inside_roles_array_is_rejected(): void
    {
        $this->as($this->admin)
            ->getJson('/api/v1/employees/options?roles[]=user&roles[]=superuser')
            ->assertStatus(422);
    }
}
