<?php

namespace Tests\Feature\Project;

use App\Models\Employee;
use App\Models\Client;
use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\Service;
use App\Models\User;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class ProjectCreateTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $managerUser;

    private Employee $managerEmployee;

    private User $otherManagerUser;

    private Employee $otherManagerEmployee;

    private User $engineerUser;

    private ProjectKind $kind;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(FeatureFlagSeeder::class);

        $this->admin = User::create([
            'name' => 'Admin',
            'email' => 'admin@regd.test',
            'password' => Hash::make('password'),
            'role' => 'admin',
        ]);

        $this->managerUser = User::create([
            'name' => 'PM',
            'email' => 'pm@regd.test',
            'password' => Hash::make('password'),
            'role' => 'manager',
        ]);
        $this->managerEmployee = Employee::factory()->create([
            'user_id' => $this->managerUser->id,
        ]);

        $this->otherManagerUser = User::create([
            'name' => 'Other PM',
            'email' => 'pm2@regd.test',
            'password' => Hash::make('password'),
            'role' => 'manager',
        ]);
        $this->otherManagerEmployee = Employee::factory()->create([
            'user_id' => $this->otherManagerUser->id,
        ]);

        $this->engineerUser = User::create([
            'name' => 'Engineer',
            'email' => 'eng@regd.test',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);
        Employee::factory()->create([
            'user_id' => $this->engineerUser->id,
        ]);

        $this->kind = ProjectKind::factory()->create();
    }

    private function tokenFor(User $user): string
    {
        return 'Bearer '.JWTAuth::fromUser($user);
    }

    /** @return array<string, mixed> */
    private function validPayload(array $overrides = []): array
    {
        return array_merge([
            'code' => '26-TEST1',
            'year' => '2026',
            'version' => 1,
            'name' => 'Test project',
            'project_kind_id' => $this->kind->id,
            'manager_ids' => [$this->managerEmployee->id],
        ], $overrides);
    }

    public function test_year_and_version_are_persisted_on_create(): void
    {
        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'year' => '2026',
                'version' => 2,
            ]));

        $response->assertStatus(201)
            ->assertJsonPath('data.year', '2026')
            ->assertJsonPath('data.version', 2);

        $project = Project::findOrFail($response->json('data.id'));
        $this->assertSame('2026', $project->year);
        $this->assertSame(2, $project->version);
    }

    public function test_project_can_be_created_with_multiple_services(): void
    {
        $services = Service::factory()->count(2)->create();

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'service_ids' => $services->pluck('id')->all(),
            ]));

        $response->assertStatus(201)
            ->assertJsonCount(2, 'data.services')
            ->assertJsonPath('data.service_id', $services[0]->id);

        $project = Project::findOrFail($response->json('data.id'));
        $this->assertEqualsCanonicalizing(
            $services->pluck('id')->all(),
            $project->services()->pluck('services.id')->all(),
        );
    }

    public function test_project_can_be_created_with_no_services(): void
    {
        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'service_ids' => [],
            ]));

        $response->assertStatus(201)
            ->assertJsonPath('data.service_id', null)
            ->assertJsonCount(0, 'data.services');
    }

    public function test_duplicate_service_ids_are_rejected(): void
    {
        $service = Service::factory()->create();

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'service_ids' => [$service->id, $service->id],
            ]))
            ->assertStatus(422)
            ->assertJsonValidationErrors('service_ids.1');
    }

    public function test_invalid_service_id_is_rejected(): void
    {
        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'service_ids' => ['00000000-0000-0000-0000-000000000000'],
            ]))
            ->assertStatus(422)
            ->assertJsonValidationErrors('service_ids.0');
    }

    public function test_create_generates_project_code_from_current_rule(): void
    {
        $this->kind->update(['code' => 'COMP']);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'code' => 'STALE-MANUAL-CODE',
                'year' => '2026',
                'version' => 1,
                'name' => 'ASD MRE',
            ]));

        $response->assertStatus(201)
            ->assertJsonPath('data.code', '2026-COMP01-ASD MRE');

        $this->assertDatabaseHas('projects', [
            'id' => $response->json('data.id'),
            'code' => '2026-COMP01-ASD MRE',
        ]);
    }

    public function test_project_name_is_uppercased_with_spaces_preserved_in_generated_code(): void
    {
        $this->kind->update(['code' => 'E']);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'year' => '2026',
                'version' => 5,
                'name' => '  Plot   8 School  ',
            ]));

        // Spaces inside the name are kept and collapsed/trimmed; they are
        // never turned into hyphens (2026-E05-PLOT 8 SCHOOL, not
        // 2026-E05-PLOT-8-SCHOOL).
        $response->assertStatus(201)
            ->assertJsonPath('data.code', '2026-E05-PLOT 8 SCHOOL');
    }

    public function test_duplicate_generated_project_code_is_rejected(): void
    {
        $this->kind->update(['code' => 'COMP']);

        Project::factory()->create([
            'code' => '2026-COMP01-ASD MRE',
            'year' => '2026',
            'version' => 1,
            'name' => 'ASD MRE',
            'client_id' => Client::factory()->create()->id,
            'project_kind_id' => $this->kind->id,
        ]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'year' => '2026',
                'version' => 1,
                'name' => 'ASD MRE',
                'client_id' => Client::factory()->create()->id,
            ]))
            ->assertStatus(422)
            ->assertJsonValidationErrors('code');
    }

    public function test_same_client_sector_version_and_year_is_rejected(): void
    {
        $client = Client::factory()->create();

        Project::factory()->create([
            'code' => '2026-COMP05-FIRST',
            'year' => '2026',
            'version' => 5,
            'client_id' => $client->id,
            'project_kind_id' => $this->kind->id,
        ]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'year' => '2026',
                'version' => 5,
                'name' => 'Second name',
                'client_id' => $client->id,
            ]))
            ->assertStatus(422)
            ->assertJsonValidationErrors('version');
    }

    public function test_same_client_sector_and_version_in_a_different_year_is_accepted(): void
    {
        $client = Client::factory()->create();

        Project::factory()->create([
            'code' => '2026-COMP05-FIRST',
            'year' => '2026',
            'version' => 5,
            'client_id' => $client->id,
            'project_kind_id' => $this->kind->id,
        ]);

        // Same client, same sector, same version -- a new year makes this a
        // legitimately new project, not a duplicate.
        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'year' => '2027',
                'version' => 5,
                'name' => 'Second name',
                'client_id' => $client->id,
            ]))
            ->assertStatus(201)
            ->assertJsonPath('data.year', '2027')
            ->assertJsonPath('data.version', 5);
    }

    public function test_soft_deleted_project_frees_client_sector_version_and_code(): void
    {
        $this->kind->update(['code' => 'COMP']);
        $client = Client::factory()->create();

        $deleted = Project::factory()->create([
            'code' => '2026-COMP05-FIRST',
            'year' => '2026',
            'version' => 5,
            'name' => 'First',
            'client_id' => $client->id,
            'project_kind_id' => $this->kind->id,
        ]);
        $deleted->delete();

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'year' => '2026',
                'version' => 5,
                'name' => 'First',
                'client_id' => $client->id,
            ]));

        $response->assertStatus(201)
            ->assertJsonPath('data.code', '2026-COMP05-FIRST');
        $this->assertSoftDeleted('projects', ['id' => $deleted->id]);
    }

    public function test_different_client_can_use_same_sector_and_version(): void
    {
        Project::factory()->create([
            'code' => '2026-COMP05-FIRST',
            'year' => '2026',
            'version' => 5,
            'client_id' => Client::factory()->create()->id,
            'project_kind_id' => $this->kind->id,
        ]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'year' => '2026',
                'version' => 5,
                'name' => 'Second name',
                'client_id' => Client::factory()->create()->id,
            ]));

        $response->assertStatus(201);
    }

    public function test_null_client_uses_one_duplicate_protected_bucket(): void
    {
        Project::factory()->create([
            'code' => '2026-COMP05-FIRST',
            'year' => '2026',
            'version' => 5,
            'client_id' => null,
            'project_kind_id' => $this->kind->id,
        ]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'year' => '2026',
                'version' => 5,
                'name' => 'Second name',
                'client_id' => null,
            ]))
            ->assertStatus(422)
            ->assertJsonValidationErrors('version');
    }

    public function test_null_client_bucket_still_allows_a_different_year(): void
    {
        Project::factory()->create([
            'code' => '2026-COMP05-FIRST',
            'year' => '2026',
            'version' => 5,
            'client_id' => null,
            'project_kind_id' => $this->kind->id,
        ]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'year' => '2027',
                'version' => 5,
                'name' => 'Second name',
                'client_id' => null,
            ]))
            ->assertStatus(201);
    }

    public function test_database_constraint_rejects_concurrent_duplicate_combination(): void
    {
        $client = Client::factory()->create();

        Project::factory()->create([
            'code' => '2026-COMP05-FIRST',
            'year' => '2026',
            'version' => 5,
            'client_id' => $client->id,
            'project_kind_id' => $this->kind->id,
        ]);

        $this->expectException(QueryException::class);

        Project::factory()->create([
            'code' => '2026-COMP05-SECOND',
            'year' => '2026',
            'version' => 5,
            'client_id' => $client->id,
            'project_kind_id' => $this->kind->id,
        ]);
    }

    public function test_database_constraint_allows_the_same_combination_in_another_year(): void
    {
        $client = Client::factory()->create();

        Project::factory()->create([
            'code' => '2026-COMP05-FIRST',
            'year' => '2026',
            'version' => 5,
            'client_id' => $client->id,
            'project_kind_id' => $this->kind->id,
        ]);

        $second = Project::factory()->create([
            'code' => '2027-COMP05-SECOND',
            'year' => '2027',
            'version' => 5,
            'client_id' => $client->id,
            'project_kind_id' => $this->kind->id,
        ]);

        $this->assertDatabaseHas('projects', ['id' => $second->id, 'year' => '2027']);
    }

    public function test_two_digit_year_is_accepted(): void
    {
        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $this->validPayload(['year' => '26']));

        $response->assertStatus(201)
            ->assertJsonPath('data.year', '26');
    }

    public function test_year_of_other_lengths_is_rejected(): void
    {
        foreach (['2', '260', '20261', 'abcd'] as $year) {
            $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
                ->postJson('/api/v1/projects', $this->validPayload([
                    'code' => 'CODE-'.$year,
                    'year' => $year,
                ]))
                ->assertStatus(422)
                ->assertJsonValidationErrors('year');
        }
    }

    public function test_version_is_required_on_create(): void
    {
        $payload = $this->validPayload();
        unset($payload['version']);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $payload)
            ->assertStatus(422)
            ->assertJsonValidationErrors('version');
    }

    public function test_version_outside_one_to_ninety_nine_is_rejected(): void
    {
        foreach ([0, 100, -1] as $version) {
            $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
                ->postJson('/api/v1/projects', $this->validPayload([
                    'code' => 'CODE-V'.$version,
                    'version' => $version,
                ]))
                ->assertStatus(422)
                ->assertJsonValidationErrors('version');
        }
    }

    public function test_manager_can_create_project_and_becomes_pm(): void
    {
        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->postJson('/api/v1/projects', $this->validPayload());

        $response->assertStatus(201)
            ->assertJsonPath('success', true);

        $projectId = $response->json('data.id');
        $this->assertNotNull($projectId);

        $project = Project::findOrFail($projectId);
        $this->assertSame($this->managerEmployee->id, $project->project_manager_id);
        $this->assertEquals([$this->managerEmployee->id], $project->managers()->pluck('employees.id')->all());
    }

    public function test_manager_supplied_pm_is_overwritten_with_self(): void
    {
        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'project_manager_id' => $this->otherManagerEmployee->id,
            ]));

        $response->assertStatus(201);

        $project = Project::findOrFail($response->json('data.id'));
        $this->assertSame($this->managerEmployee->id, $project->project_manager_id);
        $this->assertNotSame($this->otherManagerEmployee->id, $project->project_manager_id);
        $this->assertEquals([$this->managerEmployee->id], $project->managers()->pluck('employees.id')->all());
    }

    public function test_admin_can_create_project_with_multiple_managers(): void
    {
        $managerIds = [$this->managerEmployee->id, $this->otherManagerEmployee->id];

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'manager_ids' => $managerIds,
            ]));

        $response->assertStatus(201)
            ->assertJsonCount(2, 'data.managers')
            ->assertJsonPath('data.project_manager_id', $this->managerEmployee->id);

        $project = Project::findOrFail($response->json('data.id'));
        $this->assertEqualsCanonicalizing(
            $managerIds,
            $project->managers()->pluck('employees.id')->all(),
        );
    }

    public function test_admin_must_select_at_least_one_project_manager(): void
    {
        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'manager_ids' => [],
            ]))
            ->assertStatus(422)
            ->assertJsonValidationErrors('manager_ids');
    }

    public function test_manager_supplied_multiple_manager_ids_are_overwritten_with_self(): void
    {
        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'manager_ids' => [$this->otherManagerEmployee->id],
            ]));

        $response->assertStatus(201)
            ->assertJsonCount(1, 'data.managers')
            ->assertJsonPath('data.managers.0.id', $this->managerEmployee->id);

        $project = Project::findOrFail($response->json('data.id'));
        $this->assertEquals([$this->managerEmployee->id], $project->managers()->pluck('employees.id')->all());
    }

    public function test_manager_admin_only_finance_fields_are_stripped_on_create(): void
    {
        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'estimated_hours_admin' => 999,
                'contract_price_piasters' => 5_000_000,
                'margin_price_piasters' => 4_000_000,
            ]));

        $response->assertStatus(201);

        $project = Project::findOrFail($response->json('data.id'));
        $this->assertNull($project->estimated_hours_admin);
        $this->assertNull($project->contract_price_piasters);
        $this->assertNull($project->margin_price_piasters);
    }

    /**
     * A manager picks the project's accountant at create time — the value
     * survives the manager-field stripping that removes the finance
     * fields. Reassigning it later is still admin-only (covered in
     * ProjectUpdateTest).
     */
    public function test_manager_can_set_the_accountant_on_create(): void
    {
        $accountant = User::create([
            'name' => 'Accountant',
            'email' => 'acc@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'accountant_id' => $accountant->id,
            ]));

        $response->assertStatus(201);

        $project = Project::findOrFail($response->json('data.id'));
        $this->assertSame($accountant->id, $project->accountant_id);
        $this->assertEquals(
            [$accountant->id],
            $project->accountants()->pluck('users.id')->all(),
        );
    }

    public function test_manager_can_set_multiple_accountants_on_create(): void
    {
        $first = User::create([
            'name' => 'Accountant one',
            'email' => 'acc1@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);
        $second = User::create([
            'name' => 'Accountant two',
            'email' => 'acc2@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'accountant_ids' => [$first->id, $second->id],
            ]));

        $response->assertStatus(201)
            ->assertJsonCount(2, 'data.accountants')
            ->assertJsonPath('data.accountant_id', $first->id);

        $project = Project::findOrFail($response->json('data.id'));
        $this->assertEqualsCanonicalizing(
            [$first->id, $second->id],
            $project->accountants()->pluck('users.id')->all(),
        );
        $this->assertSame($first->id, $project->accountant_id);
    }

    public function test_omitted_accountant_defaults_to_the_oldest_accountant(): void
    {
        $oldest = User::create([
            'name' => 'Oldest accountant',
            'email' => 'oldest-acc@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);
        $oldest->forceFill(['created_at' => now()->subDay()])->save();
        User::create([
            'name' => 'Newer accountant',
            'email' => 'newer-acc@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $this->validPayload());

        $response->assertStatus(201)
            ->assertJsonPath('data.accountant_id', $oldest->id);

        $project = Project::findOrFail($response->json('data.id'));
        $this->assertEquals([$oldest->id], $project->accountants()->pluck('users.id')->all());
    }

    public function test_manager_cannot_set_a_non_accountant_as_accountant(): void
    {
        $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'accountant_id' => $this->engineerUser->id,
            ]))
            ->assertStatus(422)
            ->assertJsonValidationErrors('accountant_id');
    }

    public function test_manager_cannot_set_a_non_accountant_in_accountant_ids(): void
    {
        $accountant = User::create([
            'name' => 'Accountant',
            'email' => 'acc-ok@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'accountant_ids' => [$accountant->id, $this->engineerUser->id],
            ]))
            ->assertStatus(422)
            ->assertJsonValidationErrors('accountant_ids.1');
    }

    public function test_engineer_cannot_create_project(): void
    {
        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->engineerUser)])
            ->postJson('/api/v1/projects', $this->validPayload());

        $response->assertStatus(403);
    }

    public function test_admin_can_still_create_project(): void
    {
        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'project_manager_id' => $this->managerEmployee->id,
            ]));

        $response->assertStatus(201);

        $project = Project::findOrFail($response->json('data.id'));
        $this->assertSame($this->managerEmployee->id, $project->project_manager_id);
    }

    public function test_omitted_file_uploader_ids_default_all_assigned_can_add_files(): void
    {
        $accountant = User::create([
            'name' => 'Acc files',
            'email' => 'acc-files@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'accountant_ids' => [$accountant->id],
            ]));

        $response->assertStatus(201)
            ->assertJsonPath('data.managers.0.can_add_files', true)
            ->assertJsonPath('data.accountants.0.can_add_files', true)
            ->assertJsonPath('data.can_add_files', true);

        $project = Project::findOrFail($response->json('data.id'));
        $this->assertTrue((bool) $project->managers()->first()?->pivot->can_add_files);
        $this->assertTrue((bool) $project->accountants()->first()?->pivot->can_add_files);
    }

    public function test_empty_file_uploader_ids_means_only_admin_can_upload(): void
    {
        $accountant = User::create([
            'name' => 'Acc none',
            'email' => 'acc-none@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'accountant_ids' => [$accountant->id],
                'file_uploader_manager_ids' => [],
                'file_uploader_accountant_ids' => [],
            ]));

        $response->assertStatus(201)
            ->assertJsonPath('data.managers.0.can_add_files', false)
            ->assertJsonPath('data.accountants.0.can_add_files', false)
            ->assertJsonPath('data.can_add_files', true);

        $project = Project::findOrFail($response->json('data.id'));
        $this->assertFalse((bool) $project->managers()->first()?->pivot->can_add_files);
        $this->assertFalse((bool) $project->accountants()->first()?->pivot->can_add_files);
    }

    public function test_file_uploader_ids_must_be_a_subset_of_the_roster(): void
    {
        $accountant = User::create([
            'name' => 'Acc subset',
            'email' => 'acc-subset@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'file_uploader_manager_ids' => [$this->otherManagerEmployee->id],
            ]))
            ->assertStatus(422)
            ->assertJsonValidationErrors('file_uploader_manager_ids.0');

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson('/api/v1/projects', $this->validPayload([
                'file_uploader_accountant_ids' => [$accountant->id],
            ]))
            ->assertStatus(422)
            ->assertJsonValidationErrors('file_uploader_accountant_ids.0');
    }
}
