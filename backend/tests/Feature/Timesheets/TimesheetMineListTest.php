<?php

namespace Tests\Feature\Timesheets;

use App\Enums\TimesheetStatus;
use App\Models\Employee;
use App\Models\Project;
use App\Models\Timesheet;
use App\Models\TimesheetEntry;
use App\Models\User;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Personal "My timesheets" lists must only return the signed-in employee's
 * rows even for managers, while the default team review list stays scoped
 * to led-project engineers.
 */
class TimesheetMineListTest extends TestCase
{
    use RefreshDatabase;

    private User $managerUser;

    private Employee $managerEmployee;

    private Employee $teamMember;

    private Project $managedProject;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(FeatureFlagSeeder::class);

        $this->managerUser = User::create([
            'name' => 'Mona Manager',
            'email' => 'mgr-mine-'.uniqid().'@example.com',
            'password' => Hash::make('password'),
            'role' => 'manager',
        ]);
        $this->grantAccess($this->managerUser, \App\Enums\AccessPermission::TimesheetsView);

        $this->managerEmployee = Employee::factory()->create([
            'user_id' => $this->managerUser->id,
            'full_name_en' => 'Mona Manager',
        ]);

        $this->managedProject = Project::factory()->create([
            'project_manager_id' => $this->managerEmployee->id,
        ]);
        $this->managedProject->managers()->attach($this->managerEmployee->id);

        $this->teamMember = Employee::factory()->create(['full_name_en' => 'Team Engineer']);
        $this->managedProject->employees()->attach($this->teamMember->id, [
            'role' => 'member',
            'assigned_at' => now()->toDateString(),
        ]);
    }

    public function test_manager_default_list_includes_team_timesheets(): void
    {
        $mine = $this->makeTimesheet($this->managerEmployee, '2026-08-23', $this->managedProject);
        $theirs = $this->makeTimesheet($this->teamMember, '2026-08-23', $this->managedProject);

        $response = $this->listAs($this->managerUser);

        $response->assertOk();
        $ids = collect($response->json('data'))->pluck('id');
        $this->assertTrue($ids->contains($mine->id));
        $this->assertTrue($ids->contains($theirs->id));
    }

    public function test_manager_mine_flag_returns_only_own_timesheets(): void
    {
        $mine = $this->makeTimesheet($this->managerEmployee, '2026-08-23');
        $theirs = $this->makeTimesheet($this->teamMember, '2026-08-23');

        $response = $this->listAs($this->managerUser, ['mine' => 1]);

        $response->assertOk();
        $ids = collect($response->json('data'))->pluck('id');
        $this->assertTrue($ids->contains($mine->id));
        $this->assertFalse($ids->contains($theirs->id));
    }

    public function test_manager_employee_id_filter_returns_only_that_employee(): void
    {
        $mine = $this->makeTimesheet($this->managerEmployee, '2026-08-23', $this->managedProject);
        $theirs = $this->makeTimesheet($this->teamMember, '2026-08-23', $this->managedProject);

        $response = $this->listAs($this->managerUser, [
            'employee_id' => $this->managerEmployee->id,
        ]);

        $response->assertOk();
        $ids = collect($response->json('data'))->pluck('id');
        $this->assertTrue($ids->contains($mine->id));
        $this->assertFalse($ids->contains($theirs->id));
    }

    public function test_double_post_for_same_week_returns_same_timesheet_id(): void
    {
        $token = JWTAuth::fromUser($this->managerUser);
        $payload = ['week_start_date' => '2026-08-24'];

        $first = $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->postJson('/api/v1/timesheets', $payload)
            ->assertOk()
            ->json('data.id');

        $second = $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->postJson('/api/v1/timesheets', $payload)
            ->assertOk()
            ->json('data.id');

        $this->assertSame($first, $second);
        $this->assertDatabaseCount('timesheets', 1);
    }

    private function makeTimesheet(Employee $employee, string $weekStart, ?Project $project = null): Timesheet
    {
        $week = \Carbon\Carbon::parse($weekStart)->startOfWeek(\Carbon\Carbon::SUNDAY);

        $timesheet = Timesheet::create([
            'employee_id' => $employee->id,
            'week_start_date' => $week->toDateString(),
            'week_end_date' => $week->copy()->addDays(6)->toDateString(),
            'month' => (int) $week->format('n'),
            'year' => (int) $week->format('Y'),
            'status' => TimesheetStatus::Draft->value,
            'total_hours' => $project ? 8 : 0,
            'total_overtime' => 0,
        ]);

        if ($project) {
            TimesheetEntry::create([
                'timesheet_id' => $timesheet->id,
                'project_id' => $project->id,
                'work_date' => $week->copy()->addDay()->toDateString(),
                'hours' => 8,
                'overtime_hours' => 0,
                'is_billable' => true,
            ]);
        }

        return $timesheet;
    }

    private function listAs(User $user, array $params = [])
    {
        $token = JWTAuth::fromUser($user);

        return $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson('/api/v1/timesheets?'.http_build_query($params));
    }
}
