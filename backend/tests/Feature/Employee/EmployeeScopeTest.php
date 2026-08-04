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
 * manager's scope (own row + members of projects they lead).
 *
 * List and detail now agree: `EmployeePolicy::view()`/`update()`/
 * `toggleStatus()` and `EmployeeService::list()` both scope a manager to
 * `ManagerScopeService` reach (own row + members of projects they lead).
 * The admin-equivalence grant that used to keep `EmployeeService::list()`'s
 * guard dormant (`! $actor->isAdmin() && $actor->isManager()`, always false
 * while `isAdmin()` was true for managers) has been revoked.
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

        // `project_manager_id` is a legacy mirror column — ManagerScopeService
        // (via Project::scopeManagedBy) reads the `project_manager` PIVOT, so
        // both are set here: the column for any other code that still reads
        // it, the pivot for real scoping.
        $project = Project::factory()->create(['project_manager_id' => $this->managerEmployee->id]);
        $project->managers()->attach($this->managerEmployee->id);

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
     * The list endpoint is now scoped identically to `view()` — a manager
     * sees only themselves plus members of projects they lead. HR direct
     * reports (`manager_id`) and outsiders stay out, matching the detail
     * endpoint (see test_manager_cannot_view_out_of_scope_employee_detail
     * and test_manager_cannot_view_direct_report_without_project_membership).
     */
    public function test_manager_index_returns_only_employees_in_reach(): void
    {
        $response = $this->as($this->managerUser)
            ->getJson('/api/v1/employees?per_page=100')
            ->assertStatus(200);

        $ids = collect($response->json('data'))->pluck('id')->all();

        $this->assertContains($this->managerEmployee->id, $ids);
        $this->assertContains($this->projectMember->id, $ids);
        $this->assertNotContains($this->directReport->id, $ids);
        $this->assertNotContains($this->outsider->id, $ids);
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
     * Manager admin-equivalence is revoked for the detail view: an employee
     * completely outside the manager's reach (no shared project, not the
     * manager themselves) now 403s instead of opening.
     */
    public function test_manager_cannot_view_out_of_scope_employee_detail(): void
    {
        $this->as($this->managerUser)
            ->getJson("/api/v1/employees/{$this->outsider->id}")
            ->assertStatus(403);
    }

    /**
     * HR direct reports (`employees.manager_id`) were deliberately dropped
     * from `ManagerScopeService`'s reach (commit 4874bc7) — a manager's
     * authority follows project leadership, not the org chart. `directReport`
     * has no project link to the manager at all, so it stays out of reach
     * even though HR's org chart says otherwise.
     */
    public function test_manager_cannot_view_direct_report_without_project_membership(): void
    {
        $this->as($this->managerUser)
            ->getJson("/api/v1/employees/{$this->directReport->id}")
            ->assertStatus(403);
    }

    public function test_admin_can_view_any_employee_detail(): void
    {
        $this->as($this->admin)
            ->getJson("/api/v1/employees/{$this->outsider->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.id', $this->outsider->id);
    }

    /**
     * Salary + hourly rate are literal-admin-only (BUG-002) — a manager
     * never sees compensation data, even for an employee within their
     * reach. `EmployeeResource` gates on `hasRole('admin')`, which is
     * literal now that the admin-equivalence grant is gone.
     */
    public function test_manager_does_not_see_salary_fields(): void
    {
        $this->as($this->managerUser)
            ->getJson("/api/v1/employees/{$this->projectMember->id}")
            ->assertStatus(200)
            ->assertJsonMissingPath('data.basic_salary_egp')
            ->assertJsonMissingPath('data.basic_salary_piasters')
            ->assertJsonMissingPath('data.hourly_rate_egp')
            ->assertJsonMissingPath('data.hourly_rate_piasters');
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

    // ----------------------------------------------------------------
    // update() / toggleStatus() — overturned on review to be reach-scoped
    // rather than admin-only. create()/delete() stay admin-only (no
    // "reach" exists for a not-yet-created or removed employee).
    // ----------------------------------------------------------------

    public function test_manager_can_update_in_scope_employee(): void
    {
        $this->as($this->managerUser)
            ->putJson("/api/v1/employees/{$this->projectMember->id}", [
                'phone' => '+201000000000',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.phone', '+201000000000');
    }

    public function test_manager_cannot_update_out_of_scope_employee(): void
    {
        $this->as($this->managerUser)
            ->putJson("/api/v1/employees/{$this->outsider->id}", [
                'phone' => '+201000000000',
            ])
            ->assertStatus(403);
    }

    public function test_manager_can_toggle_status_of_in_scope_employee(): void
    {
        $this->assertSame('active', $this->projectMember->status->value);

        $this->as($this->managerUser)
            ->postJson("/api/v1/employees/{$this->projectMember->id}/toggle-status")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'inactive');
    }

    public function test_manager_cannot_toggle_status_of_out_of_scope_employee(): void
    {
        $this->as($this->managerUser)
            ->postJson("/api/v1/employees/{$this->outsider->id}/toggle-status")
            ->assertStatus(403);
    }

    // ----------------------------------------------------------------
    // basic_salary / hourly_rate_piasters — compensation stays literal-
    // admin-only even though update() itself is reach-scoped for a
    // manager. This is the write-side half of BUG-002: EmployeeResource
    // already hides these fields from a manager's read; UpdateEmployeeRequest
    // now hides them from a manager's write too, including on the
    // manager's own employee row (ManagerScopeService::scopedEmployeeIds()
    // always includes the manager's own id in their reach).
    // ----------------------------------------------------------------

    public function test_manager_cannot_change_hourly_rate_on_in_reach_employee(): void
    {
        // `hourly_rate_piasters` isn't set by the factory — it only picks
        // up its DB-level default (0) on a fresh read, not on the
        // in-memory instance from `create()`.
        $original = $this->projectMember->fresh()->hourly_rate_piasters;

        $this->as($this->managerUser)
            ->putJson("/api/v1/employees/{$this->projectMember->id}", [
                'hourly_rate_piasters' => $original + 100_000,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('hourly_rate_piasters');

        $this->assertSame($original, $this->projectMember->fresh()->hourly_rate_piasters);
    }

    public function test_manager_cannot_change_basic_salary_on_in_reach_employee(): void
    {
        $original = $this->projectMember->basic_salary;

        $this->as($this->managerUser)
            ->putJson("/api/v1/employees/{$this->projectMember->id}", [
                'basic_salary' => $original + 500_000,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('basic_salary');

        $this->assertSame($original, $this->projectMember->fresh()->basic_salary);
    }

    /**
     * `scopedEmployeeIds()` always pushes the manager's own employee id
     * into their own reach, so `EmployeePolicy::update()` admits
     * `PUT /employees/{own-id}` — this is the exact scenario Critical 2
     * flagged: a manager editing their own pay via their own reach.
     */
    public function test_manager_cannot_change_their_own_hourly_rate(): void
    {
        $original = $this->managerEmployee->fresh()->hourly_rate_piasters;

        $this->as($this->managerUser)
            ->putJson("/api/v1/employees/{$this->managerEmployee->id}", [
                'hourly_rate_piasters' => $original + 100_000,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('hourly_rate_piasters');

        $this->assertSame($original, $this->managerEmployee->fresh()->hourly_rate_piasters);
    }

    public function test_manager_cannot_change_their_own_basic_salary(): void
    {
        $original = $this->managerEmployee->basic_salary;

        $this->as($this->managerUser)
            ->putJson("/api/v1/employees/{$this->managerEmployee->id}", [
                'basic_salary' => $original + 500_000,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('basic_salary');

        $this->assertSame($original, $this->managerEmployee->fresh()->basic_salary);
    }

    /**
     * An unchanged resubmit of the money fields (e.g. a future manager-
     * facing form that round-trips values it can't actually see) must not
     * break a legitimate save of the fields a manager IS allowed to edit —
     * mirrors the Project change-check semantics.
     */
    public function test_manager_can_resubmit_unchanged_salary_fields_alongside_a_real_change(): void
    {
        $employee = $this->projectMember->fresh();

        $this->as($this->managerUser)
            ->putJson("/api/v1/employees/{$employee->id}", [
                'phone' => '+201000000001',
                'basic_salary' => $employee->basic_salary,
                'hourly_rate_piasters' => $employee->hourly_rate_piasters,
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.phone', '+201000000001');

        $unchanged = $this->projectMember->fresh();
        $employee->refresh();
        $this->assertSame($unchanged->basic_salary, $employee->basic_salary);
        $this->assertSame($unchanged->hourly_rate_piasters, $employee->hourly_rate_piasters);
    }

    public function test_admin_can_change_salary_fields(): void
    {
        $employee = $this->projectMember;

        $this->as($this->admin)
            ->putJson("/api/v1/employees/{$employee->id}", [
                'basic_salary' => 999_999,
                'hourly_rate_piasters' => 55_555,
            ])
            ->assertStatus(200);

        $employee->refresh();
        $this->assertSame(999_999, $employee->basic_salary);
        $this->assertSame(55_555, $employee->hourly_rate_piasters);
    }

    /**
     * create()/delete() were NOT overturned — a brand-new or removed
     * employee has no project association, so "reach" is undefined for
     * them. A manager may never create or delete an employee, regardless
     * of scope.
     */
    public function test_manager_cannot_create_employee(): void
    {
        $this->as($this->managerUser)
            ->postJson('/api/v1/employees', [])
            ->assertStatus(403);
    }

    public function test_manager_cannot_delete_employee(): void
    {
        // Even an in-scope employee — delete stays admin-only, unlike
        // update()/toggleStatus().
        $this->as($this->managerUser)
            ->deleteJson("/api/v1/employees/{$this->projectMember->id}")
            ->assertStatus(403);
    }
}
