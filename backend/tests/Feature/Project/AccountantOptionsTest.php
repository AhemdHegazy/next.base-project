<?php

namespace Tests\Feature\Project;

use App\Models\Employee;
use App\Models\User;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * `GET /api/v1/users/options?role=accountant` — the project form's
 * accountant picker.
 *
 * Managers used to 403 here because the only source was `/admin/users`.
 * They now get the accountant choices without the rest of the user
 * directory coming with them.
 */
class AccountantOptionsTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $managerUser;
    private User $accountant;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(FeatureFlagSeeder::class);

        $this->admin = $this->makeUser('admin');
        $this->managerUser = $this->makeUser('manager');
        Employee::factory()->create(['user_id' => $this->managerUser->id]);
        $this->accountant = $this->makeUser('accountant');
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

    public function test_manager_can_list_accountants(): void
    {
        $response = $this->as($this->managerUser)
            ->getJson('/api/v1/users/options?role=accountant&status=active')
            ->assertStatus(200);

        $this->assertContains(
            $this->accountant->id,
            collect($response->json('data'))->pluck('id')->all(),
        );
    }

    public function test_admin_and_manager_get_the_same_accountants(): void
    {
        $adminIds = collect(
            $this->as($this->admin)
                ->getJson('/api/v1/users/options?role=accountant')
                ->json('data')
        )->pluck('id')->sort()->values()->all();

        $managerIds = collect(
            $this->as($this->managerUser)
                ->getJson('/api/v1/users/options?role=accountant')
                ->json('data')
        )->pluck('id')->sort()->values()->all();

        $this->assertSame($adminIds, $managerIds);
    }

    public function test_response_carries_only_picker_fields(): void
    {
        $row = $this->as($this->managerUser)
            ->getJson('/api/v1/users/options?role=accountant')
            ->assertStatus(200)
            ->json('data.0');

        $this->assertSame(['id', 'name', 'email', 'role', 'employee_id'], array_keys($row));
        $this->assertNull($row['employee_id']);
    }

    /**
     * This is an accountant picker, not a user directory — a manager must
     * not be able to enumerate admins through it.
     */
    public function test_other_roles_cannot_be_requested(): void
    {
        $this->as($this->managerUser)
            ->getJson('/api/v1/users/options?role=admin')
            ->assertStatus(422);

        $this->as($this->managerUser)
            ->getJson('/api/v1/users/options')
            ->assertStatus(422);
    }

    public function test_engineers_are_denied(): void
    {
        $engineer = $this->makeUser('user');

        $this->as($engineer)
            ->getJson('/api/v1/users/options?role=accountant')
            ->assertStatus(403);
    }

    public function test_admin_can_list_every_login_role(): void
    {
        $engineer = $this->makeUser('user');

        $ids = collect(
            $this->as($this->admin)
                ->getJson('/api/v1/users/options?roles[]=user&roles[]=manager&roles[]=accountant&roles[]=admin&status=active')
                ->assertStatus(200)
                ->json('data')
        )->pluck('id')->all();

        $this->assertContains($this->accountant->id, $ids);
        $this->assertContains($engineer->id, $ids);
        $this->assertContains($this->managerUser->id, $ids);
        $this->assertContains($this->admin->id, $ids);
    }

    public function test_manager_cannot_request_a_roles_array(): void
    {
        $this->as($this->managerUser)
            ->getJson('/api/v1/users/options?roles[]=user&roles[]=accountant')
            ->assertStatus(422);
    }

    public function test_guests_are_denied(): void
    {
        $this->getJson('/api/v1/users/options?role=accountant')
            ->assertStatus(401);
    }
}
