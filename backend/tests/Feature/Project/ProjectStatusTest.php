<?php

namespace Tests\Feature\Project;

use App\Models\Project;
use App\Models\ProjectStatus;
use App\Models\User;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Project Status CRUD — mirrors the Task Status pattern.
 *
 * Covers the public read endpoint, the admin-only mutations (with role
 * denial + validation failure), and the STATUS_IN_USE guard on delete.
 */
class ProjectStatusTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $engineer;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(FeatureFlagSeeder::class);

        $this->admin = $this->makeUser('admin');
        $this->engineer = $this->makeUser('user');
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

    public function test_any_authenticated_user_can_list_project_statuses(): void
    {
        // The conversion migration seeds the default lifecycle statuses.
        $response = $this->as($this->engineer)->getJson('/api/v1/project-statuses');

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonStructure([
                'data' => [['id', 'name', 'color', 'order', 'is_default', 'is_terminal']],
            ]);

        $this->assertGreaterThanOrEqual(1, count($response->json('data')));
    }

    public function test_admin_can_create_project_status(): void
    {
        $response = $this->as($this->admin)->postJson('/api/v1/admin/project-statuses', [
            'name'        => 'In Review',
            'color'       => '#123abc',
            'is_terminal' => false,
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.name', 'In Review')
            ->assertJsonPath('data.color', '#123abc');

        $this->assertDatabaseHas('project_statuses', ['name' => 'In Review']);
    }

    public function test_creating_a_default_unsets_other_defaults(): void
    {
        $existingDefault = ProjectStatus::where('is_default', true)->firstOrFail();

        $this->as($this->admin)->postJson('/api/v1/admin/project-statuses', [
            'name'       => 'New Default',
            'color'      => '#abcdef',
            'is_default' => true,
        ])->assertCreated();

        $this->assertDatabaseHas('project_statuses', ['name' => 'New Default', 'is_default' => true]);
        $this->assertDatabaseHas('project_statuses', ['id' => $existingDefault->id, 'is_default' => false]);
    }

    public function test_non_admin_cannot_create_project_status(): void
    {
        $this->as($this->engineer)->postJson('/api/v1/admin/project-statuses', [
            'name'  => 'Nope',
            'color' => '#000000',
        ])->assertForbidden();

        $this->assertDatabaseMissing('project_statuses', ['name' => 'Nope']);
    }

    public function test_create_validation_fails_for_invalid_color(): void
    {
        $this->as($this->admin)->postJson('/api/v1/admin/project-statuses', [
            'name'  => 'Bad Color',
            'color' => 'red',
        ])->assertStatus(422)
            ->assertJsonValidationErrors('color');
    }

    public function test_admin_can_update_project_status(): void
    {
        $status = ProjectStatus::factory()->create(['name' => 'Temp', 'color' => '#111111']);

        $this->as($this->admin)->putJson("/api/v1/admin/project-statuses/{$status->id}", [
            'name'  => 'Renamed',
            'color' => '#222222',
        ])->assertOk()
            ->assertJsonPath('data.name', 'Renamed')
            ->assertJsonPath('data.color', '#222222');
    }

    public function test_admin_can_reorder_project_statuses(): void
    {
        $a = ProjectStatus::factory()->create(['name' => 'Alpha', 'order' => 10]);
        $b = ProjectStatus::factory()->create(['name' => 'Beta', 'order' => 20]);

        $this->as($this->admin)->putJson('/api/v1/admin/project-statuses/reorder', [
            'ids' => [$b->id, $a->id],
        ])->assertOk();

        $this->assertDatabaseHas('project_statuses', ['id' => $b->id, 'order' => 1]);
        $this->assertDatabaseHas('project_statuses', ['id' => $a->id, 'order' => 2]);
    }

    public function test_admin_can_delete_unused_status(): void
    {
        $status = ProjectStatus::factory()->create(['name' => 'Unused']);

        $this->as($this->admin)->deleteJson("/api/v1/admin/project-statuses/{$status->id}")
            ->assertNoContent();

        $this->assertDatabaseMissing('project_statuses', ['id' => $status->id]);
    }

    public function test_deleting_a_status_in_use_returns_status_in_use(): void
    {
        $status = ProjectStatus::factory()->create(['name' => 'Busy']);
        Project::factory()->create(['project_status_id' => $status->id]);

        $this->as($this->admin)->deleteJson("/api/v1/admin/project-statuses/{$status->id}")
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'STATUS_IN_USE');

        $this->assertDatabaseHas('project_statuses', ['id' => $status->id]);
    }

    public function test_non_admin_cannot_delete_status(): void
    {
        $status = ProjectStatus::factory()->create(['name' => 'Protected']);

        $this->as($this->engineer)->deleteJson("/api/v1/admin/project-statuses/{$status->id}")
            ->assertForbidden();

        $this->assertDatabaseHas('project_statuses', ['id' => $status->id]);
    }
}
