<?php

namespace Tests\Feature\Timesheets;

use App\Enums\TimesheetStatus;
use App\Models\Client;
use App\Models\Employee;
use App\Models\FeatureFlag;
use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\Service;
use App\Models\Task;
use App\Models\TaskStatus;
use App\Models\Timesheet;
use App\Models\TimesheetEntry;
use App\Models\TimesheetEntryTaskAllocation;
use App\Models\User;
use App\Models\WorkRule;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Linking timesheet day-cell hours to project tasks: the bulk-save
 * payload carries per-row `task_allocations`, the service persists them
 * inside the same wipe-and-replace transaction, and each task exposes a
 * `logged_hours` rollup + a per-day breakdown endpoint.
 */
class TaskAllocationTest extends TestCase
{
    use RefreshDatabase;

    private User $engineerUser;
    private Employee $engineer;
    private User $otherEngineerUser;
    private User $admin;
    private Project $project;
    private Project $otherProject;
    private TaskStatus $status;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(FeatureFlagSeeder::class);

        WorkRule::create([
            'standard_hours_per_day' => 8,
            'standard_working_days_per_month' => 22,
            'overtime_multiplier' => 1.5,
            'weekend_days' => [5, 6],
        ]);

        $this->engineerUser = $this->makeUser('user', 'eng@cyclecraft.test');
        $this->engineer = Employee::factory()->create(['user_id' => $this->engineerUser->id]);

        $this->otherEngineerUser = $this->makeUser('user', 'other@cyclecraft.test');
        Employee::factory()->create(['user_id' => $this->otherEngineerUser->id]);

        $this->admin = $this->makeUser('admin', 'admin@cyclecraft.test');

        $client = Client::factory()->create();
        $service = Service::factory()->create();
        $kind = ProjectKind::factory()->create();

        $this->project = Project::factory()->create([
            'client_id' => $client->id,
            'service_id' => $service->id,
            'project_kind_id' => $kind->id,
        ]);
        $this->otherProject = Project::factory()->create([
            'client_id' => $client->id,
            'service_id' => $service->id,
            'project_kind_id' => $kind->id,
        ]);

        $this->engineer->projects()->attach($this->project->id, ['assigned_at' => now()]);
        $this->engineer->projects()->attach($this->otherProject->id, ['assigned_at' => now()]);

        $this->status = TaskStatus::factory()->create(['name' => 'To Do', 'color' => '#2563eb']);
    }

    protected function tearDown(): void
    {
        // The cross-flag test toggles the `tasks` flag and the feature-flag
        // cache is not rolled back with the DB. Flush it so a disabled flag
        // can never bleed into a later test in the same process.
        app(\App\Services\FeatureFlagService::class)->flush();

        parent::tearDown();
    }

    private function makeUser(string $role, string $email): User
    {
        return User::create([
            'name' => ucfirst($role),
            'email' => $email,
            'password' => Hash::make('password'),
            'role' => $role,
        ]);
    }

    /** A task on the given project, visible to the engineer because they created it. */
    private function task(Project $project, ?User $reporter = null): Task
    {
        return Task::factory()->create([
            'project_id' => $project->id,
            'task_status_id' => $this->status->id,
            'reporter_user_id' => ($reporter ?? $this->engineerUser)->id,
        ]);
    }

    private function draftTimesheet(string $weekStart): Timesheet
    {
        $week = \Carbon\Carbon::parse($weekStart);

        return Timesheet::create([
            'employee_id' => $this->engineer->id,
            'week_start_date' => $week->toDateString(),
            'week_end_date' => $week->copy()->addDays(6)->toDateString(),
            'month' => (int) $week->format('n'),
            'year' => (int) $week->format('Y'),
            'status' => TimesheetStatus::Draft->value,
            'total_hours' => 0,
            'total_overtime' => 0,
        ]);
    }

    private function asEngineer(): self
    {
        return $this->withHeaders([
            'Authorization' => 'Bearer '.JWTAuth::fromUser($this->engineerUser),
        ]);
    }

    private function bulkSave(Timesheet $timesheet, array $rows)
    {
        return $this->asEngineer()
            ->postJson("/api/v1/timesheets/{$timesheet->id}/entries/bulk", ['rows' => $rows]);
    }

    /**
     * Seed an entry + allocation directly via models (no HTTP). The
     * authorization tests use this so the GET under test is the only
     * authenticated request — the JWT guard caches the first resolved
     * user across requests within a single test, which would otherwise
     * let a prior bulk-save (as the engineer) mask the viewer's identity.
     */
    private function seedAllocation(Task $task, string $date = '2026-04-13', float $hours = 5): void
    {
        $timesheet = $this->draftTimesheet('2026-04-12');
        $entry = TimesheetEntry::create([
            'timesheet_id' => $timesheet->id,
            'project_id' => $this->project->id,
            'work_date' => $date,
            'hours' => $hours,
            'overtime_hours' => 0,
            'is_billable' => true,
            'notes' => null,
        ]);
        TimesheetEntryTaskAllocation::create([
            'timesheet_entry_id' => $entry->id,
            'task_id' => $task->id,
            'hours' => $hours,
        ]);
    }

    // ----------------------------------------------------------------
    // Happy path
    // ----------------------------------------------------------------

    public function test_bulk_save_persists_task_allocations(): void
    {
        $task = $this->task($this->project);
        $timesheet = $this->draftTimesheet('2026-04-12');

        $this->bulkSave($timesheet, [[
            'project_id' => $this->project->id,
            'work_date' => '2026-04-13', // Monday
            'hours' => 6,
            'task_allocations' => [
                ['task_id' => $task->id, 'hours' => 6],
            ],
        ]])->assertStatus(200);

        $entry = TimesheetEntry::where('timesheet_id', $timesheet->id)->firstOrFail();

        $this->assertDatabaseHas('timesheet_entry_task_allocations', [
            'timesheet_entry_id' => $entry->id,
            'task_id' => $task->id,
            'hours' => 6.0,
        ]);
    }

    public function test_one_cell_splits_across_multiple_tasks(): void
    {
        $taskA = $this->task($this->project);
        $taskB = $this->task($this->project);
        $timesheet = $this->draftTimesheet('2026-04-12');

        $this->bulkSave($timesheet, [[
            'project_id' => $this->project->id,
            'work_date' => '2026-04-13',
            'hours' => 8,
            'task_allocations' => [
                ['task_id' => $taskA->id, 'hours' => 5],
                ['task_id' => $taskB->id, 'hours' => 3],
            ],
        ]])->assertStatus(200);

        $entry = TimesheetEntry::where('timesheet_id', $timesheet->id)->firstOrFail();
        $this->assertSame(2, $entry->taskAllocations()->count());
    }

    public function test_logged_hours_rollup_sums_across_multiple_days(): void
    {
        $task = $this->task($this->project);
        $timesheet = $this->draftTimesheet('2026-04-12');

        $this->bulkSave($timesheet, [
            [
                'project_id' => $this->project->id,
                'work_date' => '2026-04-13',
                'hours' => 4,
                'task_allocations' => [['task_id' => $task->id, 'hours' => 4]],
            ],
            [
                'project_id' => $this->project->id,
                'work_date' => '2026-04-14',
                'hours' => 3,
                'task_allocations' => [['task_id' => $task->id, 'hours' => 3]],
            ],
        ])->assertStatus(200);

        $response = $this->asEngineer()
            ->getJson("/api/v1/tasks/{$task->id}")
            ->assertStatus(200);

        // DECIMAL sums serialize without a fixed decimal, so compare loosely.
        $this->assertEquals(7.0, (float) $response->json('data.logged_hours'));
    }

    // ----------------------------------------------------------------
    // Validation
    // ----------------------------------------------------------------

    public function test_task_project_mismatch_is_rejected(): void
    {
        // Task belongs to otherProject but the row is for $this->project.
        $task = $this->task($this->otherProject);
        $timesheet = $this->draftTimesheet('2026-04-12');

        $this->bulkSave($timesheet, [[
            'project_id' => $this->project->id,
            'work_date' => '2026-04-13',
            'hours' => 5,
            'task_allocations' => [['task_id' => $task->id, 'hours' => 5]],
        ]])->assertStatus(422);
    }

    public function test_allocation_sum_must_equal_cell_hours(): void
    {
        $task = $this->task($this->project);
        $timesheet = $this->draftTimesheet('2026-04-12');

        $this->bulkSave($timesheet, [[
            'project_id' => $this->project->id,
            'work_date' => '2026-04-13',
            'hours' => 6,
            'task_allocations' => [['task_id' => $task->id, 'hours' => 4]], // 4 != 6
        ]])->assertStatus(422);
    }

    public function test_non_billable_row_cannot_carry_allocations(): void
    {
        $task = $this->task($this->project);
        $timesheet = $this->draftTimesheet('2026-04-12');

        // Seed a non-billable category so the row passes the category check
        // and fails specifically on the allocation rule.
        \App\Models\NonBillableCategory::create([
            'key' => 'vacation', 'name_en' => 'Vacation', 'name_ar' => 'إجازة', 'is_active' => true, 'sort_order' => 1,
        ]);

        $this->bulkSave($timesheet, [[
            'non_billable_category' => 'vacation',
            'work_date' => '2026-04-13',
            'hours' => 5,
            'task_allocations' => [['task_id' => $task->id, 'hours' => 5]],
        ]])->assertStatus(422);
    }

    public function test_task_not_visible_to_user_is_rejected(): void
    {
        // Task on the engineer's project but reported by someone else and
        // with no RACI assignment for the engineer → not visible.
        $task = $this->task($this->project, $this->otherEngineerUser);
        $timesheet = $this->draftTimesheet('2026-04-12');

        $this->bulkSave($timesheet, [[
            'project_id' => $this->project->id,
            'work_date' => '2026-04-13',
            'hours' => 5,
            'task_allocations' => [['task_id' => $task->id, 'hours' => 5]],
        ]])->assertStatus(422);
    }

    // ----------------------------------------------------------------
    // Lifecycle — cascade + re-save
    // ----------------------------------------------------------------

    public function test_allocations_are_wiped_and_recreated_on_resave(): void
    {
        $taskA = $this->task($this->project);
        $taskB = $this->task($this->project);
        $timesheet = $this->draftTimesheet('2026-04-12');

        // First save: all 6h to task A.
        $this->bulkSave($timesheet, [[
            'project_id' => $this->project->id,
            'work_date' => '2026-04-13',
            'hours' => 6,
            'task_allocations' => [['task_id' => $taskA->id, 'hours' => 6]],
        ]])->assertStatus(200);

        // Second save: same cell, now all 6h to task B. The wipe-and-replace
        // must drop A's allocation (cascade) and create B's.
        $this->bulkSave($timesheet, [[
            'project_id' => $this->project->id,
            'work_date' => '2026-04-13',
            'hours' => 6,
            'task_allocations' => [['task_id' => $taskB->id, 'hours' => 6]],
        ]])->assertStatus(200);

        $this->assertSame(0, TimesheetEntryTaskAllocation::where('task_id', $taskA->id)->count());
        $this->assertSame(1, TimesheetEntryTaskAllocation::where('task_id', $taskB->id)->count());
        // Exactly one allocation total — no orphans from the wiped entry.
        $this->assertSame(1, TimesheetEntryTaskAllocation::count());
    }

    public function test_allocations_survive_an_unchanged_resave(): void
    {
        $task = $this->task($this->project);
        $timesheet = $this->draftTimesheet('2026-04-12');

        $rows = [[
            'project_id' => $this->project->id,
            'work_date' => '2026-04-13',
            'hours' => 6,
            'task_allocations' => [['task_id' => $task->id, 'hours' => 6]],
        ]];

        $this->bulkSave($timesheet, $rows)->assertStatus(200);
        $this->bulkSave($timesheet, $rows)->assertStatus(200);

        $this->assertSame(1, TimesheetEntryTaskAllocation::where('task_id', $task->id)->count());
    }

    // ----------------------------------------------------------------
    // Rollup endpoint authorization
    // ----------------------------------------------------------------

    public function test_time_allocations_endpoint_returns_breakdown_for_owner(): void
    {
        $task = $this->task($this->project);
        $this->seedAllocation($task, '2026-04-13', 5);

        $response = $this->asEngineer()
            ->getJson("/api/v1/tasks/{$task->id}/time-allocations")
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.work_date', '2026-04-13')
            ->assertJsonPath('data.0.employee.id', $this->engineer->id);

        $this->assertEquals(5.0, (float) $response->json('data.0.hours'));
    }

    public function test_admin_can_view_time_allocations(): void
    {
        $task = $this->task($this->project);
        $this->seedAllocation($task);

        $this->withHeaders(['Authorization' => 'Bearer '.JWTAuth::fromUser($this->admin)])
            ->getJson("/api/v1/tasks/{$task->id}/time-allocations")
            ->assertStatus(200)
            ->assertJsonCount(1, 'data');
    }

    public function test_unrelated_engineer_cannot_view_time_allocations(): void
    {
        // Seed via models (not HTTP) so this GET is the only authenticated
        // request — otherwise the JWT guard caches the seeding user.
        $task = $this->task($this->project); // reported by engineer, not other
        $this->seedAllocation($task);

        $this->withHeaders(['Authorization' => 'Bearer '.JWTAuth::fromUser($this->otherEngineerUser)])
            ->getJson("/api/v1/tasks/{$task->id}/time-allocations")
            ->assertStatus(403);
    }

    // ----------------------------------------------------------------
    // Cross-flag — tasks module disabled
    // ----------------------------------------------------------------

    public function test_with_tasks_disabled_entries_save_but_allocations_are_ignored(): void
    {
        $task = $this->task($this->project);

        // Turn the tasks module off and bust the flag cache.
        FeatureFlag::where('key', 'tasks')->update(['is_enabled' => false]);
        app(\App\Services\FeatureFlagService::class)->flush();

        $timesheet = $this->draftTimesheet('2026-04-12');

        // Even though the payload carries allocations (and a mismatching
        // sum), the grid still saves the entry normally and no allocations
        // are written — the timesheet behaves exactly as pre-tasks.
        $this->bulkSave($timesheet, [[
            'project_id' => $this->project->id,
            'work_date' => '2026-04-13',
            'hours' => 6,
            'task_allocations' => [['task_id' => $task->id, 'hours' => 2]],
        ]])->assertStatus(200);

        $entry = TimesheetEntry::where('timesheet_id', $timesheet->id)->firstOrFail();
        $this->assertSame(6.0, (float) $entry->hours);
        $this->assertSame(0, TimesheetEntryTaskAllocation::count());
    }
}
