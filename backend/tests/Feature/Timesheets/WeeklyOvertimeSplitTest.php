<?php

namespace Tests\Feature\Timesheets;

use App\Enums\PayScheme;
use App\Enums\TimesheetStatus;
use App\Models\Client;
use App\Models\Employee;
use App\Models\EmployeeType;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\PublicHoliday;
use App\Models\Service;
use App\Models\Timesheet;
use App\Models\User;
use App\Models\WorkRule;
use Illuminate\Support\Str;
use Carbon\Carbon;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Review-list Hours / OT use the week's working-days cap
 * (working days × hours-per-day), not the monthly commitment and not
 * the grid's daily display split.
 */
class WeeklyOvertimeSplitTest extends TestCase
{
    use RefreshDatabase;

    private User $engineerUser;

    private Employee $engineer;

    private Project $project;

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

        $this->engineerUser = User::create([
            'name' => 'Eng',
            'email' => 'eng-weekly@regd.test',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);
        $this->engineer = Employee::factory()->create([
            'user_id' => $this->engineerUser->id,
            'hourly_rate_piasters' => 5_000,
        ]);

        $this->project = Project::factory()->create([
            'client_id' => Client::factory()->create()->id,
            'service_id' => Service::factory()->create()->id,
            'project_kind_id' => ProjectKind::factory()->create()->id,
        ]);
        $this->engineer->projects()->attach($this->project->id, ['assigned_at' => now()]);
    }

    public function test_forty_eight_hours_in_a_forty_hour_week_is_eight_ot(): void
    {
        $timesheet = $this->makeDraftTimesheet('2026-08-02', '2026-08-08');
        $this->postAs("/api/v1/timesheets/{$timesheet->id}/entries/bulk", [
            'rows' => [
                ['project_id' => $this->project->id, 'work_date' => '2026-08-02', 'hours' => 8.0],
                ['project_id' => $this->project->id, 'work_date' => '2026-08-03', 'hours' => 8.0],
                ['project_id' => $this->project->id, 'work_date' => '2026-08-04', 'hours' => 8.0],
                ['project_id' => $this->project->id, 'work_date' => '2026-08-05', 'hours' => 8.0],
                ['project_id' => $this->project->id, 'work_date' => '2026-08-06', 'hours' => 8.0],
                ['project_id' => $this->project->id, 'work_date' => '2026-08-07', 'hours' => 8.0],
            ],
        ])->assertStatus(200);

        $row = $this->listRow($timesheet->id);

        $this->assertSame(40.0, (float) $row['total_hours']);
        $this->assertSame(8.0, (float) $row['total_overtime']);
    }

    public function test_thirty_hours_with_a_ten_hour_day_is_zero_ot(): void
    {
        $timesheet = $this->makeDraftTimesheet('2026-08-02', '2026-08-08');
        $this->postAs("/api/v1/timesheets/{$timesheet->id}/entries/bulk", [
            'rows' => [
                ['project_id' => $this->project->id, 'work_date' => '2026-08-03', 'hours' => 10.0],
                ['project_id' => $this->project->id, 'work_date' => '2026-08-04', 'hours' => 8.0],
                ['project_id' => $this->project->id, 'work_date' => '2026-08-05', 'hours' => 8.0],
                ['project_id' => $this->project->id, 'work_date' => '2026-08-06', 'hours' => 4.0],
            ],
        ])->assertStatus(200);

        $row = $this->listRow($timesheet->id);

        $this->assertSame(30.0, (float) $row['total_hours']);
        $this->assertSame(0.0, (float) $row['total_overtime']);
    }

    public function test_clipped_september_week_uses_working_days_in_the_sheet(): void
    {
        // 1–5 Sep 2026: Tue–Sat. Fri/Sat weekend → 3 working days × 8 = 24h.
        $timesheet = $this->makeDraftTimesheet('2026-09-01', '2026-09-05');
        $this->postAs("/api/v1/timesheets/{$timesheet->id}/entries/bulk", [
            'rows' => [
                ['project_id' => $this->project->id, 'work_date' => '2026-09-01', 'hours' => 8.0],
                ['project_id' => $this->project->id, 'work_date' => '2026-09-02', 'hours' => 11.0],
                ['project_id' => $this->project->id, 'work_date' => '2026-09-03', 'hours' => 10.0],
                ['project_id' => $this->project->id, 'work_date' => '2026-09-05', 'hours' => 10.0],
            ],
        ])->assertStatus(200);

        $row = $this->listRow($timesheet->id);

        $this->assertSame(24.0, (float) $row['total_hours']);
        $this->assertSame(15.0, (float) $row['total_overtime']);
    }

    public function test_public_holiday_shrinks_the_weekly_cap_but_is_not_forced_ot(): void
    {
        PublicHoliday::factory()->on('2026-08-19')->create(['name' => 'Test holiday']);

        $timesheet = $this->makeDraftTimesheet('2026-08-16', '2026-08-22');
        $this->postAs("/api/v1/timesheets/{$timesheet->id}/entries/bulk", [
            'rows' => [[
                'project_id' => $this->project->id,
                'work_date' => '2026-08-19',
                'hours' => 8.0,
            ]],
        ])->assertStatus(200);

        $row = $this->listRow($timesheet->id);

        $this->assertSame(8.0, (float) $row['total_hours']);
        $this->assertSame(0.0, (float) $row['total_overtime']);
    }

    public function test_one_paid_leave_day_shrinks_a_forty_hour_week_to_thirty_two(): void
    {
        $type = LeaveType::factory()->create([
            'is_paid' => true,
            'name_en' => 'Annual Leave',
        ]);
        LeaveRequest::create([
            'request_number' => 'LR-'.substr(str_replace('-', '', (string) Str::uuid()), 0, 16),
            'employee_id' => $this->engineer->id,
            'leave_type_id' => $type->id,
            'start_date' => '2026-08-03',
            'end_date' => '2026-08-03',
            'total_days' => 1,
            'days_by_year' => ['2026' => 1.0],
            'reason' => 'Day off.',
            'status' => 'approved',
        ]);

        $timesheet = $this->makeDraftTimesheet('2026-08-02', '2026-08-08');
        $this->postAs("/api/v1/timesheets/{$timesheet->id}/entries/bulk", [
            'rows' => [
                ['project_id' => $this->project->id, 'work_date' => '2026-08-02', 'hours' => 8.0],
                ['project_id' => $this->project->id, 'work_date' => '2026-08-03', 'hours' => 8.0],
                ['project_id' => $this->project->id, 'work_date' => '2026-08-04', 'hours' => 8.0],
                ['project_id' => $this->project->id, 'work_date' => '2026-08-05', 'hours' => 8.0],
                ['project_id' => $this->project->id, 'work_date' => '2026-08-06', 'hours' => 8.0],
            ],
        ])->assertStatus(200);

        $row = $this->listRow($timesheet->id);

        $this->assertSame(32.0, (float) $row['total_hours']);
        $this->assertSame(8.0, (float) $row['total_overtime']);
    }

    public function test_freelance_never_gets_weekly_overtime(): void
    {
        $type = EmployeeType::factory()->create([
            'code' => 'freelancer',
            'pay_scheme' => PayScheme::Freelance->value,
        ]);
        $this->engineer->update(['employee_type_id' => $type->id]);

        $timesheet = $this->makeDraftTimesheet('2026-08-02', '2026-08-08');
        $this->postAs("/api/v1/timesheets/{$timesheet->id}/entries/bulk", [
            'rows' => [
                ['project_id' => $this->project->id, 'work_date' => '2026-08-03', 'hours' => 12.0],
                ['project_id' => $this->project->id, 'work_date' => '2026-08-04', 'hours' => 12.0],
                ['project_id' => $this->project->id, 'work_date' => '2026-08-05', 'hours' => 12.0],
                ['project_id' => $this->project->id, 'work_date' => '2026-08-06', 'hours' => 12.0],
            ],
        ])->assertStatus(200);

        $row = $this->listRow($timesheet->id);

        $this->assertSame(48.0, (float) $row['total_hours']);
        $this->assertSame(0.0, (float) $row['total_overtime']);
    }

    public function test_show_exposes_hours_per_day_for_the_grid(): void
    {
        $timesheet = $this->makeDraftTimesheet('2026-08-02', '2026-08-08');
        $body = $this->getAs("/api/v1/timesheets/{$timesheet->id}")
            ->assertStatus(200)
            ->json('data');

        $this->assertSame(8.0, (float) $body['hours_per_day']);
    }

    private function listRow(string $timesheetId): array
    {
        $row = collect(
            $this->getAs('/api/v1/timesheets?per_page=100')->assertStatus(200)->json('data'),
        )->firstWhere('id', $timesheetId);

        $this->assertNotNull($row, 'Timesheet missing from the review list.');

        return $row;
    }

    private function makeDraftTimesheet(string $weekStart, string $weekEnd): Timesheet
    {
        $start = Carbon::parse($weekStart);

        return Timesheet::create([
            'employee_id' => $this->engineer->id,
            'week_start_date' => $start->toDateString(),
            'week_end_date' => $weekEnd,
            'month' => (int) $start->format('n'),
            'year' => (int) $start->format('Y'),
            'status' => TimesheetStatus::Draft->value,
            'total_hours' => 0,
            'total_overtime' => 0,
        ]);
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function postAs(string $uri, array $payload): \Illuminate\Testing\TestResponse
    {
        return $this->withHeaders($this->authHeader())->postJson($uri, $payload);
    }

    private function getAs(string $uri): \Illuminate\Testing\TestResponse
    {
        return $this->withHeaders($this->authHeader())->getJson($uri);
    }

    /** @return array<string, string> */
    private function authHeader(): array
    {
        return ['Authorization' => 'Bearer '.JWTAuth::fromUser($this->engineerUser)];
    }
}
