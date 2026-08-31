<?php

namespace Tests\Feature\Project;

use App\Models\Client;
use App\Models\Employee;
use App\Models\Project;
use App\Models\User;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class ProjectManagerScopingTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $managerUser;
    private Employee $managerEmployee;
    private User $engineerUser;
    private Employee $engineerEmployee;

    protected function setUp(): void
    {
        parent::setUp();

        // Projects routes are gated by feature:projects, which fails closed in
        // tests — seed the flags so the endpoint is reachable (matches the
        // Task/Employee/Payroll feature tests).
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

        $this->engineerUser = User::create([
            'name' => 'Engineer',
            'email' => 'eng@regd.test',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);
        $this->engineerEmployee = Employee::factory()->create([
            'user_id' => $this->engineerUser->id,
        ]);
    }

    private function tokenFor(User $user): string
    {
        return 'Bearer '.JWTAuth::fromUser($user);
    }

    /**
     * A manager's project list is scoped to projects they lead (the
     * `project_manager` pivot, via `Project::scopeManagedBy`) — matching
     * `ProjectPolicy::view()`'s detail scoping. This used to return every
     * project under the (now-revoked) admin-equivalence grant.
     */
    public function test_manager_sees_only_projects_they_manage(): void
    {
        $managed = Project::factory()->create([
            'project_manager_id' => $this->managerEmployee->id,
        ]);
        // `project_manager_id` is a legacy mirror column only — the list
        // scope reads the `project_manager` pivot, so attach there too.
        $managed->managers()->attach($this->managerEmployee->id);
        $others = Project::factory()->count(3)->create();

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->getJson('/api/v1/projects?per_page=100');

        $response->assertStatus(200);
        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertContains($managed->id, $ids);
        foreach ($others as $other) {
            $this->assertNotContains($other->id, $ids);
        }
    }

    public function test_engineer_only_sees_projects_they_are_assigned_to(): void
    {
        $assigned = Project::factory()->create();
        Project::factory()->count(2)->create();

        $assigned->employees()->attach($this->engineerEmployee->id, [
            'role' => 'member',
            'assigned_at' => now()->toDateString(),
        ]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->engineerUser)])
            ->getJson('/api/v1/projects');

        $response->assertStatus(200);
        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertSame([$assigned->id], $ids);
    }

    public function test_admin_sees_every_project(): void
    {
        Project::factory()->count(4)->create();

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson('/api/v1/projects');

        $response->assertStatus(200);
        $this->assertCount(4, $response->json('data'));
    }

    public function test_accountant_only_sees_projects_assigned_to_them(): void
    {
        // FEAT-009 — the accountant projects list relies on the index
        // force-narrowing to projects.accountant_id = the caller.
        $accountant = User::create([
            'name' => 'Accountant',
            'email' => 'acc@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);

        $mine = Project::factory()->create(['accountant_id' => $accountant->id]);
        Project::factory()->count(3)->create(); // other/unassigned — must not leak

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($accountant)])
            ->getJson('/api/v1/projects');

        $response->assertStatus(200);
        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertSame([$mine->id], $ids);
    }

    public function test_second_accountant_on_the_pivot_sees_the_project(): void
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
        $third = User::create([
            'name' => 'Accountant three',
            'email' => 'acc3@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);

        $project = Project::factory()->create(['accountant_id' => $first->id]);
        $project->accountants()->sync([$first->id, $second->id]);

        $idsFor = function (User $user) {
            app('auth')->forgetGuards();
            app('tymon.jwt')->unsetToken();

            $response = $this->withHeaders(['Authorization' => $this->tokenFor($user)])
                ->getJson('/api/v1/projects');
            $response->assertStatus(200);

            return collect($response->json('data'))->pluck('id')->all();
        };

        $this->assertSame([$project->id], $idsFor($first));
        $this->assertSame([$project->id], $idsFor($second));

        $this->assertEqualsCanonicalizing(
            [$first->id, $second->id],
            $project->accountants()->allRelatedIds()->map(fn ($id) => (string) $id)->all(),
            'Pivot should only list the two assigned accountants',
        );

        $thirdIds = $idsFor($third);
        $this->assertNotContains(
            $project->id,
            $thirdIds,
            'Unassigned accountant must not see the project; saw: '.json_encode($thirdIds),
        );
        $this->assertSame([], $thirdIds);
    }

    public function test_manager_view_endpoint_includes_team_metadata(): void
    {
        $project = Project::factory()->create([
            'project_manager_id' => $this->managerEmployee->id,
        ]);
        // `project_manager_id` is a legacy mirror column only — the `view()`
        // scope reads the `project_manager` pivot, so the fixture must
        // attach there too or the manager gets a 403 below.
        $project->managers()->attach($this->managerEmployee->id);
        $project->employees()->attach($this->engineerEmployee->id, [
            'role' => 'member',
            'assigned_at' => now()->toDateString(),
        ]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->getJson("/api/v1/projects/{$project->id}");

        $response->assertStatus(200);
        $response->assertJsonPath('data.project_manager.id', $this->managerEmployee->id);
        $assignedIds = collect($response->json('data.assigned_employees'))->pluck('id')->all();
        $this->assertContains($this->engineerEmployee->id, $assignedIds);
    }

    /**
     * A project the manager neither leads nor is rostered on stays out of
     * reach. This used to pass at 200 under the (now-revoked)
     * admin-equivalence grant.
     */
    public function test_manager_cannot_view_someone_elses_project(): void
    {
        $other = Project::factory()->create();

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->getJson("/api/v1/projects/{$other->id}");

        $response->assertStatus(403);
    }

    public function test_admin_can_filter_projects_by_one_or_many_project_managers(): void
    {
        $pmA = $this->managerEmployee;
        $pmB = Employee::factory()->create([
            'user_id' => User::create([
                'name' => 'PM B',
                'email' => 'pm-b@regd.test',
                'password' => Hash::make('password'),
                'role' => 'manager',
            ])->id,
        ]);
        $pmC = Employee::factory()->create([
            'user_id' => User::create([
                'name' => 'PM C',
                'email' => 'pm-c@regd.test',
                'password' => Hash::make('password'),
                'role' => 'manager',
            ])->id,
        ]);

        $ledByA = Project::factory()->create(['project_manager_id' => $pmA->id]);
        $ledByA->managers()->attach($pmA->id);

        $ledByB = Project::factory()->create(['project_manager_id' => $pmB->id]);
        $ledByB->managers()->attach($pmB->id);

        $ledByAAndC = Project::factory()->create(['project_manager_id' => $pmA->id]);
        $ledByAAndC->managers()->attach([$pmA->id, $pmC->id]);

        $legacyColumnOnly = Project::factory()->create(['project_manager_id' => $pmB->id]);

        $unmanaged = Project::factory()->create();

        $headers = ['Authorization' => $this->tokenFor($this->admin)];

        $one = $this->withHeaders($headers)
            ->getJson('/api/v1/projects?'.http_build_query([
                'per_page' => 100,
                'project_manager_ids' => [$pmB->id],
            ]));
        $one->assertStatus(200);
        $this->assertEqualsCanonicalizing([$ledByB->id], collect($one->json('data'))->pluck('id')->all());

        $many = $this->withHeaders($headers)
            ->getJson('/api/v1/projects?'.http_build_query([
                'per_page' => 100,
                'project_manager_ids' => [$pmA->id, $pmB->id],
            ]));
        $many->assertStatus(200);
        $this->assertEqualsCanonicalizing(
            [$ledByA->id, $ledByB->id, $ledByAAndC->id],
            collect($many->json('data'))->pluck('id')->all(),
        );
        $this->assertNotContains($unmanaged->id, collect($many->json('data'))->pluck('id')->all());
        $this->assertNotContains($legacyColumnOnly->id, collect($one->json('data'))->pluck('id')->all());
        $this->assertNotContains($legacyColumnOnly->id, collect($many->json('data'))->pluck('id')->all());
    }

    public function test_manager_cannot_widen_list_with_project_manager_ids(): void
    {
        $otherPm = Employee::factory()->create([
            'user_id' => User::create([
                'name' => 'Other PM',
                'email' => 'other-pm@regd.test',
                'password' => Hash::make('password'),
                'role' => 'manager',
            ])->id,
        ]);

        $mine = Project::factory()->create(['project_manager_id' => $this->managerEmployee->id]);
        $mine->managers()->attach($this->managerEmployee->id);

        $theirs = Project::factory()->create(['project_manager_id' => $otherPm->id]);
        $theirs->managers()->attach($otherPm->id);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->getJson('/api/v1/projects?'.http_build_query([
                'per_page' => 100,
                'project_manager_ids' => [$otherPm->id],
            ]));

        $response->assertStatus(200);
        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertContains($mine->id, $ids);
        $this->assertNotContains($theirs->id, $ids);
    }

    /**
     * Managers fill their own timesheets on projects they're assigned to
     * even when they aren't the PM — view() (and thus the task picker)
     * must admit roster membership.
     */
    public function test_manager_can_view_project_they_are_only_a_member_of(): void
    {
        $memberOnly = Project::factory()->create();
        $memberOnly->employees()->attach($this->managerEmployee->id, [
            'role' => 'member',
            'assigned_at' => now()->toDateString(),
        ]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->getJson("/api/v1/projects/{$memberOnly->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.id', $memberOnly->id);
    }

    public function test_engineer_cannot_view_unassigned_project(): void
    {
        $other = Project::factory()->create();

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->engineerUser)])
            ->getJson("/api/v1/projects/{$other->id}");

        $response->assertStatus(403);
    }

    public function test_manager_project_options_include_all_projects_for_a_client(): void
    {
        $client = Client::factory()->create();
        $mine = Project::factory()->create([
            'client_id' => $client->id,
            'project_manager_id' => $this->managerEmployee->id,
        ]);
        $mine->managers()->attach($this->managerEmployee->id);

        $theirs = Project::factory()->create(['client_id' => $client->id]);
        $otherClient = Project::factory()->create();

        $ids = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->getJson('/api/v1/projects/options?client_id='.$client->id.'&per_page=200')
            ->assertStatus(200)
            ->json('data');

        $pluck = collect($ids)->pluck('id')->all();
        $this->assertContains($mine->id, $pluck);
        $this->assertContains($theirs->id, $pluck);
        $this->assertNotContains($otherClient->id, $pluck);
    }

    public function test_engineer_cannot_hit_project_options(): void
    {
        $this->withHeaders(['Authorization' => $this->tokenFor($this->engineerUser)])
            ->getJson('/api/v1/projects/options')
            ->assertStatus(403);
    }

    public function test_manager_can_list_members_on_unmanaged_project(): void
    {
        $project = Project::factory()->create();
        $project->employees()->attach($this->engineerEmployee->id, [
            'role' => 'member',
            'assigned_at' => now()->toDateString(),
        ]);

        $ids = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->getJson("/api/v1/projects/{$project->id}/members")
            ->assertStatus(200)
            ->json('data');

        $this->assertContains($this->engineerEmployee->id, collect($ids)->pluck('id')->all());
    }
}
