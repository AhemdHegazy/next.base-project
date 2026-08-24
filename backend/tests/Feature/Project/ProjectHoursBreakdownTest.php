<?php

namespace Tests\Feature\Project;

use App\Enums\TimesheetStatus;
use App\Models\Client;
use App\Models\Employee;
use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\Service;
use App\Models\Timesheet;
use App\Models\TimesheetEntry;
use App\Models\User;
use Carbon\Carbon;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * GET /api/v1/projects/{id}/hours-breakdown
 *
 * Hours are submitted + approved. Draft / rejected are excluded.
 * Each team member appears once per status they logged.
 */
class ProjectHoursBreakdownTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $engineerUser;
    private Employee $engineer;
    private User $outsider;
    private Project $project;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(FeatureFlagSeeder::class);

        $this->admin = User::create([
            'name' => 'Admin',
            'email' => 'admin-hours@regd.test',
            'password' => Hash::make('password'),
            'role' => 'admin',
        ]);

        $this->engineerUser = User::create([
            'name' => 'Engineer A',
            'email' => 'enga-hours@regd.test',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);
        $this->engineer = Employee::factory()->create([
            'user_id' => $this->engineerUser->id,
            'full_name_en' => 'Ahmed Abdallah',
        ]);

        $this->outsider = User::create([
            'name' => 'Outsider',
            'email' => 'out-hours@regd.test',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);
        Employee::factory()->create(['user_id' => $this->outsider->id]);

        $this->project = Project::factory()->create([
            'name' => 'Hours Breakdown Project',
            'client_id' => Client::factory()->create()->id,
            'service_id' => Service::factory()->create()->id,
            'project_kind_id' => ProjectKind::factory()->create()->id,
            'estimated_hours_admin' => 40,
        ]);
        $this->project->employees()->attach([
            $this->engineer->id => ['role' => 'member', 'assigned_at' => now()->toDateString()],
        ]);
    }

    private function tokenFor(User $user): string
    {
        return 'Bearer '.JWTAuth::fromUser($user);
    }

    private function seedSheet(Employee $employee, TimesheetStatus $status, string $weekStart, float $regular, float $overtime): void
    {
        $start = Carbon::parse($weekStart);
        $timesheet = Timesheet::create([
            'employee_id' => $employee->id,
            'week_start_date' => $start->toDateString(),
            'week_end_date' => $start->copy()->addDays(6)->toDateString(),
            'month' => (int) $start->format('n'),
            'year' => (int) $start->format('Y'),
            'status' => $status->value,
            'total_hours' => $regular,
            'total_overtime' => $overtime,
        ]);

        TimesheetEntry::create([
            'timesheet_id' => $timesheet->id,
            'project_id' => $this->project->id,
            'work_date' => $start->copy()->addDay()->toDateString(),
            'hours' => $regular,
            'overtime_hours' => $overtime,
            'is_billable' => true,
        ]);
    }

    public function test_guest_is_denied(): void
    {
        $this->getJson("/api/v1/projects/{$this->project->id}/hours-breakdown")
            ->assertStatus(401);
    }

    public function test_engineer_off_project_is_denied(): void
    {
        $this->withHeaders(['Authorization' => $this->tokenFor($this->outsider)])
            ->getJson("/api/v1/projects/{$this->project->id}/hours-breakdown")
            ->assertStatus(403);
    }

    public function test_invalid_date_range_fails_validation(): void
    {
        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson("/api/v1/projects/{$this->project->id}/hours-breakdown?from=2026-04-10&to=2026-04-01")
            ->assertStatus(422)
            ->assertJsonValidationErrors(['to']);
    }

    public function test_breakdown_splits_submitted_and_approved_per_engineer(): void
    {
        $this->seedSheet($this->engineer, TimesheetStatus::Approved, '2026-04-05', 15.0, 2.0);
        $this->seedSheet($this->engineer, TimesheetStatus::Submitted, '2026-04-12', 5.0, 1.0);
        $this->seedSheet($this->engineer, TimesheetStatus::Draft, '2026-04-19', 9.0, 0.0);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson("/api/v1/projects/{$this->project->id}/hours-breakdown");

        $response->assertStatus(200);
        $data = $response->json('data');

        $this->assertEquals(23.0, $data['total_hours']);
        $this->assertEquals(23.0, $data['regular_hours']);
        $this->assertEquals(0.0, $data['overtime_hours']);
        $this->assertEquals(6.0, $data['submitted_hours']);
        $this->assertEquals(6.0, $data['submitted_regular_hours']);
        $this->assertEquals(0.0, $data['submitted_overtime_hours']);
        $this->assertEquals(17.0, $data['approved_hours']);
        $this->assertEquals(17.0, $data['approved_regular_hours']);
        $this->assertEquals(0.0, $data['approved_overtime_hours']);
        $this->assertEquals(40.0, $data['estimated_hours_admin']);

        $this->assertCount(2, $data['by_engineer']);
        $this->assertSame('submitted', $data['by_engineer'][0]['status']);
        $this->assertEquals(6.0, $data['by_engineer'][0]['total_hours']);
        $this->assertSame('approved', $data['by_engineer'][1]['status']);
        $this->assertEquals(17.0, $data['by_engineer'][1]['total_hours']);
    }

    public function test_date_filter_scopes_work_dates(): void
    {
        $this->seedSheet($this->engineer, TimesheetStatus::Approved, '2026-04-05', 10.0, 0.0);
        $this->seedSheet($this->engineer, TimesheetStatus::Approved, '2026-05-03', 4.0, 0.0);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson("/api/v1/projects/{$this->project->id}/hours-breakdown?from=2026-05-01&to=2026-05-31");

        $response->assertStatus(200);
        $this->assertEquals(4.0, $response->json('data.total_hours'));
        $this->assertEquals(4.0, $response->json('data.approved_hours'));
        $this->assertEquals(0.0, $response->json('data.submitted_hours'));
    }
}
