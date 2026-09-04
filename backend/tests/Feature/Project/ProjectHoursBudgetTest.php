<?php

namespace Tests\Feature\Project;

use App\Enums\TimesheetStatus;
use App\Models\Client;
use App\Models\Employee;
use App\Models\FeatureFlag;
use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\Service;
use App\Models\Timesheet;
use App\Models\TimesheetEntry;
use App\Models\User;
use App\Models\WorkRule;
use App\Notifications\ProjectHoursExceededNotification;
use App\Services\FeatureFlagService;
use Carbon\Carbon;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Hours-budget breach feature: the all-non-rejected team rollup, the
 * over-estimate flag/list, the live grid warnings on save, and the
 * once-per-breach employee + project-manager notification.
 *
 * Distinct from {@see ProjectMetricsTest}, which covers the approved-only
 * financial rollup and must stay untouched by this feature.
 */
class ProjectHoursBudgetTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $managerUser;
    private Employee $managerEmployee;
    private User $engineerUser;
    private Employee $engineer;
    private ProjectKind $kind;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(FeatureFlagSeeder::class);
        Notification::fake();

        WorkRule::create([
            'standard_hours_per_day' => 8,
            'standard_working_days_per_month' => 22,
            'overtime_multiplier' => 1.5,
            'weekend_days' => [5, 6],
        ]);
        cache()->forget('work_rules:current');

        $this->admin = User::create([
            'name' => 'Admin', 'email' => 'admin@cyclecraft.test',
            'password' => Hash::make('password'), 'role' => 'admin',
        ]);

        $this->managerUser = User::create([
            'name' => 'PM', 'email' => 'pm@cyclecraft.test',
            'password' => Hash::make('password'), 'role' => 'manager',
        ]);
        $this->managerEmployee = Employee::factory()->create(['user_id' => $this->managerUser->id]);

        $this->engineerUser = User::create([
            'name' => 'Engineer A', 'email' => 'enga@cyclecraft.test',
            'password' => Hash::make('password'), 'role' => 'user',
        ]);
        $this->engineer = Employee::factory()->create(['user_id' => $this->engineerUser->id]);

        Client::factory()->create();
        Service::factory()->create();
        $this->kind = ProjectKind::factory()->create();
    }

    // ----------------------------------------------------------------
    // Helpers
    // ----------------------------------------------------------------

    private function tokenFor(User $user): string
    {
        return 'Bearer '.JWTAuth::fromUser($user);
    }

    private function makeProject(array $attributes = []): Project
    {
        $project = Project::factory()->create(array_merge([
            'project_kind_id' => $this->kind->id,
            'project_manager_id' => $this->managerEmployee->id,
            'estimated_hours_admin' => 20,
            'estimated_hours_manager' => null,
        ], $attributes));

        // `project_manager_id` is a legacy mirror column only —
        // ProjectPolicy (and, once fixed, dashboard scoping) reads the
        // `project_manager` pivot instead.
        $project->managers()->attach($this->managerEmployee->id);

        $project->employees()->attach($this->engineer->id, [
            'role' => 'member', 'assigned_at' => now()->toDateString(),
        ]);

        return $project;
    }

    private function makeDraftTimesheet(Employee $employee, string $weekStart): Timesheet
    {
        $start = Carbon::parse($weekStart);

        return Timesheet::create([
            'employee_id' => $employee->id,
            'week_start_date' => $start->toDateString(),
            'week_end_date' => $start->copy()->addDays(6)->toDateString(),
            'month' => (int) $start->format('n'),
            'year' => (int) $start->format('Y'),
            'status' => TimesheetStatus::Draft->value,
            'total_hours' => 0,
            'total_overtime' => 0,
        ]);
    }

    /**
     * Seed raw entries directly (bypassing the grid) for a second
     * employee — used to build a multi-employee project total.
     */
    private function seedEntry(
        Employee $employee,
        Project $project,
        string $status,
        string $date,
        float $hours,
        float $overtime = 0,
    ): void {
        $weekStart = Carbon::parse($date)->startOfWeek(Carbon::SUNDAY);
        $timesheet = Timesheet::create([
            'employee_id' => $employee->id,
            'week_start_date' => $weekStart->toDateString(),
            'week_end_date' => $weekStart->copy()->addDays(6)->toDateString(),
            'month' => (int) $weekStart->format('n'),
            'year' => (int) $weekStart->format('Y'),
            'status' => $status,
            'total_hours' => $hours,
            'total_overtime' => $overtime,
        ]);

        TimesheetEntry::create([
            'timesheet_id' => $timesheet->id,
            'project_id' => $project->id,
            'work_date' => $date,
            'hours' => $hours,
            'overtime_hours' => $overtime,
            'is_billable' => true,
        ]);
    }

    /**
     * @param  array<int, array{0: string, 1: float}>  $dayHours  [date, total hours]
     */
    private function bulkSaveProject(User $user, Timesheet $timesheet, Project $project, array $dayHours)
    {
        $rows = array_map(fn ($pair) => [
            'project_id' => $project->id,
            'work_date' => $pair[0],
            'hours' => $pair[1],
        ], $dayHours);

        return $this->withHeaders(['Authorization' => $this->tokenFor($user)])
            ->postJson("/api/v1/timesheets/{$timesheet->id}/entries/bulk", ['rows' => $rows]);
    }

    // ----------------------------------------------------------------
    // Breach math
    // ----------------------------------------------------------------

    public function test_total_logged_hours_sums_across_all_employees_and_warns_when_over(): void
    {
        $project = $this->makeProject(['estimated_hours_admin' => 20]);

        // Engineer B (also assigned) has a 10h draft on the project.
        $engineerB = Employee::factory()->create();
        $project->employees()->attach($engineerB->id, [
            'role' => 'member', 'assigned_at' => now()->toDateString(),
        ]);
        $this->seedEntry($engineerB, $project, TimesheetStatus::Draft->value, '2026-04-06', 10.0);

        // Engineer A logs 12h → team total 22 > 20.
        $timesheet = $this->makeDraftTimesheet($this->engineer, '2026-04-12');
        $response = $this->bulkSaveProject($this->engineerUser, $timesheet, $project, [['2026-04-13', 12.0]]);

        $response->assertStatus(200);
        $warnings = $response->json('data.warnings');
        $this->assertCount(1, $warnings);
        $this->assertSame($project->id, $warnings[0]['project_id']);
        $this->assertEquals(20.0, $warnings[0]['estimated_hours']);
        $this->assertEquals(22.0, $warnings[0]['actual_hours']);
        $this->assertEquals(2.0, $warnings[0]['over_by']);
    }

    public function test_not_flagged_when_at_or_under_estimate(): void
    {
        $project = $this->makeProject(['estimated_hours_admin' => 20]);

        // Exactly 20 — strictly-greater rule means this is NOT over.
        $timesheet = $this->makeDraftTimesheet($this->engineer, '2026-04-12');
        $response = $this->bulkSaveProject($this->engineerUser, $timesheet, $project, [
            ['2026-04-13', 12.0],
            ['2026-04-14', 8.0],
        ]);

        $response->assertStatus(200);
        $this->assertSame([], $response->json('data.warnings'));
        Notification::assertNothingSent();
    }

    public function test_null_estimate_project_never_flagged(): void
    {
        $project = $this->makeProject([
            'estimated_hours_admin' => null,
            'estimated_hours_manager' => null,
        ]);

        $timesheet = $this->makeDraftTimesheet($this->engineer, '2026-04-12');
        $response = $this->bulkSaveProject($this->engineerUser, $timesheet, $project, [
            ['2026-04-13', 15.0],
            ['2026-04-14', 15.0],
        ]);

        $response->assertStatus(200);
        $this->assertSame([], $response->json('data.warnings'));
        Notification::assertNothingSent();
    }

    public function test_estimate_falls_back_to_manager_when_admin_estimate_null(): void
    {
        $project = $this->makeProject([
            'estimated_hours_admin' => null,
            'estimated_hours_manager' => 5,
        ]);

        $timesheet = $this->makeDraftTimesheet($this->engineer, '2026-04-12');
        $response = $this->bulkSaveProject($this->engineerUser, $timesheet, $project, [['2026-04-13', 6.0]]);

        $response->assertStatus(200);
        $warnings = $response->json('data.warnings');
        $this->assertCount(1, $warnings);
        $this->assertEquals(5.0, $warnings[0]['estimated_hours']);
        $this->assertEquals(1.0, $warnings[0]['over_by']);
    }

    public function test_admin_estimate_takes_precedence_over_manager_estimate(): void
    {
        // Admin estimate (10) wins even though hours exceed the manager
        // estimate (5).
        $project = $this->makeProject([
            'estimated_hours_admin' => 10,
            'estimated_hours_manager' => 5,
        ]);

        $timesheet = $this->makeDraftTimesheet($this->engineer, '2026-04-12');
        $response = $this->bulkSaveProject($this->engineerUser, $timesheet, $project, [['2026-04-13', 7.0]]);

        $response->assertStatus(200);
        $this->assertSame([], $response->json('data.warnings'));
    }

    public function test_rejected_timesheets_do_not_count_toward_total(): void
    {
        $project = $this->makeProject(['estimated_hours_admin' => 20]);

        // A big rejected pile that must be ignored.
        $engineerB = Employee::factory()->create();
        $project->employees()->attach($engineerB->id, [
            'role' => 'member', 'assigned_at' => now()->toDateString(),
        ]);
        $this->seedEntry($engineerB, $project, TimesheetStatus::Rejected->value, '2026-04-06', 18.0);

        // Engineer A logs 12h → 12 (rejected 18 ignored) ≤ 20 → not over.
        $timesheet = $this->makeDraftTimesheet($this->engineer, '2026-04-12');
        $response = $this->bulkSaveProject($this->engineerUser, $timesheet, $project, [['2026-04-13', 12.0]]);

        $response->assertStatus(200);
        $this->assertSame([], $response->json('data.warnings'));
    }

    // ----------------------------------------------------------------
    // Once-per-breach notifications
    // ----------------------------------------------------------------

    public function test_notifies_employee_and_manager_once_per_breach(): void
    {
        $project = $this->makeProject(['estimated_hours_admin' => 20]);
        $timesheet = $this->makeDraftTimesheet($this->engineer, '2026-04-12');

        // First crossing: 25h > 20.
        $this->bulkSaveProject($this->engineerUser, $timesheet, $project, [
            ['2026-04-13', 13.0],
            ['2026-04-14', 12.0],
        ])->assertStatus(200);

        Notification::assertSentTo($this->engineerUser, ProjectHoursExceededNotification::class);
        Notification::assertSentTo($this->managerUser, ProjectHoursExceededNotification::class);
        Notification::assertSentToTimes($this->engineerUser, ProjectHoursExceededNotification::class, 1);

        // Save again, still over (26h) — must NOT re-notify.
        $this->bulkSaveProject($this->engineerUser, $timesheet, $project, [
            ['2026-04-13', 14.0],
            ['2026-04-14', 12.0],
        ])->assertStatus(200);

        Notification::assertSentToTimes($this->engineerUser, ProjectHoursExceededNotification::class, 1);

        // Drop back under (5h).
        $this->bulkSaveProject($this->engineerUser, $timesheet, $project, [['2026-04-13', 5.0]])
            ->assertStatus(200);
        $this->assertNull($project->fresh()->hours_breached_at);

        // Cross again — a fresh breach, so a second notification fires.
        $this->bulkSaveProject($this->engineerUser, $timesheet, $project, [
            ['2026-04-13', 13.0],
            ['2026-04-14', 12.0],
        ])->assertStatus(200);

        Notification::assertSentToTimes($this->engineerUser, ProjectHoursExceededNotification::class, 2);
    }

    // ----------------------------------------------------------------
    // Dashboard scoping
    // ----------------------------------------------------------------

    /**
     * Two over-budget projects: one led by our manager, one by another.
     * Returned as [managed, other].
     *
     * @return array{0: Project, 1: Project}
     */
    private function seedTwoOverBudgetProjects(): array
    {
        // Managed by our manager, over budget (10 logged vs 5 estimate).
        $managed = $this->makeProject(['estimated_hours_admin' => 5]);
        $this->seedEntry($this->engineer, $managed, TimesheetStatus::Draft->value, '2026-04-13', 10.0);

        // Managed by a DIFFERENT manager, over budget (9 vs 5).
        $otherManager = Employee::factory()->create();
        $other = Project::factory()->create([
            'project_kind_id' => $this->kind->id,
            'project_manager_id' => $otherManager->id,
            'estimated_hours_admin' => 5,
        ]);
        $other->managers()->attach($otherManager->id);
        $this->seedEntry($this->engineer, $other, TimesheetStatus::Draft->value, '2026-04-20', 9.0);

        return [$managed, $other];
    }

    public function test_manager_dashboard_sees_only_their_over_budget_projects(): void
    {
        [$managed, $other] = $this->seedTwoOverBudgetProjects();

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->getJson('/api/v1/dashboard/projects-over-estimate');

        $response->assertStatus(200);
        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertContains($managed->id, $ids);
        $this->assertNotContains($other->id, $ids);
    }

    public function test_admin_dashboard_sees_all_over_budget_projects(): void
    {
        [$managed, $other] = $this->seedTwoOverBudgetProjects();

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson('/api/v1/dashboard/projects-over-estimate');

        $response->assertStatus(200);
        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertContains($managed->id, $ids);
        $this->assertContains($other->id, $ids);
    }

    public function test_engineer_cannot_access_dashboard_over_estimate(): void
    {
        $this->seedTwoOverBudgetProjects();

        $this->withHeaders(['Authorization' => $this->tokenFor($this->engineerUser)])
            ->getJson('/api/v1/dashboard/projects-over-estimate')
            ->assertStatus(403);
    }

    public function test_admin_analytics_overview_includes_projects_over_estimate(): void
    {
        $project = $this->makeProject(['estimated_hours_admin' => 5]);
        $this->seedEntry($this->engineer, $project, TimesheetStatus::Draft->value, '2026-04-13', 12.0);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson('/api/v1/admin/analytics/overview');

        $response->assertStatus(200);
        $over = $response->json('data.projectsOverEstimate');
        $this->assertNotNull($over);
        $ids = collect($over)->pluck('id')->all();
        $this->assertContains($project->id, $ids);
    }

    // ----------------------------------------------------------------
    // Feature gating
    // ----------------------------------------------------------------

    public function test_projects_disabled_still_saves_with_no_warnings_or_notifications(): void
    {
        $project = $this->makeProject(['estimated_hours_admin' => 5]);

        // Turn the projects module off and bust the flag cache.
        FeatureFlag::where('key', 'projects')->update(['is_enabled' => false]);
        app(FeatureFlagService::class)->flush();

        $timesheet = $this->makeDraftTimesheet($this->engineer, '2026-04-12');
        $response = $this->bulkSaveProject($this->engineerUser, $timesheet, $project, [
            ['2026-04-13', 13.0],
            ['2026-04-14', 12.0],
        ]);

        $response->assertStatus(200);
        $this->assertSame([], $response->json('data.warnings'));
        $this->assertSame(2, TimesheetEntry::where('timesheet_id', $timesheet->id)->count());
        Notification::assertNothingSent();
        $this->assertNull($project->fresh()->hours_breached_at);
    }

    public function test_my_projects_exposes_over_estimate_flag(): void
    {
        $project = $this->makeProject(['estimated_hours_admin' => 5]);
        $this->seedEntry($this->engineer, $project, TimesheetStatus::Draft->value, '2026-04-13', 12.0);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->engineerUser)])
            ->getJson('/api/v1/timesheets/my-projects');

        $response->assertStatus(200);
        $row = collect($response->json('data'))->firstWhere('id', $project->id);
        $this->assertNotNull($row);
        $this->assertTrue($row['is_over_estimate']);
        $this->assertEquals(7.0, $row['over_by']);
        $this->assertEquals(5.0, $row['estimated_hours']);
    }
}
