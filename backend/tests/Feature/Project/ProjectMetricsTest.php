<?php

namespace Tests\Feature\Project;

use App\Enums\TimesheetStatus;
use App\Enums\AccessPermission;
use App\Models\Client;
use App\Models\Employee;
use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\Service;
use App\Models\Timesheet;
use App\Models\TimesheetEntry;
use App\Models\User;
use App\Models\WorkRule;
use App\Models\EmployeeType;
use Carbon\Carbon;
use Database\Seeders\EmployeeTypeSeeder;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Asserts the project profitability rollup endpoint:
 *   actual_hours        = SUM(hours + overtime_hours) for submitted + approved
 *   actual_cost         = monthly-classifier pay on approved entries (part-time hourly in fixtures)
 *   estimated_price     = avg(rate across assigned roster) × estimated_hours_admin
 *   alerts.{near|breached}_{margin|contract} fire at 80% / 100% of the threshold
 *
 * Engineers see only the hours block; price/cost fields are nulled out.
 */
class ProjectMetricsTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $managerUser;
    private Employee $managerEmployee;
    private User $engineerUser;
    private Employee $engineerOnProject;
    private User $engineerOffProjectUser;
    private Project $project;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(FeatureFlagSeeder::class);
        $this->seed(EmployeeTypeSeeder::class);
        $partTime = EmployeeType::where('code', 'part_time')->firstOrFail();

        WorkRule::create([
            'standard_hours_per_day' => 8,
            'standard_working_days_per_month' => 22,
            'overtime_multiplier' => 1.5,
            'weekend_days' => [5, 6],
        ]);
        cache()->forget('work_rules:current');

        $this->admin = User::create([
            'name' => 'Admin', 'email' => 'admin@regd.test',
            'password' => Hash::make('password'), 'role' => 'admin',
        ]);

        $this->managerUser = User::create([
            'name' => 'PM', 'email' => 'pm@regd.test',
            'password' => Hash::make('password'), 'role' => 'manager',
        ]);
        $this->managerEmployee = Employee::factory()->create([
            'user_id' => $this->managerUser->id,
            'employee_type_id' => $partTime->id,
            'employment_type' => 'part_time',
            'hourly_rate_piasters' => 8_000,
            'basic_salary' => 0,
        ]);

        $this->engineerUser = User::create([
            'name' => 'Engineer A', 'email' => 'enga@regd.test',
            'password' => Hash::make('password'), 'role' => 'user',
        ]);
        $this->engineerOnProject = Employee::factory()->create([
            'user_id' => $this->engineerUser->id,
            'employee_type_id' => $partTime->id,
            'employment_type' => 'part_time',
            'hourly_rate_piasters' => 4_000, // EGP 40 / hr
            'basic_salary' => 0,
        ]);

        $this->engineerOffProjectUser = User::create([
            'name' => 'Engineer B', 'email' => 'engb@regd.test',
            'password' => Hash::make('password'), 'role' => 'user',
        ]);
        Employee::factory()->create([
            'user_id' => $this->engineerOffProjectUser->id,
            'hourly_rate_piasters' => 1_000,
        ]);

        $client = Client::factory()->create();
        $service = Service::factory()->create();
        $kind = ProjectKind::factory()->create();

        $this->project = Project::factory()->create([
            // Pinned rather than the factory's random `company — catchPhrase`
            // default: several tests below PUT to this project, and
            // `ProjectCodeGenerator` regenerates `code` from the FULL name
            // on every update with no length cap against the `code`
            // column — an unbounded Faker name can (rarely, depending on
            // what else the suite has drawn from Faker beforehand) overflow
            // it and fail with a DB truncation error unrelated to whatever
            // the test is actually asserting.
            'name' => 'Metrics Test Project',
            'client_id' => $client->id,
            'service_id' => $service->id,
            'project_kind_id' => $kind->id,
            'project_manager_id' => $this->managerEmployee->id,
            'estimated_hours_admin' => 100,
            'estimated_hours_manager' => 120,
            'contract_price_piasters' => 1_000_000, // EGP 10,000
            'margin_price_piasters' => 800_000,     // EGP 8,000
        ]);
        // `project_manager_id` is a legacy mirror column only — ProjectPolicy
        // scopes off the `project_manager` pivot, so the fixture must attach
        // there too or the manager 403s on the update endpoint below. The
        // `project_employee` attach right below (role => 'lead') is a
        // DIFFERENT pivot (team roster) and does not make anyone a PM.
        $this->project->managers()->attach($this->managerEmployee->id);

        // Two assignees so avg(rate) = (8000 + 4000) / 2 = 6000.
        $this->project->employees()->attach([
            $this->managerEmployee->id => ['role' => 'lead', 'assigned_at' => now()->toDateString()],
            $this->engineerOnProject->id => ['role' => 'member', 'assigned_at' => now()->toDateString()],
        ]);
    }

    private function tokenFor(User $user): string
    {
        return 'Bearer '.JWTAuth::fromUser($user);
    }

    /**
     * Seed an approved timesheet for the employee with the supplied
     * regular + overtime totals split across the week's days. The
     * `timesheet_entries.hours` column is decimal(4,2) so any single
     * row caps at 99.99 — chunking into 50h-max slices lets a test
     * seed e.g. 250 total regular hours without overflowing the column,
     * and the chunks sum exactly to the requested total (no rounding
     * drift, so percentage assertions stay clean).
     */
    private function seedApprovedEntry(Employee $employee, float $regular, float $overtime): void
    {
        // Use a per-employee week so two helper calls in the same test
        // don't collide on the (employee, week_start_date) unique key.
        static $offsetByEmployee = [];
        $offset = $offsetByEmployee[$employee->id] ?? 0;
        $offsetByEmployee[$employee->id] = $offset + 7;

        $weekStart = Carbon::parse('2026-04-05')->addDays($offset); // 2026-04-05 is a Sunday
        $timesheet = Timesheet::create([
            'employee_id' => $employee->id,
            'week_start_date' => $weekStart->toDateString(),
            'week_end_date' => $weekStart->copy()->addDays(6)->toDateString(),
            'month' => (int) $weekStart->format('n'),
            'year' => (int) $weekStart->format('Y'),
            'status' => TimesheetStatus::Approved->value,
            'total_hours' => $regular,
            'total_overtime' => $overtime,
        ]);

        $regularChunks = $this->chunk($regular);
        $overtimeChunks = $this->chunk($overtime);
        $days = max(count($regularChunks), count($overtimeChunks), 1);

        for ($i = 0; $i < $days; $i++) {
            $r = $regularChunks[$i] ?? 0.0;
            $o = $overtimeChunks[$i] ?? 0.0;
            if ($r === 0.0 && $o === 0.0) {
                continue;
            }
            TimesheetEntry::create([
                'timesheet_id' => $timesheet->id,
                'project_id' => $this->project->id,
                'work_date' => $weekStart->copy()->addDays($i)->toDateString(),
                'hours' => $r,
                'overtime_hours' => $o,
                'is_billable' => true,
            ]);
        }
    }

    /**
     * Split a non-negative hour total into ≤50h chunks that sum
     * exactly to the input. Empty array for 0.
     *
     * @return array<int, float>
     */
    private function chunk(float $total): array
    {
        $chunks = [];
        $remaining = round($total, 2);
        while ($remaining > 0) {
            $take = $remaining > 50 ? 50.0 : $remaining;
            $chunks[] = $take;
            $remaining = round($remaining - $take, 2);
        }
        return $chunks;
    }

    public function test_metrics_compute_actual_hours_and_cost(): void
    {
        // Engineer A: 20 regular + 4 overtime → 4000 × 20 + 4000 × 4 × 1.5 = 80,000 + 24,000 = 104,000
        $this->seedApprovedEntry($this->engineerOnProject, 20.0, 4.0);
        // Manager (also assigned): 10 regular + 0 overtime → 8000 × 10 = 80,000
        $this->seedApprovedEntry($this->managerEmployee, 10.0, 0.0);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson("/api/v1/projects/{$this->project->id}/metrics");

        $response->assertStatus(200);
        $data = $response->json('data');

        // 20 + 4 + 10 = 34 total hours (all approved, monthly OT = 0 at this volume)
        $this->assertEquals(34.0, $data['actual_hours']);
        $this->assertEquals(34.0, $data['actual_regular_hours']);
        $this->assertEquals(0.0, $data['actual_overtime_hours']);
        $this->assertEquals(0.0, $data['submitted_hours']);
        $this->assertEquals(34.0, $data['approved_hours']);
        $this->assertEquals(34.0, $data['approved_regular_hours']);
        $this->assertEquals(0.0, $data['approved_overtime_hours']);
        // 24×4000 + 10×8000 = 176,000 piasters
        $this->assertSame(176_000, $data['actual_cost_piasters']);
        // avg of 8000 and 4000
        $this->assertSame(6_000, $data['avg_hourly_rate_piasters']);
        // 6000 × 100 estimated hours = 600,000 piasters
        $this->assertSame(600_000, $data['estimated_price_piasters']);
        // 34 / 100 = 34%
        $this->assertEquals(34.0, $data['utilisation']['hours_used_pct']);
        // 176,000 / 800,000 = 22%
        $this->assertEquals(22.0, $data['utilisation']['cost_vs_margin_pct']);
        // 176,000 / 1,000,000 = 17.6%
        $this->assertEquals(17.6, $data['utilisation']['cost_vs_contract_pct']);
        // No alerts at this utilisation
        $this->assertFalse($data['alerts']['near_margin']);
        $this->assertFalse($data['alerts']['margin_breached']);
        $this->assertFalse($data['alerts']['near_contract']);
        $this->assertFalse($data['alerts']['contract_breached']);
    }

    public function test_submitted_hours_count_toward_hours_not_cost(): void
    {
        // Approved — hours + cost (10h × 4000 = 40,000)
        $this->seedApprovedEntry($this->engineerOnProject, 10.0, 0.0);

        // Submitted — hours only. Use values that fit decimal(4,2) per row.
        $weekStart = Carbon::parse('2026-04-26'); // distinct week to dodge unique key
        $submitted = Timesheet::create([
            'employee_id' => $this->engineerOnProject->id,
            'week_start_date' => $weekStart->toDateString(),
            'week_end_date' => $weekStart->copy()->addDays(6)->toDateString(),
            'month' => 4, 'year' => 2026,
            'status' => TimesheetStatus::Submitted->value,
            'total_hours' => 8, 'total_overtime' => 2,
        ]);
        TimesheetEntry::create([
            'timesheet_id' => $submitted->id,
            'project_id' => $this->project->id,
            'work_date' => $weekStart->copy()->addDay()->toDateString(),
            'hours' => 8, 'overtime_hours' => 2, 'is_billable' => true,
        ]);

        // Draft — does NOT count
        $weekStart2 = Carbon::parse('2026-05-03');
        $draft = Timesheet::create([
            'employee_id' => $this->engineerOnProject->id,
            'week_start_date' => $weekStart2->toDateString(),
            'week_end_date' => $weekStart2->copy()->addDays(6)->toDateString(),
            'month' => 5, 'year' => 2026,
            'status' => TimesheetStatus::Draft->value,
            'total_hours' => 50, 'total_overtime' => 0,
        ]);
        TimesheetEntry::create([
            'timesheet_id' => $draft->id,
            'project_id' => $this->project->id,
            'work_date' => $weekStart2->copy()->addDay()->toDateString(),
            'hours' => 50, 'overtime_hours' => 0, 'is_billable' => true,
        ]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson("/api/v1/projects/{$this->project->id}/metrics");

        $response->assertStatus(200);
        $data = $response->json('data');

        $this->assertEquals(20.0, $data['actual_hours']);
        $this->assertEquals(20.0, $data['actual_regular_hours']);
        $this->assertEquals(0.0, $data['actual_overtime_hours']);
        $this->assertEquals(10.0, $data['submitted_hours']);
        $this->assertEquals(10.0, $data['submitted_regular_hours']);
        $this->assertEquals(0.0, $data['submitted_overtime_hours']);
        $this->assertEquals(10.0, $data['approved_hours']);
        $this->assertEquals(10.0, $data['approved_regular_hours']);
        $this->assertEquals(0.0, $data['approved_overtime_hours']);
        $this->assertSame(40_000, $data['actual_cost_piasters']);
    }

    public function test_estimated_price_is_null_when_no_admin_estimate_or_no_assignees(): void
    {
        $bare = Project::factory()->create([
            'project_kind_id' => $this->project->project_kind_id,
            'estimated_hours_admin' => null,
            'contract_price_piasters' => null,
            'margin_price_piasters' => null,
        ]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson("/api/v1/projects/{$bare->id}/metrics");

        $response->assertStatus(200);
        $data = $response->json('data');

        $this->assertNull($data['estimated_price_piasters']);
        $this->assertNull($data['avg_hourly_rate_piasters']);
        $this->assertNull($data['utilisation']['hours_used_pct']);
        $this->assertNull($data['utilisation']['cost_vs_margin_pct']);
        $this->assertNull($data['utilisation']['cost_vs_contract_pct']);
    }

    public function test_alerts_trigger_at_80_and_100_pct_of_margin(): void
    {
        // Margin = 800,000 piasters. Part-time April base ≈ 88h; cost below 80% uses monthly OT split.
        // 134.67h → ~632,000 piasters (~79% of margin).
        $this->seedApprovedEntry($this->engineerOnProject, 134.67, 0.0);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson("/api/v1/projects/{$this->project->id}/metrics");
        $data = $response->json('data');
        $this->assertSame(632_020, $data['actual_cost_piasters']);
        $this->assertEquals(79.0, $data['utilisation']['cost_vs_margin_pct']);
        $this->assertFalse($data['alerts']['near_margin']);
        $this->assertFalse($data['alerts']['margin_breached']);
    }

    public function test_alerts_near_margin_at_80_pct(): void
    {
        // 136h → 640,000 piasters (80% of margin).
        $this->seedApprovedEntry($this->engineerOnProject, 136.0, 0.0);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson("/api/v1/projects/{$this->project->id}/metrics");
        $data = $response->json('data');

        $this->assertEquals(80.0, $data['utilisation']['cost_vs_margin_pct']);
        $this->assertTrue($data['alerts']['near_margin']);
        $this->assertFalse($data['alerts']['margin_breached']);
    }

    public function test_alerts_breach_margin_and_contract_at_100_pct(): void
    {
        // 196h → 1,000,000 piasters (100% of contract).
        $this->seedApprovedEntry($this->engineerOnProject, 196.0, 0.0);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson("/api/v1/projects/{$this->project->id}/metrics");
        $data = $response->json('data');

        $this->assertSame(1_000_000, $data['actual_cost_piasters']);
        $this->assertTrue($data['alerts']['margin_breached']);
        $this->assertTrue($data['alerts']['contract_breached']);
        // Once breached, "near" flips off.
        $this->assertFalse($data['alerts']['near_margin']);
        $this->assertFalse($data['alerts']['near_contract']);
    }

    public function test_engineer_on_project_gets_reduced_payload(): void
    {
        $this->seedApprovedEntry($this->engineerOnProject, 10.0, 0.0);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->engineerUser)])
            ->getJson("/api/v1/projects/{$this->project->id}/metrics");

        $response->assertStatus(200);
        $data = $response->json('data');

        // Hours visible…
        $this->assertEquals(10.0, $data['actual_hours']);
        // …money fields scrubbed.
        $this->assertNull($data['actual_cost_piasters']);
        $this->assertNull($data['avg_hourly_rate_piasters']);
        $this->assertNull($data['estimated_price_piasters']);
        $this->assertNull($data['contract_price_piasters']);
        $this->assertNull($data['margin_price_piasters']);
        $this->assertNull($data['utilisation']['cost_vs_margin_pct']);
        $this->assertNull($data['utilisation']['cost_vs_contract_pct']);
        // No threshold alerts to leak either.
        $this->assertFalse($data['alerts']['margin_breached']);
        $this->assertFalse($data['alerts']['contract_breached']);
    }

    public function test_accountant_without_actual_cost_grant_gets_cost_scrubbed(): void
    {
        $accountant = User::create([
            'name' => 'Accountant', 'email' => 'acc@regd.test',
            'password' => Hash::make('password'), 'role' => 'accountant',
        ]);
        $this->project->accountants()->sync([$accountant->id]);
        $this->seedApprovedEntry($this->engineerOnProject, 10.0, 0.0);

        $data = $this->withHeaders(['Authorization' => $this->tokenFor($accountant)])
            ->getJson("/api/v1/projects/{$this->project->id}/metrics")
            ->assertStatus(200)
            ->json('data');

        $this->assertNull($data['actual_cost_piasters']);
        $this->assertNull($data['utilisation']['cost_vs_margin_pct']);
        $this->assertNull($data['utilisation']['cost_vs_contract_pct']);
        $this->assertNull($data['utilisation']['cost_vs_estimated_pct']);
        $this->assertFalse($data['alerts']['margin_breached']);
        $this->assertFalse($data['alerts']['contract_breached']);
        $this->assertFalse($data['alerts']['estimated_price_breached']);
        // Contract and expected price stay visible without the grant.
        $this->assertSame(1_000_000, $data['contract_price_piasters']);
        $this->assertSame(600_000, $data['estimated_price_piasters']);
    }

    public function test_accountant_with_actual_cost_grant_sees_cost(): void
    {
        $accountant = User::create([
            'name' => 'Accountant', 'email' => 'acc-grant@regd.test',
            'password' => Hash::make('password'), 'role' => 'accountant',
        ]);
        $this->grantAccess($accountant, AccessPermission::ProjectsViewActualCost);
        $this->project->accountants()->sync([$accountant->id]);
        $this->seedApprovedEntry($this->engineerOnProject, 10.0, 0.0);

        $data = $this->withHeaders(['Authorization' => $this->tokenFor($accountant)])
            ->getJson("/api/v1/projects/{$this->project->id}/metrics")
            ->assertStatus(200)
            ->json('data');

        $this->assertSame(40_000, $data['actual_cost_piasters']);
        $this->assertNotNull($data['utilisation']['cost_vs_margin_pct']);
        $this->assertSame(1_000_000, $data['contract_price_piasters']);
    }

    public function test_engineer_off_project_gets_403(): void
    {
        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->engineerOffProjectUser)])
            ->getJson("/api/v1/projects/{$this->project->id}/metrics");

        $response->assertStatus(403);
    }

    public function test_update_rejects_margin_greater_than_contract(): void
    {
        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$this->project->id}", [
                'contract_price_piasters' => 500_000,
                'margin_price_piasters' => 600_000,
            ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['margin_price_piasters']);
    }

    public function test_manager_can_update_estimated_hours_manager_only(): void
    {
        // Allowed: manager sets their own estimate.
        $okResponse = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->putJson("/api/v1/projects/{$this->project->id}", [
                'estimated_hours_manager' => 175,
            ]);
        $okResponse->assertStatus(200);
        $this->assertEquals(175, $this->project->fresh()->estimated_hours_manager);

        // Rejected: manager tries to set the contract price.
        $blockedResponse = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->putJson("/api/v1/projects/{$this->project->id}", [
                'contract_price_piasters' => 999_999,
            ]);
        $blockedResponse->assertStatus(422);
        $blockedResponse->assertJsonValidationErrors(['contract_price_piasters']);
    }
}
