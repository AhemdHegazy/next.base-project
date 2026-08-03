<?php

namespace Tests\Feature\Timesheets;

use App\Enums\TimesheetStatus;
use App\Models\Employee;
use App\Models\Project;
use App\Models\Timesheet;
use App\Models\User;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * A manager reaches timesheets for engineers on projects they lead, and
 * nobody else. Replaces the admin-equivalent behaviour where a manager
 * could open any timesheet in the firm.
 */
class ManagerTimesheetScopeTest extends TestCase
{
    use RefreshDatabase;

    private User $managerUser;
    private Employee $manager;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(FeatureFlagSeeder::class);

        $this->managerUser = User::create([
            'name' => 'PM', 'email' => 'pm@regd.test',
            'password' => Hash::make('password'), 'role' => 'manager',
        ]);
        $this->manager = Employee::factory()->create(['user_id' => $this->managerUser->id]);
    }

    public function test_manager_opens_a_timesheet_for_an_engineer_on_a_led_project(): void
    {
        $engineer = Employee::factory()->create();
        $this->staffLedProject($engineer);

        $timesheet = $this->makeTimesheet($engineer);
        $token = JWTAuth::fromUser($this->managerUser);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson("/api/v1/timesheets/{$timesheet->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.id', $timesheet->id);
    }

    public function test_manager_cannot_open_a_timesheet_for_an_unrelated_engineer(): void
    {
        $outsider = Employee::factory()->create();
        $timesheet = $this->makeTimesheet($outsider);
        $token = JWTAuth::fromUser($this->managerUser);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson("/api/v1/timesheets/{$timesheet->id}")
            ->assertStatus(403);
    }

    /**
     * MUST use a Draft sheet. `BulkSaveEntriesRequest::authorize()` gates on
     * `can('update')`, and `TimesheetPolicy::update()` bails on any
     * non-editable sheet BEFORE reaching the role branch — a Submitted
     * fixture would 403 for the wrong reason and pass without the fix,
     * proving nothing about manager scoping.
     */
    public function test_manager_cannot_edit_another_engineers_draft_timesheet(): void
    {
        $engineer = Employee::factory()->create();
        $this->staffLedProject($engineer);

        $timesheet = $this->makeTimesheet($engineer, TimesheetStatus::Draft);
        $token = JWTAuth::fromUser($this->managerUser);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->postJson("/api/v1/timesheets/{$timesheet->id}/entries/bulk", ['rows' => []])
            ->assertStatus(403);
    }

    /**
     * Guards the test above: the engineer CAN edit their own draft, so a
     * 403 there really is about the manager, not about editability.
     */
    public function test_engineer_can_still_edit_their_own_draft(): void
    {
        $engineerUser = User::create([
            'name' => 'Eng', 'email' => 'eng@regd.test',
            'password' => Hash::make('password'), 'role' => 'user',
        ]);
        $engineer = Employee::factory()->create(['user_id' => $engineerUser->id]);

        $timesheet = $this->makeTimesheet($engineer, TimesheetStatus::Draft);
        $token = JWTAuth::fromUser($engineerUser);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->postJson("/api/v1/timesheets/{$timesheet->id}/entries/bulk", ['rows' => []])
            ->assertStatus(200);
    }

    public function test_manager_can_approve_a_submitted_timesheet_for_an_engineer_on_a_led_project(): void
    {
        $engineer = Employee::factory()->create();
        $this->staffLedProject($engineer);

        // makeTimesheet() defaults to Submitted — approve() bails on any
        // other status before reaching the role branch, so this must stay
        // Submitted or a 200 here would prove nothing about reach.
        $timesheet = $this->makeTimesheet($engineer);
        $token = JWTAuth::fromUser($this->managerUser);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->postJson("/api/v1/timesheets/{$timesheet->id}/approve")
            ->assertStatus(200);
    }

    /**
     * MUST use a Submitted sheet (the default). `approve()` bails on any
     * non-Submitted status BEFORE reaching the role branch — a Draft
     * fixture would 403/422 for the wrong reason and pass without the fix,
     * proving nothing about manager scoping.
     */
    public function test_manager_cannot_approve_a_submitted_timesheet_for_an_out_of_reach_engineer(): void
    {
        $outsider = Employee::factory()->create();
        $timesheet = $this->makeTimesheet($outsider);
        $token = JWTAuth::fromUser($this->managerUser);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->postJson("/api/v1/timesheets/{$timesheet->id}/approve")
            ->assertStatus(403);
    }

    /**
     * The "no self-approval, ever" rule sits outside the role branches in
     * TimesheetPolicy::approve(), so it still binds a manager approving
     * their own submitted timesheet — even though a manager's own employee
     * row is always inside their own reach (ManagerScopeService always
     * includes the manager themselves). ownsTimesheet() short-circuits to
     * false before inManagerReach() is ever consulted.
     */
    public function test_manager_cannot_approve_their_own_submitted_timesheet(): void
    {
        $timesheet = $this->makeTimesheet($this->manager);
        $token = JWTAuth::fromUser($this->managerUser);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->postJson("/api/v1/timesheets/{$timesheet->id}/approve")
            ->assertStatus(403);
    }

    public function test_list_shows_only_engineers_on_led_projects(): void
    {
        $engineer = Employee::factory()->create();
        $this->staffLedProject($engineer);
        $this->makeTimesheet($engineer);

        $outsider = Employee::factory()->create();
        $this->makeTimesheet($outsider);

        $token = JWTAuth::fromUser($this->managerUser);
        $response = $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson('/api/v1/timesheets');

        $response->assertStatus(200);
        $employeeIds = collect($response->json('data'))->pluck('employee_id')->all();

        $this->assertContains($engineer->id, $employeeIds);
        $this->assertNotContains($outsider->id, $employeeIds);
    }

    /**
     * Put the engineer on a project this manager LEADS. Uses the
     * `project_manager` pivot — setting `projects.project_manager_id` is
     * not enough, `scopeManagedBy` does not look at the legacy column.
     */
    private function staffLedProject(Employee $engineer): Project
    {
        $project = Project::factory()->create();
        $project->managers()->attach($this->manager->id);
        $project->employees()->attach($engineer->id, [
            'role' => 'member', 'assigned_at' => now()->toDateString(),
        ]);

        return $project;
    }

    private function makeTimesheet(
        Employee $employee,
        TimesheetStatus $status = TimesheetStatus::Submitted,
    ): Timesheet {
        return Timesheet::create([
            'employee_id' => $employee->id,
            'week_start_date' => '2026-04-05',
            'week_end_date' => '2026-04-11',
            'month' => 4, 'year' => 2026,
            'status' => $status->value,
            'total_hours' => 8, 'total_overtime' => 0,
        ]);
    }
}
