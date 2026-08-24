<?php

namespace Tests\Feature\Employee;

use App\Models\Employee;
use App\Models\Project;
use App\Models\User;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * FEAT-001 — national-ID card image upload/replace/delete on the employee
 * record. Mirrors the avatar pattern (public disk, replace deletes the old
 * file). Goes through `EmployeePolicy::update()`: admin always, a manager
 * only for an employee within their `ManagerScopeService` reach (projects
 * they lead + self).
 */
class EmployeeIdImageTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $manager;
    private Employee $employee;          // in the manager's reach (project pivot)
    private Employee $outOfReachEmployee; // no project link to the manager

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(FeatureFlagSeeder::class);
        Storage::fake('public');

        $this->admin = $this->user('admin');
        $this->manager = $this->user('manager');
        $managerEmployee = Employee::factory()->create(['user_id' => $this->manager->id]);

        $project = Project::factory()->create();
        $project->managers()->attach($managerEmployee->id);

        $this->employee = Employee::factory()->create();
        $project->employees()->attach($this->employee->id, [
            'role' => 'member',
            'assigned_at' => now()->toDateString(),
        ]);

        $this->outOfReachEmployee = Employee::factory()->create();
    }

    private function user(string $role): User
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

    public function test_admin_uploads_and_replaces_id_front(): void
    {
        $response = $this->as($this->admin)
            ->postJson("/api/v1/employees/{$this->employee->id}/id-image", [
                'side' => 'front',
                'image' => UploadedFile::fake()->image('front.jpg'),
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.id_front_path', fn ($p) => $p !== null);

        $firstPath = $this->employee->fresh()->id_front_path;
        Storage::disk('public')->assertExists($firstPath);

        // Replace — old file is deleted, new one stored.
        $this->as($this->admin)
            ->postJson("/api/v1/employees/{$this->employee->id}/id-image", [
                'side' => 'front',
                'image' => UploadedFile::fake()->image('front2.png'),
            ])
            ->assertStatus(200);

        Storage::disk('public')->assertMissing($firstPath);
        Storage::disk('public')->assertExists($this->employee->fresh()->id_front_path);
    }

    public function test_back_image_is_independent_of_front(): void
    {
        $this->as($this->admin)
            ->postJson("/api/v1/employees/{$this->employee->id}/id-image", [
                'side' => 'back',
                'image' => UploadedFile::fake()->image('back.jpg'),
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.id_back_path', fn ($p) => $p !== null)
            ->assertJsonPath('data.id_front_path', null);
    }

    public function test_validation_rejects_non_image(): void
    {
        $this->as($this->admin)
            ->postJson("/api/v1/employees/{$this->employee->id}/id-image", [
                'side' => 'front',
                'image' => UploadedFile::fake()->create('doc.pdf', 100, 'application/pdf'),
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('image');
    }

    public function test_delete_clears_image_and_file(): void
    {
        $this->as($this->admin)
            ->postJson("/api/v1/employees/{$this->employee->id}/id-image", [
                'side' => 'front',
                'image' => UploadedFile::fake()->image('front.jpg'),
            ])->assertStatus(200);

        $path = $this->employee->fresh()->id_front_path;

        $this->as($this->admin)
            ->deleteJson("/api/v1/employees/{$this->employee->id}/id-image", ['side' => 'front'])
            ->assertStatus(200)
            ->assertJsonPath('data.id_front_path', null);

        Storage::disk('public')->assertMissing($path);
    }

    /**
     * `EmployeePolicy::update()` is reach-scoped for managers (overturned
     * on review from an earlier "admin-only" draft): a manager who leads
     * the project `$this->employee` is staffed on may upload for them.
     */
    public function test_manager_can_upload_for_in_reach_employee(): void
    {
        $this->as($this->manager)
            ->postJson("/api/v1/employees/{$this->employee->id}/id-image", [
                'side' => 'front',
                'image' => UploadedFile::fake()->image('front.jpg'),
            ])
            ->assertStatus(200);
    }

    /**
     * The same manager gets 403 for an employee outside their
     * `ManagerScopeService` reach — no shared project, no self-match.
     */
    public function test_manager_cannot_upload_for_out_of_reach_employee(): void
    {
        $this->as($this->manager)
            ->postJson("/api/v1/employees/{$this->outOfReachEmployee->id}/id-image", [
                'side' => 'front',
                'image' => UploadedFile::fake()->image('front.jpg'),
            ])
            ->assertStatus(403);
    }

    /** Engineers cannot upload via the HR employee endpoint for someone else. */
    public function test_engineer_cannot_upload_via_employee_endpoint(): void
    {
        $this->as($this->user('user'))
            ->postJson("/api/v1/employees/{$this->employee->id}/id-image", [
                'side' => 'front',
                'image' => UploadedFile::fake()->image('front.jpg'),
            ])
            ->assertStatus(403);
    }
}
