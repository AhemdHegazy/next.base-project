<?php

namespace Tests\Feature\Project;

use App\Models\Project;
use App\Models\Client;
use App\Models\ProjectKind;
use App\Models\Service;
use App\Models\User;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Covers the year + version fields on `PUT /api/v1/projects/{project}`.
 *
 * The version column is nullable so projects created before versioning
 * shipped keep a blank value, but the update rule is `required` (not
 * `nullable`) — once an admin opens such a project they must pick one.
 */
class ProjectUpdateTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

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

        $this->kind = ProjectKind::factory()->create();
    }

    private function tokenFor(User $user): string
    {
        return 'Bearer '.JWTAuth::fromUser($user);
    }

    private function project(array $overrides = []): Project
    {
        return Project::create(array_merge([
            'code' => '2026-TLB02-MARASY AL BAHR',
            'year' => '2026',
            'version' => 2,
            'name' => 'Marasy Al bahr',
            'project_kind_id' => $this->kind->id,
        ], $overrides));
    }

    public function test_admin_can_update_year_and_version(): void
    {
        $project = $this->project();

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}", [
                'year' => '26',
                'version' => 3,
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.year', '26')
            ->assertJsonPath('data.version', 3);

        $project->refresh();
        $this->assertSame('26', $project->year);
        $this->assertSame(3, $project->version);
    }

    public function test_editing_year_regenerates_project_code(): void
    {
        $this->kind->update(['code' => 'TLB']);
        $project = $this->project();

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}", ['year' => '26'])
            ->assertStatus(200)
            ->assertJsonPath('data.code', '26-TLB02-MARASY AL BAHR');
    }

    public function test_show_returns_all_project_services(): void
    {
        $project = $this->project();
        $services = Service::factory()->count(2)->create();
        $project->services()->sync($services->pluck('id')->all());

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson("/api/v1/projects/{$project->id}")
            ->assertStatus(200)
            ->assertJsonCount(2, 'data.services');
    }

    public function test_updating_project_services_adds_removes_and_preserves(): void
    {
        $project = $this->project();
        $services = Service::factory()->count(3)->create();
        $kept = $services[0];
        $removed = $services[1];
        $added = $services[2];
        $project->services()->sync([$kept->id, $removed->id]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}", [
                'service_ids' => [$kept->id, $added->id],
            ])
            ->assertStatus(200)
            ->assertJsonCount(2, 'data.services');

        $this->assertEqualsCanonicalizing(
            [$kept->id, $added->id],
            $project->refresh()->services()->pluck('services.id')->all(),
        );
    }

    public function test_empty_service_ids_array_removes_all_services(): void
    {
        $project = $this->project();
        $project->services()->sync(Service::factory()->count(2)->create()->pluck('id')->all());

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}", ['service_ids' => []])
            ->assertStatus(200)
            ->assertJsonCount(0, 'data.services')
            ->assertJsonPath('data.service_id', null);

        $this->assertSame(0, $project->refresh()->services()->count());
    }

    public function test_omitted_service_ids_preserves_existing_services(): void
    {
        $project = $this->project();
        $services = Service::factory()->count(2)->create();
        $project->services()->sync($services->pluck('id')->all());

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}", ['description' => 'Updated only'])
            ->assertStatus(200)
            ->assertJsonCount(2, 'data.services');

        $this->assertEqualsCanonicalizing(
            $services->pluck('id')->all(),
            $project->refresh()->services()->pluck('services.id')->all(),
        );
    }

    public function test_editing_version_regenerates_project_code(): void
    {
        $this->kind->update(['code' => 'TLB']);
        $project = $this->project();

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}", ['version' => 1])
            ->assertStatus(200)
            ->assertJsonPath('data.code', '2026-TLB01-MARASY AL BAHR');
    }

    public function test_editing_sector_regenerates_project_code(): void
    {
        $project = $this->project();
        $newKind = ProjectKind::factory()->create(['code' => 'COMP']);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}", ['project_kind_id' => $newKind->id])
            ->assertStatus(200)
            ->assertJsonPath('data.code', '2026-COMP02-MARASY AL BAHR');
    }

    public function test_editing_project_name_regenerates_project_code(): void
    {
        $this->kind->update(['code' => 'TLB']);
        $project = $this->project();

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}", ['name' => '  Plot   8 School  '])
            ->assertStatus(200)
            ->assertJsonPath('data.code', '2026-TLB02-PLOT 8 SCHOOL');
    }

    public function test_updating_without_changing_protected_combination_is_allowed(): void
    {
        $client = Client::factory()->create();
        $project = $this->project(['client_id' => $client->id]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}", ['description' => 'Updated'])
            ->assertStatus(200);
    }

    public function test_updating_to_another_projects_protected_combination_is_rejected(): void
    {
        $client = Client::factory()->create();
        $otherKind = ProjectKind::factory()->create(['code' => 'COMP']);

        Project::factory()->create([
            'code' => '2026-COMP05-OTHER',
            'year' => '2026',
            'version' => 5,
            'client_id' => $client->id,
            'project_kind_id' => $otherKind->id,
        ]);

        // The edited project already carries year 2026, so this update lands
        // on the full client + sector + version + year combination.
        $project = $this->project(['client_id' => $client->id]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}", [
                'version' => 5,
                'project_kind_id' => $otherKind->id,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('version');
    }

    public function test_updating_into_another_projects_combination_is_allowed_in_a_different_year(): void
    {
        $client = Client::factory()->create();
        $otherKind = ProjectKind::factory()->create(['code' => 'COMP']);

        Project::factory()->create([
            'code' => '2026-COMP05-OTHER',
            'year' => '2026',
            'version' => 5,
            'client_id' => $client->id,
            'project_kind_id' => $otherKind->id,
        ]);

        $project = $this->project(['client_id' => $client->id]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}", [
                'year' => '2027',
                'version' => 5,
                'project_kind_id' => $otherKind->id,
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.year', '2027')
            ->assertJsonPath('data.version', 5);
    }

    public function test_moving_a_project_onto_an_occupied_year_is_rejected(): void
    {
        $client = Client::factory()->create();

        Project::factory()->create([
            'code' => '2027-TLB02-OCCUPIED',
            'year' => '2027',
            'version' => 2,
            'client_id' => $client->id,
            'project_kind_id' => $this->kind->id,
        ]);

        // Same client, sector and version already; only the year differs, so
        // changing the year alone is what creates the collision.
        $project = $this->project(['client_id' => $client->id]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}", ['year' => '2027'])
            ->assertStatus(422)
            ->assertJsonValidationErrors('version');

        $this->assertSame('2026', $project->refresh()->year);
    }

    public function test_projects_without_a_year_share_one_duplicate_protected_bucket(): void
    {
        $client = Client::factory()->create();

        Project::factory()->create([
            'code' => 'LEGACY-TLB02-NO YEAR',
            'year' => null,
            'version' => 2,
            'client_id' => $client->id,
            'project_kind_id' => $this->kind->id,
        ]);

        $project = $this->project(['client_id' => $client->id]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}", ['year' => null])
            ->assertStatus(422)
            ->assertJsonValidationErrors('version');
    }

    public function test_duplicate_generated_project_code_is_rejected_on_update(): void
    {
        $this->kind->update(['code' => 'TLB']);

        Project::factory()->create([
            'code' => '2026-TLB03-DUPLICATE',
            'year' => '2026',
            'version' => 3,
            'name' => 'Duplicate',
            'client_id' => Client::factory()->create()->id,
            'project_kind_id' => $this->kind->id,
        ]);

        $project = $this->project([
            'client_id' => Client::factory()->create()->id,
        ]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}", [
                'version' => 3,
                'name' => 'Duplicate',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('code');
    }

    public function test_pre_versioning_project_can_be_given_a_version(): void
    {
        $project = $this->project(['version' => null]);
        $this->assertNull($project->version);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}", ['version' => 1])
            ->assertStatus(200)
            ->assertJsonPath('data.version', 1);

        $this->assertSame(1, $project->refresh()->version);
    }

    public function test_version_cannot_be_cleared_back_to_null(): void
    {
        $project = $this->project();

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}", ['version' => null])
            ->assertStatus(422)
            ->assertJsonValidationErrors('version');

        $this->assertSame(2, $project->refresh()->version);
    }

    public function test_out_of_range_version_is_rejected(): void
    {
        $project = $this->project();

        foreach ([0, 100] as $version) {
            $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
                ->putJson("/api/v1/projects/{$project->id}", ['version' => $version])
                ->assertStatus(422)
                ->assertJsonValidationErrors('version');
        }

        $this->assertSame(2, $project->refresh()->version);
    }

    public function test_omitting_version_leaves_it_untouched(): void
    {
        $project = $this->project();

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}", ['name' => 'Renamed'])
            ->assertStatus(200);

        $project->refresh();
        $this->assertSame('Renamed', $project->name);
        $this->assertSame(2, $project->version);
    }

    /**
     * A manager may pick the accountant when they create a project, but
     * not swap the finance owner afterwards — that stays admin-only
     * (`UpdateProjectRequest::adminOnlyFieldRule()`). The project form
     * hides the picker on edit for managers; this is the server-side half
     * of the same rule. This used to pass at 200 under the (now-revoked)
     * admin-equivalence grant, which let the field-level `isAdmin()` check
     * through for managers too.
     */
    public function test_manager_cannot_reassign_the_accountant(): void
    {
        $managerUser = User::create([
            'name' => 'Manager',
            'email' => 'pm@regd.test',
            'password' => Hash::make('password'),
            'role' => 'manager',
        ]);
        $managerEmployee = \App\Models\Employee::factory()->create([
            'user_id' => $managerUser->id,
        ]);

        $original = User::create([
            'name' => 'Accountant one',
            'email' => 'acc1@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);
        $replacement = User::create([
            'name' => 'Accountant two',
            'email' => 'acc2@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);

        $project = $this->project([
            'project_manager_id' => $managerEmployee->id,
            'accountant_id' => $original->id,
        ]);
        $project->managers()->sync([$managerEmployee->id]);

        $this->withHeaders(['Authorization' => $this->tokenFor($managerUser)])
            ->putJson("/api/v1/projects/{$project->id}", [
                'accountant_id' => $replacement->id,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('accountant_id');

        $this->assertSame($original->id, $project->refresh()->accountant_id);
    }

    public function test_manager_cannot_reassign_accountant_ids(): void
    {
        $managerUser = User::create([
            'name' => 'Manager ids',
            'email' => 'pm-acc-ids@regd.test',
            'password' => Hash::make('password'),
            'role' => 'manager',
        ]);
        $managerEmployee = \App\Models\Employee::factory()->create([
            'user_id' => $managerUser->id,
        ]);

        $original = User::create([
            'name' => 'Accountant keep',
            'email' => 'acc-keep@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);
        $replacement = User::create([
            'name' => 'Accountant swap',
            'email' => 'acc-swap@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);

        $project = $this->project([
            'project_manager_id' => $managerEmployee->id,
            'accountant_id' => $original->id,
        ]);
        $project->managers()->sync([$managerEmployee->id]);
        $project->accountants()->sync([$original->id]);

        $this->withHeaders(['Authorization' => $this->tokenFor($managerUser)])
            ->putJson("/api/v1/projects/{$project->id}", [
                'accountant_ids' => [$replacement->id],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('accountant_ids');

        $this->assertEquals([$original->id], $project->refresh()->accountants()->pluck('users.id')->all());
    }

    public function test_admin_can_add_and_remove_accountants(): void
    {
        $one = User::create([
            'name' => 'Acc one',
            'email' => 'acc-one@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);
        $two = User::create([
            'name' => 'Acc two',
            'email' => 'acc-two@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);
        $three = User::create([
            'name' => 'Acc three',
            'email' => 'acc-three@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);

        $project = $this->project(['accountant_id' => $one->id]);
        $project->accountants()->sync([$one->id, $two->id]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}", [
                'accountant_ids' => [$two->id, $three->id],
            ])
            ->assertStatus(200)
            ->assertJsonCount(2, 'data.accountants')
            ->assertJsonPath('data.accountant_id', $two->id);

        $this->assertEqualsCanonicalizing(
            [$two->id, $three->id],
            $project->refresh()->accountants()->pluck('users.id')->all(),
        );
    }

    public function test_admin_can_add_and_remove_project_managers(): void
    {
        $managerOne = $this->managerEmployee('pm1@regd.test');
        $managerTwo = $this->managerEmployee('pm2@regd.test');
        $managerThree = $this->managerEmployee('pm3@regd.test');
        $project = $this->project(['project_manager_id' => $managerOne->id]);
        $project->managers()->sync([$managerOne->id, $managerTwo->id]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}", [
                'manager_ids' => [$managerTwo->id, $managerThree->id],
            ])
            ->assertStatus(200)
            ->assertJsonCount(2, 'data.managers')
            ->assertJsonPath('data.project_manager_id', $managerTwo->id);

        $this->assertEqualsCanonicalizing(
            [$managerTwo->id, $managerThree->id],
            $project->refresh()->managers()->pluck('employees.id')->all(),
        );
    }

    public function test_omitted_manager_ids_preserves_existing_managers(): void
    {
        $managerOne = $this->managerEmployee('preserve1@regd.test');
        $managerTwo = $this->managerEmployee('preserve2@regd.test');
        $project = $this->project(['project_manager_id' => $managerOne->id]);
        $project->managers()->sync([$managerOne->id, $managerTwo->id]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}", ['description' => 'Managers untouched'])
            ->assertStatus(200)
            ->assertJsonCount(2, 'data.managers');

        $this->assertEqualsCanonicalizing(
            [$managerOne->id, $managerTwo->id],
            $project->refresh()->managers()->pluck('employees.id')->all(),
        );
    }

    public function test_admin_cannot_remove_every_project_manager(): void
    {
        $managerOne = $this->managerEmployee('required-pm@regd.test');
        $project = $this->project(['project_manager_id' => $managerOne->id]);
        $project->managers()->sync([$managerOne->id]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}", [
                'manager_ids' => [],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('manager_ids');

        $this->assertEquals([$managerOne->id], $project->refresh()->managers()->pluck('employees.id')->all());
    }

    /**
     * `manager_ids` is admin-only on update, same mechanism as
     * `accountant_id` (`UpdateProjectRequest::adminOnlyFieldRule()`) — a PM
     * may lead the project but cannot hand it to (or off of) themselves or
     * another manager. The project form only renders this field for admins.
     * This used to pass at 200 under the (now-revoked) admin-equivalence
     * grant.
     */
    public function test_manager_cannot_modify_manager_assignments(): void
    {
        $manager = $this->managerEmployee('locked-pm@regd.test');
        $otherManager = $this->managerEmployee('locked-other@regd.test');
        $project = $this->project(['project_manager_id' => $manager->id]);
        $project->managers()->sync([$manager->id]);

        $this->withHeaders(['Authorization' => $this->tokenFor($manager->user)])
            ->putJson("/api/v1/projects/{$project->id}", [
                'manager_ids' => [$otherManager->id],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('manager_ids');

        $this->assertEquals([$manager->id], $project->refresh()->managers()->pluck('employees.id')->all());
    }

    /**
     * The real edit form (`formValuesToUpdatePayload` in
     * `projectFormSchema.ts`) always sends `manager_ids`,
     * `project_manager_id`, `accountant_ids`, and `accountant_id` — populated from the
     * loaded project — regardless of the actor's role; the admin-only
     * gating on those fields lives in the form's *render*, not its state.
     * A PM saving their own project (e.g. renaming it) must not 422 on the
     * mere presence of fields they didn't actually change. This is the
     * regression `UpdateProjectRequest::adminOnlyFieldRule()`'s
     * presence-check used to cause: it fired on ANY non-admin submission
     * of these fields, even an unchanged resubmit, making a project
     * permanently uneditable by its own PM.
     */
    public function test_manager_can_save_full_form_payload_with_unchanged_admin_only_fields(): void
    {
        $manager = $this->managerEmployee('full-form-pm@regd.test');
        $accountant = User::create([
            'name' => 'Accountant',
            'email' => 'full-form-acc@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);
        $status = \App\Models\ProjectStatus::factory()->create();
        $project = $this->project([
            'project_manager_id' => $manager->id,
            'accountant_id' => $accountant->id,
            'estimated_hours_admin' => 120,
            'contract_price_piasters' => 500000,
            'margin_price_piasters' => 100000,
            'project_status_id' => $status->id,
        ]);
        $project->managers()->sync([$manager->id]);
        $project->accountants()->sync([$accountant->id]);

        // Mirrors formValuesToUpdatePayload: every field the form knows
        // about is present, admin-only fields carry back exactly what's
        // already persisted, and `name` is the one actual change.
        $response = $this->withHeaders(['Authorization' => $this->tokenFor($manager->user)])
            ->putJson("/api/v1/projects/{$project->id}", [
                'code' => $project->code,
                'year' => $project->year,
                'version' => $project->version,
                'name' => 'Renamed by the PM',
                'client_id' => $project->client_id,
                'service_ids' => [],
                'project_kind_id' => $project->project_kind_id,
                'country_id' => null,
                'manager_ids' => [$manager->id],
                'project_manager_id' => $manager->id,
                'accountant_ids' => [$accountant->id],
                'accountant_id' => $accountant->id,
                'description' => null,
                'address' => null,
                'contact_person_name' => null,
                'contact_person_email' => null,
                'contact_person_phone' => null,
                'estimated_hours_admin' => 120,
                'estimated_hours_manager' => null,
                'contract_price_piasters' => 500000,
                'margin_price_piasters' => 100000,
                'next_payment_date' => null,
                'next_payment_value_piasters' => null,
                'project_status_id' => $project->project_status_id,
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.name', 'Renamed by the PM');

        $project->refresh();
        $this->assertSame('Renamed by the PM', $project->name);
        $this->assertSame($accountant->id, $project->accountant_id);
        $this->assertEquals([$accountant->id], $project->accountants()->pluck('users.id')->all());
        $this->assertEquals([$manager->id], $project->managers()->pluck('employees.id')->all());
    }

    public function test_manager_cannot_change_file_uploader_lists(): void
    {
        $managerUser = User::create([
            'name' => 'PM uploaders',
            'email' => 'pm-uploaders@regd.test',
            'password' => Hash::make('password'),
            'role' => 'manager',
        ]);
        $managerEmployee = \App\Models\Employee::factory()->create([
            'user_id' => $managerUser->id,
        ]);

        $project = $this->project(['project_manager_id' => $managerEmployee->id]);
        $project->managers()->sync([$managerEmployee->id => ['can_add_files' => true]]);

        $this->withHeaders(['Authorization' => $this->tokenFor($managerUser)])
            ->putJson("/api/v1/projects/{$project->id}", [
                'file_uploader_manager_ids' => [],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('file_uploader_manager_ids');

        $this->assertTrue((bool) $project->managers()->first()?->pivot->can_add_files);
    }

    public function test_admin_can_restrict_file_uploaders_on_update(): void
    {
        $manager = $this->managerEmployee('pm-restrict@regd.test');
        $accountant = User::create([
            'name' => 'Acc restrict',
            'email' => 'acc-restrict@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);

        $project = $this->project([
            'project_manager_id' => $manager->id,
            'accountant_id' => $accountant->id,
        ]);
        $project->managers()->sync([$manager->id => ['can_add_files' => true]]);
        $project->accountants()->sync([$accountant->id => ['can_add_files' => true]]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}", [
                'manager_ids' => [$manager->id],
                'accountant_ids' => [$accountant->id],
                'file_uploader_manager_ids' => [],
                'file_uploader_accountant_ids' => [$accountant->id],
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.managers.0.can_add_files', false)
            ->assertJsonPath('data.accountants.0.can_add_files', true);
    }

    private function managerEmployee(string $email): \App\Models\Employee
    {
        $user = User::create([
            'name' => $email,
            'email' => $email,
            'password' => Hash::make('password'),
            'role' => 'manager',
        ]);

        return \App\Models\Employee::factory()->create([
            'user_id' => $user->id,
        ]);
    }
}
