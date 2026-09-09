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
 * The manager review queue (GET /timesheets) must (a) only surface
 * timesheets for the manager's team and (b) honour the server-side
 * project / date-range / search filters.
 */
class TimesheetReviewListTest extends TestCase
{
    use RefreshDatabase;

    private User $managerUser;
    private Employee $managerEmployee;
    private Employee $teamMember;
    private Employee $outsider;
    private Project $managedProject;
    private Project $otherProject;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(FeatureFlagSeeder::class);

        $this->managerUser     = $this->makeUser('manager');
        $this->managerEmployee = Employee::factory()->create([
            'user_id'       => $this->managerUser->id,
            'full_name_en'  => 'Mona Manager',
            'employee_code' => 'EMP-MGR',
        ]);

        $this->managedProject = Project::factory()->create([
            'project_manager_id' => $this->managerEmployee->id,
        ]);
        $this->managedProject->managers()->attach($this->managerEmployee->id);
        $this->otherProject = Project::factory()->create();

        $this->teamMember = Employee::factory()->create([
            'full_name_en'  => 'Eddie Engineer',
            'employee_code' => 'EMP-ENG',
        ]);
        $this->managedProject->employees()->attach($this->teamMember->id, [
            'role'        => 'member',
            'assigned_at' => now()->toDateString(),
        ]);

        $this->outsider = Employee::factory()->create([
            'full_name_en' => 'Olga Outsider',
        ]);
    }

    private function makeUser(string $role): User
    {
        $user = User::create([
            'name'     => ucfirst($role).' User',
            'email'    => $role.'-'.uniqid().'@example.com',
            'password' => Hash::make('password'),
            'role'     => $role,
        ]);
        if ($role === 'manager') {
            $this->grantAccess($user, \App\Enums\AccessPermission::TimesheetsView);
        }

        return $user;
    }

    private function timesheet(Employee $employee, string $weekStart, Project $project): Timesheet
    {
        $week = \Carbon\Carbon::parse($weekStart);
        $ts   = Timesheet::create([
            'employee_id'     => $employee->id,
            'week_start_date' => $week->toDateString(),
            'week_end_date'   => $week->copy()->addDays(6)->toDateString(),
            'month'           => (int) $week->format('n'),
            'year'            => (int) $week->format('Y'),
            'status'          => TimesheetStatus::Submitted->value,
            'total_hours'     => 8.0,
            'total_overtime'  => 0.0,
            'submitted_at'    => now(),
        ]);

        TimesheetEntry::create([
            'timesheet_id' => $ts->id,
            'project_id'   => $project->id,
            'work_date'    => $week->copy()->addDay()->toDateString(),
            'hours'        => 8.0,
            'overtime_hours' => 0.0,
            'is_billable'  => true,
        ]);

        return $ts;
    }

    private function listAs(User $user, array $params = [])
    {
        $token = JWTAuth::fromUser($user);

        return $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson('/api/v1/timesheets?'.http_build_query($params));
    }

    /**
     * A manager's reach is project-led: the review list surfaces their own
     * timesheets and their led project's team, and nobody else. This is the
     * list half of the bug that made a manager see a row and then get a 403
     * opening it — list and policy now agree, on the narrower scope.
     */
    public function test_manager_sees_timesheets_for_engineers_on_led_projects(): void
    {
        $mine = $this->timesheet($this->teamMember, '2026-04-05', $this->managedProject);
        $theirs = $this->timesheet($this->outsider, '2026-04-05', $this->otherProject);

        $response = $this->listAs($this->managerUser)->assertStatus(200);

        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertContains($mine->id, $ids);
        $this->assertNotContains($theirs->id, $ids);
        $this->assertNotContains(
            $this->outsider->id,
            collect($response->json('data'))->pluck('employee_id')->all(),
        );
    }

    public function test_project_filter_narrows_to_timesheets_on_that_project(): void
    {
        $onManaged = $this->timesheet($this->teamMember, '2026-04-05', $this->managedProject);
        // teamMember also has a timesheet whose entry is on another project.
        $this->timesheet($this->teamMember, '2026-04-12', $this->otherProject);

        $response = $this->listAs($this->managerUser, [
            'project_id' => $this->managedProject->id,
        ])->assertStatus(200);

        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertSame([$onManaged->id], $ids);
    }

    public function test_date_range_filter_on_week_start(): void
    {
        $this->timesheet($this->teamMember, '2026-04-05', $this->managedProject);
        $may = $this->timesheet($this->teamMember, '2026-05-03', $this->managedProject);

        $response = $this->listAs($this->managerUser, [
            'date_from' => '2026-05-01',
            'date_to'   => '2026-05-31',
        ])->assertStatus(200);

        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertSame([$may->id], $ids);
    }

    public function test_search_matches_employee_name_or_code(): void
    {
        $eddie = $this->timesheet($this->teamMember, '2026-04-05', $this->managedProject);
        // The manager's own timesheet — should not match an "Eddie" search.
        $this->timesheet($this->managerEmployee, '2026-04-05', $this->managedProject);

        $byName = $this->listAs($this->managerUser, ['search' => 'Eddie'])->assertStatus(200);
        $this->assertSame([$eddie->id], collect($byName->json('data'))->pluck('id')->all());

        $byCode = $this->listAs($this->managerUser, ['search' => 'EMP-ENG'])->assertStatus(200);
        $this->assertSame([$eddie->id], collect($byCode->json('data'))->pluck('id')->all());
    }

    public function test_project_filter_scopes_hours_to_that_project_not_the_week_total(): void
    {
        $week = \Carbon\Carbon::parse('2026-08-02');
        $ts = Timesheet::create([
            'employee_id' => $this->teamMember->id,
            'week_start_date' => $week->toDateString(),
            'week_end_date' => $week->copy()->addDays(6)->toDateString(),
            'month' => 8,
            'year' => 2026,
            'status' => TimesheetStatus::Submitted->value,
            'total_hours' => 40.0,
            'total_overtime' => 0.0,
            'submitted_at' => now(),
        ]);

        // 40h in a 40h week (5 working days × 8) — weekly cap, so none of
        // it is overtime. Rows store the logged total; the list classifies
        // against that week's working days (see WeeklyOvertimeSplitTest).
        TimesheetEntry::create([
            'timesheet_id' => $ts->id,
            'project_id' => $this->managedProject->id,
            'work_date' => '2026-08-03',
            'hours' => 3.0,
            'overtime_hours' => 0.0,
            'is_billable' => true,
        ]);
        TimesheetEntry::create([
            'timesheet_id' => $ts->id,
            'project_id' => $this->otherProject->id,
            'work_date' => '2026-08-04',
            'hours' => 37.0,
            'overtime_hours' => 0.0,
            'is_billable' => true,
        ]);

        $unfiltered = $this->listAs($this->managerUser, [
            'year' => 2026,
            'month' => 8,
        ])->assertStatus(200);
        $unfilteredRow = collect($unfiltered->json('data'))->firstWhere('id', $ts->id);
        $this->assertSame(40.0, (float) $unfilteredRow['total_hours']);
        $this->assertSame(0.0, (float) $unfilteredRow['total_overtime']);
        $this->assertSame(3.0, (float) $unfilteredRow['filtered_hours']);
        $this->assertSame(0.0, (float) $unfilteredRow['filtered_overtime']);

        $filtered = $this->listAs($this->managerUser, [
            'project_id' => $this->managedProject->id,
        ])->assertStatus(200);
        $row = collect($filtered->json('data'))->firstWhere('id', $ts->id);

        $this->assertNotNull($row);
        $this->assertSame(40.0, (float) $row['total_hours'], 'Week total stays on the sheet for approve/payroll.');
        $this->assertSame(0.0, (float) $row['total_overtime']);
        $this->assertSame(3.0, (float) $row['filtered_hours']);
        $this->assertSame(0.0, (float) $row['filtered_overtime']);
    }

    public function test_status_and_search_filters_keep_stored_week_totals(): void
    {
        $ts = $this->timesheet($this->teamMember, '2026-08-02', $this->managedProject);

        $byStatus = $this->listAs($this->managerUser, ['status' => 'submitted'])->assertStatus(200);
        $statusRow = collect($byStatus->json('data'))->firstWhere('id', $ts->id);
        $this->assertSame(8.0, (float) $statusRow['total_hours']);
        $this->assertSame(8.0, (float) $statusRow['filtered_hours']);

        $bySearch = $this->listAs($this->managerUser, ['search' => 'Eddie'])->assertStatus(200);
        $searchRow = collect($bySearch->json('data'))->firstWhere('id', $ts->id);
        $this->assertSame(8.0, (float) $searchRow['total_hours']);
    }

    /**
     * Roster membership is not enough: a week that only has hours on
     * someone else's project must not appear in the manager review queue,
     * even when the engineer is staffed on a led project.
     */
    public function test_manager_list_hides_weeks_with_no_hours_on_led_projects(): void
    {
        $onManaged = $this->timesheet($this->teamMember, '2026-04-05', $this->managedProject);
        $onlyOther = $this->timesheet($this->teamMember, '2026-04-12', $this->otherProject);

        $response = $this->listAs($this->managerUser)->assertStatus(200);
        $ids = collect($response->json('data'))->pluck('id')->all();

        $this->assertContains($onManaged->id, $ids);
        $this->assertNotContains($onlyOther->id, $ids);
    }

    /**
     * Default KPIs (no project filter) must count hours on led projects
     * only — not the engineer's full week on other PMs' work.
     */
    public function test_manager_list_hours_default_to_led_projects(): void
    {
        $week = \Carbon\Carbon::parse('2026-08-02');
        $ts = Timesheet::create([
            'employee_id' => $this->teamMember->id,
            'week_start_date' => $week->toDateString(),
            'week_end_date' => $week->copy()->addDays(6)->toDateString(),
            'month' => 8,
            'year' => 2026,
            'status' => TimesheetStatus::Submitted->value,
            'total_hours' => 40.0,
            'total_overtime' => 0.0,
            'submitted_at' => now(),
        ]);

        // 40h in a 40h week (5 working days × 8) — weekly cap, so none of
        // it is overtime. Rows store the logged total; the list classifies
        // against that week's working days (see WeeklyOvertimeSplitTest).
        TimesheetEntry::create([
            'timesheet_id' => $ts->id,
            'project_id' => $this->managedProject->id,
            'work_date' => '2026-08-03',
            'hours' => 3.0,
            'overtime_hours' => 0.0,
            'is_billable' => true,
        ]);
        TimesheetEntry::create([
            'timesheet_id' => $ts->id,
            'project_id' => $this->otherProject->id,
            'work_date' => '2026-08-04',
            'hours' => 37.0,
            'overtime_hours' => 0.0,
            'is_billable' => true,
        ]);

        $row = collect(
            $this->listAs($this->managerUser, ['year' => 2026, 'month' => 8])
                ->assertStatus(200)
                ->json('data'),
        )->firstWhere('id', $ts->id);

        $this->assertNotNull($row);
        $this->assertSame(40.0, (float) $row['total_hours']);
        $this->assertSame(3.0, (float) $row['filtered_hours']);
        $this->assertSame(0.0, (float) $row['filtered_overtime']);
        $this->assertCount(1, $row['entries']);
        $this->assertSame($this->managedProject->id, $row['entries'][0]['project_id']);
    }

    public function test_manager_cannot_filter_review_list_by_a_project_they_do_not_lead(): void
    {
        $this->timesheet($this->teamMember, '2026-04-05', $this->managedProject);
        $this->timesheet($this->teamMember, '2026-04-12', $this->otherProject);

        $this->listAs($this->managerUser, [
            'project_id' => $this->otherProject->id,
        ])->assertStatus(200)->assertJsonPath('data', []);
    }
}
